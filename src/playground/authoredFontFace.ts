import { useEffect, useSyncExternalStore } from 'react';
import { BUNDLED_GOOGLE_SANS_FLEX, loadNativeGoogleFont, nativeFontFamily, nativeTextFontCss, nativeTextFontStack } from './googleFonts';
import { openTypeVariations } from './openTypeVariations';
import type { NativeFontAxis, NativeFontInstance, NativeTextFont } from './types';
import { getLocalFont, localFontDescriptors, subscribeLocalFonts } from './localFontStore';
import { localFontAlias } from './localFontBytes';

const sources: Record<string, { id: string; file: string; fallback?: string; italic?: string }> = {
  'Google Sans Flex': { id: 'google-sans-flex', file: 'googlesansflex/GoogleSansFlex[ROND,opsz,slnt,wdth,wght].ttf' },
  'Roboto Flex': { id: 'roboto-flex', file: 'robotoflex/RobotoFlex[GRAD,XOPQ,XTRA,YOPQ,YTAS,YTDE,YTFI,YTLC,YTUC,opsz,slnt,wdth,wght].ttf',
    fallback: 'robotoflex/RobotoFlex[GRAD,opsz,slnt,wdth,wght].ttf' },
  Inter: { id: 'inter', file: 'inter/Inter[opsz,wght].ttf', italic: 'inter/Inter-Italic[opsz,wght].ttf' },
};

type Face = { alias: string; axes: NativeFontAxis[]; instances: NativeFontInstance[]; source: 'variable' | 'bundled' | 'local'; registered?: FontFace };
const faces = new Map<string, Promise<Face | undefined>>();
const resolvedFaces = new Map<string, Face | null>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify() {
  for (const listener of listeners) listener();
}

function sourceFor(font: NativeTextFont) {
  const source = Object.hasOwn(sources, font.family) ? sources[font.family] : undefined;
  if (source && font.style === 'normal') return source;
  if (source?.italic) return { id: source.id + '-italic', file: source.italic };
  if (!nativeFontFamily(font)?.axes.length) return;
  const id = font.family.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (id) return { id: id + (font.style === 'italic' ? '-italic' : '') };
}

const faceKey = (font: NativeTextFont) => font.localAsset ? 'local:' + font.localAsset.id : font.family + ':' + font.style;

function invalidate(key: string) {
  const registered = resolvedFaces.get(key)?.registered;
  if (registered) document.fonts.delete(registered);
  faces.delete(key);
  resolvedFaces.delete(key);
  notify();
}

subscribeLocalFonts(id => invalidate('local:' + id));

async function readFont(url: string) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6500), referrerPolicy: 'no-referrer' });
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return;
    return await response.arrayBuffer();
  } catch { return undefined; }
}

const upstream = (file: string) => 'https://raw.githubusercontent.com/google/fonts/main/ofl/' + file.split('/').map(encodeURIComponent).join('/');

async function discoverFont(font: NativeTextFont) {
  const folder = font.family.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!folder) return;
  try {
    const response = await fetch('https://api.github.com/repos/google/fonts/contents/ofl/' + folder,
      { signal: AbortSignal.timeout(4500), referrerPolicy: 'no-referrer' });
    if (!response.ok) return;
    const files: unknown = await response.json();
    if (!Array.isArray(files)) return;
    const filename = files.map((file: { name?: unknown } | null) => file?.name).find((name): name is string =>
      typeof name === 'string' && /^[\w -]+\[[a-zA-Z0-9,]+\]\.ttf$/.test(name) &&
      /Italic\[/i.test(name) === (font.style === 'italic'));
    if (filename) return upstream(folder + '/' + filename);
  } catch { /* The ordinary stylesheet remains available. */ }
}

