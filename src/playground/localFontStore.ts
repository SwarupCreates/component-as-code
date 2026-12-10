import { safeFontName } from './fontMetadata';
import { fontAssetId, fontFormat, localFontAlias, localFontMetadata, maxFontBytes } from './localFontBytes';
import type { NativeTextFont } from './types';

export type LocalFontAsset = {
  id: string;
  fileName: string;
  subfamily?: string;
  version?: string;
  postScriptName?: string;
  license?: string;
  embeddingRestricted: boolean;
  metadataLimited: boolean;
  hidden?: boolean;
  font: NativeTextFont;
  bytes: ArrayBuffer;
};
export type LocalFontListing = Omit<LocalFontAsset, 'bytes'>;

const listeners = new Set<(id: string) => void>();
export function subscribeLocalFonts(listener: (id: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

let database: Promise<IDBDatabase> | undefined;
function openFonts() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('cac-local-fonts', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('faces', { keyPath: 'id' });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); database = undefined; };
        resolve(request.result);
      };
    }).catch(error => { database = undefined; throw error; });
  }
  return database;
}

async function query<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openFonts();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('faces', mode);
    const result = action(tx.objectStore('faces'));
    tx.oncomplete = () => resolve(result.result);
    tx.onabort = () => reject(tx.error ?? new Error('Font storage transaction aborted.'));
  });
}

export const getLocalFont = (id: string) => query<LocalFontAsset | undefined>('readonly', store => store.get(id));
export async function listLocalFonts(): Promise<LocalFontListing[]> {
  const db = await openFonts();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('faces', 'readonly');
    const cursor = tx.objectStore('faces').openCursor();
    const result: LocalFontListing[] = [];
    cursor.onsuccess = () => {
      if (!cursor.result) return;
      const { bytes: _bytes, ...listing } = cursor.result.value as LocalFontAsset;
      result.push(listing);
      cursor.result.continue();
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
  });
}

export function localFontDescriptors(font: NativeTextFont): FontFaceDescriptors {
  const weight = font.metadata?.axes.find(axis => axis.tag === 'wght');
  return { style: font.style, weight: weight ? weight.min + ' ' + weight.max : String(font.weight) };
}

export async function importLocalFont(file: File) {
  if (!file.size || file.size > maxFontBytes) throw new Error('Choose a font file under 16 MB.');
  const bytes = await file.arrayBuffer();
  const format = fontFormat(bytes);
  if (!format) throw new Error('Choose a valid TTF, OTF, WOFF or WOFF2 file.');
  const id = fontAssetId(bytes);
  const existing = await getLocalFont(id);
  if (existing) {
    const old = new Uint8Array(existing.bytes);
    const incoming = new Uint8Array(bytes);
    if (old.length !== incoming.length || incoming.some((byte, i) => old[i] !== byte)) {
      throw new Error('This font conflicts with an existing asset identity.');
    }
    if (existing.hidden) {
      existing.hidden = false;
      await query('readwrite', store => store.put(existing));
      for (const listener of listeners) listener(id);
    }
    return { asset: existing, duplicate: true };
  }
  const binary = await localFontMetadata(bytes, format);
  if (!binary?.family && format !== 'woff2') throw new Error('The font has no readable family metadata.');
  const family = binary?.family?.trim() || file.name.replace(/\.woff2$/i, '').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, ' ').trim();
  if (!safeFontName(family)) throw new Error('The font family name is unsupported.');
  const style = binary?.italic ? 'italic' as const : 'normal' as const;
  const axes = binary?.axes ?? [];
  const weight = axes.find(axis => axis.tag === 'wght')?.initial ?? binary?.weight ?? 400;
  const variant = { style, weight: Math.max(1, Math.min(1000, Math.round(weight))) };
  const instances = binary?.instances.map(instance => ({
    ...instance, style, weight: instance.axes.wght ?? variant.weight,
  })) ?? [];
  const font: NativeTextFont = {
    family, ...variant, localAsset: { id, format },
    metadata: { scripts: binary?.scripts ?? [], variants: [variant, ...instances.map(({ style, weight }) => ({ style, weight }))], axes, instances },
  };
  try { await new FontFace(localFontAlias(id), bytes, localFontDescriptors(font)).load(); }
  catch { throw new Error('The browser could not validate this font.'); }
  const asset: LocalFontAsset = {
    id, fileName: file.name, subfamily: binary?.subfamily, version: binary?.version,
    postScriptName: binary?.postScriptName, license: binary?.license,
    embeddingRestricted: binary?.embeddingRestricted ?? !binary, metadataLimited: !binary, font, bytes,
  };
  try { await query('readwrite', store => store.add(asset)); }
  catch (error) {
    if (error instanceof DOMException && error.name === 'ConstraintError') return importLocalFont(file);
    throw new Error('The font could not be saved. Check browser storage or available space.');
  }
  for (const listener of listeners) listener(id);
  return { asset, duplicate: false };
}

export async function hideLocalFont(id: string) {
  const asset = await getLocalFont(id);
  if (!asset) return;
  await query('readwrite', store => store.put({ ...asset, hidden: true }));
  for (const listener of listeners) listener(id);
}
