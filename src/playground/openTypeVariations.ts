import type { NativeFontAxis, NativeTextAxes } from './types';

export type OpenTypeVariableFace = {
  axes: NativeFontAxis[];
  instances: { name: string; axes: NativeTextAxes }[];
  family?: string;
  subfamily?: string;
  version?: string;
  license?: string;
  licenseUrl?: string;
  statAxes: { tag: string; name?: string; order: number }[];
  statValues: { name: string; format: number }[];
};

/** Read fvar and English/Unicode axis names from an uncompressed OpenType font. */
export function openTypeVariations(bytes: ArrayBuffer): OpenTypeVariableFace | undefined {
  if (bytes.byteLength < 12) return;
  const view = new DataView(bytes);
  if (view.getUint32(0) !== 0x00010000 && view.getUint32(0) !== 0x4f54544f) return;
  const tag = (offset: number) => String.fromCharCode(...new Uint8Array(bytes, offset, 4));
  const tables = new Map<string, DataView>();
  for (let i = 0; i < view.getUint16(4); i++) {
    const record = 12 + i * 16;
    if (record + 16 > view.byteLength) return;
    const start = view.getUint32(record + 8);
    const size = view.getUint32(record + 12);
    if (start + size > view.byteLength) return;
    tables.set(tag(record), new DataView(bytes, start, size));
  }
  const fvar = tables.get('fvar');
  if (!fvar || fvar.byteLength < 16 || fvar.getUint16(0) !== 1 || (!tables.has('gvar') && !tables.has('CFF2'))) return;
  const names = tables.get('name');
  const labels = new Map<number, string>();
  if (names && names.byteLength >= 6) {
    const storage = names.getUint16(4);
    for (let i = 0; i < names.getUint16(2); i++) {
      const entry = 6 + 12 * i;
      if (entry + 12 > names.byteLength) break;
      const platform = names.getUint16(entry);
      if (platform !== 0 && (platform !== 3 || names.getUint16(entry + 4) !== 0x409)) continue;
      const start = storage + names.getUint16(entry + 10);
      const length = names.getUint16(entry + 8);
      if (length % 2 || start + length > names.byteLength) continue;
      labels.set(names.getUint16(entry + 6), new TextDecoder('utf-16be').decode(new Uint8Array(bytes, names.byteOffset + start, length)));
    }
  }
  const start = fvar.getUint16(4);
  const count = fvar.getUint16(8);
  const size = fvar.getUint16(10);
  if (start < 16 || size < 20 || count > 64 || start + size * count > fvar.byteLength) return;
  const axes: NativeFontAxis[] = [];
  for (let i = 0; i < count; i++) {
    const offset = start + i * size;
    const axisTag = tag(fvar.byteOffset + offset);
    const min = fvar.getInt32(offset + 4) / 65536;
    const initial = fvar.getInt32(offset + 8) / 65536;
    const max = fvar.getInt32(offset + 12) / 65536;
    if (/^[A-Za-z0-9]{4}$/.test(axisTag) && min <= initial && initial <= max && min < max) {
      axes.push({ tag: axisTag, min, max, initial,
        ...(fvar.getUint16(offset + 16) & 1 ? { hidden: true } : {}),
        name: labels.get(fvar.getUint16(offset + 18)) });
    }
  }
  if (!axes.length) return;
  const instanceCount = fvar.getUint16(12);
  const instanceSize = fvar.getUint16(14);
  const instanceStart = start + size * count;
  const instances: OpenTypeVariableFace['instances'] = [];
  if (axes.length === count && instanceSize >= 4 + 4 * count && instanceStart + instanceCount * instanceSize <= fvar.byteLength) {
    for (let i = 0; i < Math.min(instanceCount, 64); i++) {
      const offset = instanceStart + i * instanceSize;
      const name = labels.get(fvar.getUint16(offset));
      if (!name) continue;
      const coordinates = axes.map((axis, index) => fvar.getInt32(offset + 4 + index * 4) / 65536);
      if (axes.every((axis, index) => coordinates[index]! >= axis.min && coordinates[index]! <= axis.max)) {
        instances.push({ name, axes: Object.fromEntries(axes.map((axis, index) => [axis.tag, coordinates[index]])) });
      }
    }
  }
  const stat = tables.get('STAT');
  const statAxes: OpenTypeVariableFace['statAxes'] = [];
  const statValues: OpenTypeVariableFace['statValues'] = [];
  if (stat && stat.byteLength >= 18 && stat.getUint16(0) === 1) {
    const recordSize = stat.getUint16(4);
    const start = stat.getUint32(8);
    for (let i = 0; recordSize >= 8 && i < Math.min(stat.getUint16(6), 64); i++) {
      const offset = start + recordSize * i;
      if (offset + 8 > stat.byteLength) break;
      statAxes.push({ tag: tag(stat.byteOffset + offset), name: labels.get(stat.getUint16(offset + 4)), order: stat.getUint16(offset + 6) });
    }
    const offsets = stat.getUint32(14);
    for (let i = 0; offsets && i < Math.min(stat.getUint16(12), 256); i++) {
      if (offsets + 2 * i + 2 > stat.byteLength) break;
      const offset = offsets + stat.getUint16(offsets + 2 * i);
      if (offset + 8 > stat.byteLength) continue;
      const format = stat.getUint16(offset);
      const name = labels.get(stat.getUint16(offset + 6));
      if (name && format >= 1 && format <= 4) statValues.push({ name, format });
    }
  }
  return { axes, instances, statAxes, statValues, family: labels.get(16) ?? labels.get(1), subfamily: labels.get(17) ?? labels.get(2),
    version: labels.get(5), license: labels.get(13), licenseUrl: labels.get(14) };
}