export function loadAuthoredFace(font: NativeTextFont) {
  const source = sourceFor(font);
  const local = font.localAsset;
  if (!source && !local) return Promise.resolve(undefined);
  const key = faceKey(font);
  const pending = faces.get(key);
  if (pending) return pending;
  const task = (async () => {
    if (local) {
      try {
        const asset = await getLocalFont(local.id);
        if (!asset || asset.font.family !== font.family || asset.font.localAsset?.format !== local.format) return;
        const alias = localFontAlias(local.id);
        const registered = await new FontFace(alias, asset.bytes, localFontDescriptors(asset.font)).load();
        return { alias, axes: asset.font.metadata?.axes ?? [], instances: asset.font.metadata?.instances ?? [],
          source: 'local' as const, registered };
      } catch { return undefined; }
    }
    if (!source) return;
    const alias = 'CAC Authored ' + source.id;
    const stagedUrl = import.meta.env.BASE_URL + 'fonts/authored-' + source.id + '.ttf';
    async function register(url: string): Promise<Face | undefined> {
      const bytes = await readFont(url);
      if (!bytes) return;
      const binary = openTypeVariations(bytes);
      if (binary?.family?.toLowerCase() !== font.family.toLowerCase() || !binary ||
        /italic/i.test(binary.subfamily ?? '') !== (font.style === 'italic')) return;
      const catalog = nativeFontFamily(font);
      const axes = binary.axes.map(axis => ({
        ...axis, name: axis.name && axis.name !== axis.tag ? axis.name : catalog?.axes.find(item => item.tag === axis.tag)?.name,
      }));
      const weight = axes.find(axis => axis.tag === 'wght');
      try {
        const face = new FontFace(alias, bytes, { style: font.style, weight: weight ? weight.min + ' ' + weight.max : String(font.weight) });
        document.fonts.add(await face.load());
        return { alias, axes, source: 'variable', instances: binary.instances.map(instance => ({
          ...instance, style: font.style, weight: instance.axes.wght ?? font.weight,
        })) };
      } catch { /* Try the other source before offering the limited local face. */ }
    }
    const staged = await register(stagedUrl);
    if (staged) return staged;
    const candidate = 'file' in source ? upstream(source.file) : await discoverFont(font);
    if (candidate) {
      const remote = await register(candidate);
      if (remote) return remote;
    }
    if ('fallback' in source && source.fallback) {
      const fallback = await register(upstream(source.fallback));
      if (fallback) return fallback;
    }
    if (font.family === BUNDLED_GOOGLE_SANS_FLEX.name) {
      const fallbackAlias = alias + ' Latin';
      const url = import.meta.env.BASE_URL + 'fonts/google-sans-flex-latin.woff2';
      try {
        const face = new FontFace(fallbackAlias, 'url(' + JSON.stringify(url) + ')', { weight: '1 1000' });
        document.fonts.add(await face.load());
        return { alias: fallbackAlias, axes: BUNDLED_GOOGLE_SANS_FLEX.axes,
          instances: BUNDLED_GOOGLE_SANS_FLEX.instances ?? [], source: 'bundled' as const };
      } catch { /* The system fallback remains available. */ }
    }
    return undefined;
  })().then(face => {
    if (faces.get(key) !== task) return;
    if (face?.registered) document.fonts.add(face.registered);
    resolvedFaces.set(key, face ?? null);
    notify();
    return face;
  });
  faces.set(key, task);
  return task;
}

export function useAuthoredFontFace(font?: NativeTextFont) {
  const key = font ? faceKey(font) : '';
  const result = useSyncExternalStore(subscribe, () => resolvedFaces.get(key), () => undefined);
  useEffect(() => {
    if (font) void loadAuthoredFace(font);
  }, [key, result]);
  const retryFace = () => {
    if (!font || result === undefined) return;
    invalidate(key);
    void loadAuthoredFace(font);
  };
  const supported = Boolean(font && (font.localAsset || sourceFor(font)));
  return { face: result ?? undefined, pending: supported && result === undefined,
    missing: Boolean(font?.localAsset && result === null), retryFace, canRetry: supported };
}

export function authoredFontCss(font: NativeTextFont | undefined, text: string, face?: Face, motion = false) {
  if (!font || !face) return nativeTextFontCss(font, text);
  const css = nativeTextFontCss(font, text);
  const axes = faceAxes(font, face, motion);
  return {
    ...nativeTextFontCss({ ...font, axes }, text),
    fontFamily: face.source === 'local' && 'fontFamily' in css ? css.fontFamily
      : JSON.stringify(face.alias) + ', ' + ('fontFamily' in css ? css.fontFamily : 'system-ui, sans-serif'),
  };
}

// Join the same cached face and fallback requests used by the text renderer.
export async function prepareTextFaces(font: NativeTextFont | undefined, text: string) {
  const face = font && await loadAuthoredFace(font);
  await Promise.all(nativeTextFontStack(font, text).map(candidate =>
    candidate.family !== font?.family || !face ? loadNativeGoogleFont(candidate) : undefined));
}

export function useAuthoredFontCss(font: NativeTextFont | undefined, text: string, motion = false) {
  const { face, pending } = useAuthoredFontFace(font);
  useEffect(() => {
    nativeTextFontStack(font, text).forEach(candidate => {
      if (candidate.family !== font?.family || (!face && !pending)) void loadNativeGoogleFont(candidate);
    });
  }, [font, text, face, pending]);
  const css = authoredFontCss(font, text, face, motion);
  return motion && !face ? { ...css, fontVariationSettings: undefined, fontOpticalSizing: undefined,
    transitionProperty: 'font-size, letter-spacing, line-height, color' } : css;
}

function faceAxes(font: NativeTextFont, face: Face, motion: boolean) {
  return Object.fromEntries(face.axes.flatMap(({ tag, min, max, initial }) => {
    const value = font.axes?.[tag] ?? (motion ? tag === 'wght' ? font.weight : initial : undefined);
    return value === undefined ? [] : [[tag, Math.min(max, Math.max(min, value))]];
  }));
}

// Read only the installed binary's axes. The host uses its own family or local alias.
export function verifiedFaceAxes(font: NativeTextFont) {
  return resolvedFaces.get(faceKey(font))?.axes;
}

export function exportFace(font: NativeTextFont) {
  const face = resolvedFaces.get(faceKey(font));
  return face && faceAxes(font, face, true);
}
