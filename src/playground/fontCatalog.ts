import { catalogFamily, googleDirectory, safeFontName, scriptLabel, type CatalogFamily } from './fontMetadata';

export const GOOGLE_DIRECTORY_URL = 'https://fonts.google.com/metadata/fonts';
const mirrorUrl = 'https://api.fontsource.org/v1/';
export const FONT_CATALOG_FILE = 'font-catalog.v1.json';

export type FontCatalogEntry = CatalogFamily & { mirror?: { id: string; variable: boolean } };
export type FontCatalog = { families: FontCatalogEntry[]; source: 'snapshot' | 'google' | 'mirror' };
let pending: Promise<FontCatalog> | undefined;
const familyCache = new Map<string, Promise<CatalogFamily>>();

async function request(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(5200), referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('Catalog unavailable');
  const raw = await response.text();
  return JSON.parse(raw.replace(/^\)\]\}'\s*/, '')) as unknown;
}

function mirrorEntry(row: unknown): FontCatalogEntry | undefined {
  if (!row || typeof row !== 'object') return undefined;
  const raw = row as Record<string, unknown>;
  if (raw.type !== 'google' || typeof raw.id !== 'string' || !/^[a-z0-9-]{1,100}$/.test(raw.id) ||
    !safeFontName(raw.family) || !Array.isArray(raw.weights) || !Array.isArray(raw.styles)) return undefined;
  const family = catalogFamily({
    name: raw.family,
    variants: raw.styles.flatMap(style => raw.weights instanceof Array ? raw.weights.map(weight => ({ weight, style })) : []),
    scripts: Array.isArray(raw.subsets) ? raw.subsets.filter(s => typeof s === 'string' && !s.endsWith('-ext')).map(scriptLabel) : [],
    category: raw.category,
    subsets: raw.subsets,
    axes: [],
  });
  if (family) return { ...family, mirror: { id: raw.id, variable: raw.variable === true } };
}

async function requestCatalog(): Promise<FontCatalog> {
  try {
    const snapshot = await request(import.meta.env.BASE_URL + FONT_CATALOG_FILE);
    if (snapshot && typeof snapshot === 'object' && 'version' in snapshot && snapshot.version === 1 &&
      'families' in snapshot && Array.isArray(snapshot.families)) {
      const families = snapshot.families.map(catalogFamily).filter((family): family is CatalogFamily => !!family);
      if (families.length) return { families, source: 'snapshot' };
    }
  } catch { /* fall through to the live directory */ }
  try {
    const families = googleDirectory(await request(GOOGLE_DIRECTORY_URL));
    if (families.length) return { families, source: 'google' };
  } catch { /* older static deployments can use the metadata mirror */ }
  const upstream = await request(mirrorUrl + 'fonts');
  const families = Array.isArray(upstream)
    ? upstream.map(mirrorEntry).filter((family): family is FontCatalogEntry => !!family)
    : [];
  if (!families.length) throw new Error('Catalog unavailable');
  return { families, source: 'mirror' };
}

export function loadFontCatalog() {
  if (!pending) pending = requestCatalog().catch(error => {
    pending = undefined;
    throw error;
  });
  return pending;
}

export function resolveCatalogFamily(family: FontCatalogEntry): Promise<CatalogFamily> {
  const mirror = family.mirror;
  if (!mirror) return Promise.resolve(family);
  const cached = familyCache.get(mirror.id);
  if (cached) return cached;
  const task = (async () => {
    const [details, variable] = await Promise.all([
      request(mirrorUrl + 'fonts/' + mirror.id),
      mirror.variable ? request(mirrorUrl + 'variable/' + mirror.id) : null,
    ]);
    if (!details || typeof details !== 'object' || !('variants' in details) ||
      !details.variants || typeof details.variants !== 'object') throw new Error('Variants unavailable');
    const variants = Object.entries(details.variants).flatMap(([weight, styles]) =>
      styles && typeof styles === 'object' ? Object.keys(styles).map(style => ({ weight: Number(weight), style })) : []);
    const rawAxes = variable && typeof variable === 'object' && 'axes' in variable ? variable.axes : null;
    const axes = rawAxes && typeof rawAxes === 'object' ? Object.entries(rawAxes).flatMap(([tag, raw]) => {
      if (!raw || typeof raw !== 'object') return [];
      const limits = raw as Record<string, unknown>;
      return [{ tag, min: Number(limits.min), max: Number(limits.max), initial: limits.default == null ? undefined : Number(limits.default) }];
    }) : [];
    const result = catalogFamily({ name: family.name, scripts: family.scripts, category: family.category, subsets: family.subsets, variants, axes });
    if (!result) throw new Error('Variants unavailable');
    return result;
  })().catch(error => {
    familyCache.delete(mirror.id);
    throw error;
  });
  familyCache.set(mirror.id, task);
  return task;
}
