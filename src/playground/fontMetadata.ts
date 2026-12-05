import type { NativeFontMetadata } from './types';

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
  const axes = raw.axes.slice(0, 32).filter(a => a && /^[A-Za-z0-9]{4}$/.test(a.tag) &&
    [a.min, a.max, a.initial].every(Number.isFinite) && a.min < a.max && a.initial >= a.min && a.initial <= a.max &&
    Math.max(Math.abs(a.min), Math.abs(a.max)) <= 10000);
  return {
    variants: variants.map(({ weight, style }) => ({ weight, style })),
    scripts: [...new Set(scripts)],
    axes: axes.map(({ tag, min, max, initial }) => ({ tag, min, max, initial })),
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

export function googleDirectory(source: unknown) {
  if (!source || typeof source !== 'object' || !('familyMetadata' in source) || !Array.isArray(source.familyMetadata)) return [];
  return source.familyMetadata.flatMap(row => {
    if (!row || !safeFontName(row.family) || !row.fonts || typeof row.fonts !== 'object') return [];
    const variants = Object.keys(row.fonts).flatMap(key => {
      const match = /^(\d{1,4})(i?)$/.exec(key);
      return match ? [{ weight: Number(match[1]), style: match[2] ? 'italic' : 'normal' }] : [];
    });
    const axes = Array.isArray(row.axes) ? row.axes.flatMap((axis: { tag?: unknown; min?: unknown; max?: unknown; defaultValue?: unknown; default?: unknown } | null) => {
      if (!axis || typeof axis.tag !== 'string') return [];
      const min = Number(axis.min);
      const max = Number(axis.max);
      const fallback = axis.tag === 'wght' ? 400 : axis.tag === 'wdth' ? 100 : 0;
      const initial = axis.defaultValue ?? axis.default ?? Math.min(max, Math.max(min, fallback));
      return [{ tag: axis.tag, min, max, initial: Number(initial) }];
    }) : [];
    const scripts = Array.isArray(row.subsets) ? row.subsets.filter((s: unknown) =>
      typeof s === 'string' && s !== 'menu' && !s.endsWith('-ext')).map(scriptLabel) : [];
    const family = catalogFamily({ name: row.family, variants, axes, scripts });
    return family ? [family] : [];
  }) as CatalogFamily[];
}
