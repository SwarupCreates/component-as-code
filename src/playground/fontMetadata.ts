import type { NativeFontAxis, NativeFontMetadata } from './types';

export type CatalogFamily = NativeFontMetadata & { name: string };

export function safeFontName(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .'-]{0,119}$/u.test(value);
}

export function fontMetadata(value: unknown): NativeFontMetadata | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Partial<NativeFontMetadata>;
  if (!Array.isArray(raw.variants) || !Array.isArray(raw.scripts) || !Array.isArray(raw.axes)) return undefined;
  const variants = raw.variants.slice(0, 50).filter(v => v && Number.isInteger(v.weight) && v.weight >= 1 && v.weight <= 1000 &&
    (v.style === 'normal' || v.style === 'italic'));
  if (!variants.length) return undefined;
  const scripts = raw.scripts.slice(0, 80).filter(s => typeof s === 'string' && /^[\p{L}\p{N} -]{1,50}$/u.test(s));
  const axisValues = raw.axes.slice(0, 64).filter(a => a && typeof a.tag === 'string' &&
    /^(?=.{4}$)[A-Za-z][A-Za-z0-9]* *$/.test(a.tag) &&
    [a.min, a.max].every(Number.isFinite) && a.min < a.max &&
    Math.max(Math.abs(a.min), Math.abs(a.max)) <= 10000);
  const category = typeof raw.category === 'string' && /^[\p{L} -]{1,40}$/u.test(raw.category) ? raw.category : undefined;
  const subsets = Array.isArray(raw.subsets) ? [...new Set(raw.subsets.slice(0, 80).filter(s =>
    typeof s === 'string' && /^[a-z0-9-]{1,50}$/.test(s)))] : [];
  const axes = [...new Map(axisValues.map(axis => [axis.tag, axis])).values()].map(({ tag, min, max, initial, name, decimals }): NativeFontAxis => ({
    tag, min, max,
    ...(typeof initial === 'number' && Number.isFinite(initial) && initial >= min && initial <= max ? { initial } : {}),
    ...(typeof name === 'string' && /^[\p{L}\p{N} -]{1,60}$/u.test(name) ? { name } : {}),
    ...(typeof decimals === 'number' && Number.isInteger(decimals) && decimals >= 0 && decimals <= 5 ? { decimals } : {}),
  }));
  const instances = Array.isArray(raw.instances) ? raw.instances.slice(0, 60).filter(instance =>
    instance && typeof instance.name === 'string' && /^[\p{L}\p{N} .'-]{1,60}$/u.test(instance.name) &&
    variants.some(v => v.style === instance.style && v.weight === instance.weight) &&
    instance.axes && Object.keys(instance.axes).length === axes.length &&
    axes.length > 0 && axes.every(axis => {
      const coordinate = instance.axes[axis.tag];
      return typeof coordinate === 'number' && Number.isFinite(coordinate) && coordinate >= axis.min && coordinate <= axis.max &&
        (axis.tag !== 'wght' || coordinate === instance.weight) &&
        (axis.tag !== 'ital' || coordinate === (instance.style === 'italic' ? 1 : 0));
    })) : [];
  return {
    ...(category ? { category } : {}),
    ...(subsets.length ? { subsets } : {}),
    variants: variants.map(({ weight, style }) => ({ weight, style })),
    scripts: [...new Set(scripts)],
    axes,
    ...(instances.length ? { instances: instances.map(({ name, axes, style, weight }) => ({ name, axes, style, weight })) } : {}),
  };
}

export function catalogFamily(value: unknown): CatalogFamily | undefined {
  if (!value || typeof value !== 'object' || !('name' in value) || !safeFontName(value.name)) return undefined;
  const metadata = fontMetadata(value);
  if (metadata) return { name: value.name, ...metadata };
}

export function scriptLabel(value: string) {
  return value.replace(/-/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase());
}

export function googleDirectoryRows(source: unknown): unknown[] {
  if (!source || typeof source !== 'object') return [];
  if ('familyMetadataList' in source && Array.isArray(source.familyMetadataList)) return source.familyMetadataList;
  return 'familyMetadata' in source && Array.isArray(source.familyMetadata) ? source.familyMetadata : [];
}

export function googleDirectory(source: unknown) {
  const registry = source && typeof source === 'object' && 'axisRegistry' in source && Array.isArray(source.axisRegistry)
    ? new Map(source.axisRegistry.map(axis => [axis?.tag, axis?.displayName])) : new Map();
  return googleDirectoryRows(source).flatMap(record => {
    if (!record || typeof record !== 'object' || !('family' in record) || !('fonts' in record)) return [];
    const row = record as { family: unknown; fonts: unknown; axes?: unknown; subsets?: unknown; category?: unknown };
    if (!row || !safeFontName(row.family) || !row.fonts || typeof row.fonts !== 'object') return [];
    const variants = Object.keys(row.fonts).flatMap(key => {
      const match = /^(\d{1,4})(i?)$/.exec(key);
      return match ? [{ weight: Number(match[1]), style: match[2] ? 'italic' : 'normal' }] : [];
    });
    const axes = Array.isArray(row.axes) ? row.axes.flatMap((axis: { tag?: unknown; min?: unknown; max?: unknown; name?: unknown; decimals?: unknown; defaultValue?: unknown; default?: unknown } | null) => {
      if (!axis || typeof axis.tag !== 'string') return [];
      const min = Number(axis.min);
      const max = Number(axis.max);
      const initial = axis.defaultValue ?? axis.default;
      return [{ tag: axis.tag, min, max, name: axis.name ?? registry.get(axis.tag), decimals: axis.decimals,
        initial: initial === undefined ? undefined : Number(initial) }];
    }) : [];
    const scripts = Array.isArray(row.subsets) ? row.subsets.filter((s: unknown) =>
      typeof s === 'string' && s !== 'menu' && !s.endsWith('-ext')).map(scriptLabel) : [];
    const family = catalogFamily({ name: row.family, variants, axes, scripts, category: row.category, subsets: row.subsets });
    return family ? [family] : [];
  });
}
