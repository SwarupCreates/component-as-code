import { inspectFontTables, sfntTables } from './openTypeVariations';

export const maxFontBytes = 16 * 1024 * 1024;
export const fontFormats = ['ttf', 'otf', 'woff', 'woff2'] as const;
export type FontFormat = typeof fontFormats[number];
const sfntTags = 'cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.split(' ');
const signatures: Record<string, FontFormat> = { '65536': 'ttf', '1330926671': 'otf', '2001684038': 'woff', '2001684018': 'woff2' };

export function fontFormat(bytes: ArrayBuffer) {
  if (bytes.byteLength < 12 || bytes.byteLength > maxFontBytes) return;
  return signatures[new DataView(bytes).getUint32(0)];
}

export function localFontAlias(id: string) {
  return 'CAC Local ' + id;
}

export function fontAssetId(bytes: ArrayBuffer) {
  const lanes = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const primes = [0x01000193, 0x85ebca77, 0xc2b2ae3d, 0x27d4eb2f];
  for (const octet of new Uint8Array(bytes)) {
    for (let i = 0; i < lanes.length; i++) {
      const hash = Math.imul(lanes[i] ^ octet, primes[i]);
      lanes[i] = hash ^ (hash >>> 13);
    }
  }
  return lanes.map(lane => (lane >>> 0).toString(16).padStart(8, '0')).join('');
}

function inflaterFor(format: string) {
  try { return new DecompressionStream(format as CompressionFormat); }
  catch { return undefined; }
}

async function inflate(bytes: Uint8Array<ArrayBuffer>, inflater: DecompressionStream | undefined, size: number) {
  if (size > maxFontBytes || !inflater) throw new Error('Unsupported font compression.');
  const output = new Uint8Array(size);
  const reader = new Blob([bytes]).stream().pipeThrough(inflater).getReader();
  let offset = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.length > size) throw new Error('Invalid decompressed font length.');
      output.set(value, offset);
      offset += value.length;
    }
  } finally { await reader.cancel(); }
  if (offset !== size) throw new Error('Incomplete compressed font.');
  return output;
}

export async function localFontMetadata(bytes: ArrayBuffer, format: FontFormat) {
  if (format === 'ttf' || format === 'otf') {
    const tables = sfntTables(bytes);
    return tables && inspectFontTables(tables);
  }
  const view = new DataView(bytes);
  if (view.byteLength < (format === 'woff' ? 44 : 48) || view.getUint32(8) !== bytes.byteLength) throw new Error('Invalid font header.');
  const tables = new Map<string, DataView>();
  const tagAt = (offset: number) => String.fromCharCode(...new Uint8Array(bytes, offset, 4));
  const count = view.getUint16(12);
  if (!count || count > 256) throw new Error('Invalid font table count.');
  const wanted = /^(name|OS\/2|fvar|STAT|gvar|CFF2)$/;
  if (format === 'woff') {
    for (let index = 0; index < count; index++) {
      const record = 44 + 20 * index;
      const tag = tagAt(record);
      const start = view.getUint32(record + 4);
      const packed = view.getUint32(record + 8);
      const length = view.getUint32(record + 12);
      if (start + packed > bytes.byteLength || packed > length) throw new Error('Invalid font table bounds.');
      if (!wanted.test(tag)) continue;
      if (tag === 'gvar' || tag === 'CFF2') { tables.set(tag, new DataView(new ArrayBuffer(0))); continue; }
      const data = new Uint8Array(bytes, start, packed);
      const unpacked = packed === length ? data : await inflate(data, inflaterFor('deflate'), length);
      tables.set(tag, new DataView(unpacked.buffer, unpacked.byteOffset, unpacked.byteLength));
    }
  } else {
    let cursor = 48;
    let offset = 0;
    const records: { tag: string; offset: number; size: number; transformed: boolean }[] = [];
    const base128 = () => {
      let result = 0;
      for (let i = 0; i < 5; i++) {
        const byte = view.getUint8(cursor++);
        if ((!i && byte === 128) || result > 0x1ffffff) break;
        result = result * 128 + (byte & 127);
        if (!(byte & 128)) return result;
      }
      throw new Error('Invalid WOFF2 table length.');
    };
    for (let index = 0; index < count; index++) {
      const flags = view.getUint8(cursor++);
      const slot = flags & 63;
      const tag = slot === 63 ? tagAt(cursor) : sfntTags[slot];
      if (slot === 63) cursor += 4;
      const length = base128();
      const transformed = (tag === 'glyf' || tag === 'loca') ? flags >> 6 !== 3 : flags >> 6 !== 0;
      const size = transformed ? base128() : length;
      records.push({ tag, offset, size, transformed });
      offset += size;
    }
    const packed = view.getUint32(20);
    if (cursor + packed > bytes.byteLength || offset > maxFontBytes) throw new Error('Invalid WOFF2 table bounds.');
    const inflater = inflaterFor('brotli');
    if (!inflater) return undefined; // FontFace can still validate and render the WOFF2 bytes.
    const unpacked = await inflate(new Uint8Array(bytes, cursor, packed), inflater, offset);
    for (const record of records) {
      if (wanted.test(record.tag) && !record.transformed) {
        tables.set(record.tag, new DataView(unpacked.buffer, record.offset, record.size));
      }
    }
  }
  return inspectFontTables(tables);
}
