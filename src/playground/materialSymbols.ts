import { BUILTIN_ICONS } from './defaults';
import type { SvgGraphic, SymbolStyle } from './types';

export const POPULAR_SYMBOL_NAMES = [
  'interests',
  'home',
  'favorite',
  'star',
  'bolt',
  'auto_awesome',
  'rocket_launch',
  'bookmark',
  'check_circle',
  'add_circle',
  'palette',
  'design_services',
  'layers',
  'widgets',
  'play_arrow',
  'pause',
  'settings',
  'search',
  'notifications',
  'mail',
  'send',
  'share',
  'download',
  'upload',
  'code',
  'terminal',
  'light_mode',
  'dark_mode',
  'cloud',
  'lock',
  'visibility',
  'delete',
  'edit',
  'tune',
  'schedule',
  'person',
];

const STYLE_GSTATIC_FOLDER: Record<SymbolStyle, string> = {
  outlined: 'materialsymbolsoutlined',
  rounded: 'materialsymbolsrounded',
  sharp: 'materialsymbolssharp',
};

const CODEPOINTS_URL =
  'https://raw.githubusercontent.com/google/material-design-icons/master/variablefont/MaterialSymbolsOutlined%5BFILL%2CGRAD%2Copsz%2Cwght%5D.codepoints';

let catalogPromise: Promise<string[]> | null = null;
let cachedCatalog: string[] | null = null;
const svgCache = new Map<string, SvgGraphic>();
const svgInflight = new Map<string, Promise<SvgGraphic | null>>();

function svgKey(name: string, style: SymbolStyle, filled: boolean): string {
  return `${style}:${filled ? 1 : 0}:${name}`;
}

export function normalizeSymbolName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^material-symbols:/, '')
    .replace(/-(outline-rounded|outline-sharp|outline|rounded|sharp)$/, '')
    .replace(/[\s-]+/g, '_');
}

export function parseSvgMarkup(
  markup: string,
  name: string,
  style: SymbolStyle,
  filled: boolean,
): SvgGraphic | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(markup, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) return null;
  const viewBox = svg.getAttribute('viewBox') ?? '0 -960 960 960';
  const paths: string[] = [];
  svg.querySelectorAll('path').forEach(node => {
    const d = node.getAttribute('d');
    if (d) paths.push(d);
  });
  if (!paths.length) return null;
  return { name, style, filled, sourceKind: 'symbol', viewBox, paths };
}

export async function loadMaterialSymbolsCatalog(signal?: AbortSignal): Promise<string[]> {
  if (cachedCatalog) return cachedCatalog;
  if (!catalogPromise) {
    catalogPromise = (async () => {
      try {
        const res = await fetch(CODEPOINTS_URL, { signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const names = text
          .split(/\r?\n/)
          .map(line => line.trim().split(/\s+/)[0])
          .filter(Boolean);
        cachedCatalog = names.length ? names : POPULAR_SYMBOL_NAMES;
        return cachedCatalog;
      } catch {
        return POPULAR_SYMBOL_NAMES;
      } finally {
        if (!cachedCatalog) catalogPromise = null;
      }
    })();
  }
  return catalogPromise;
}

export async function searchMaterialSymbols(
  query: string,
  limit = 60,
  signal?: AbortSignal,
): Promise<{ names: string[]; totalMatched: number; source: 'api' | 'catalog' }> {
  const cleaned = query.trim();
  if (!cleaned) {
    const catalog = await loadMaterialSymbolsCatalog(signal);
    const merged = Array.from(new Set([...POPULAR_SYMBOL_NAMES, ...catalog]));
    return { names: merged.slice(0, limit), totalMatched: merged.length, source: 'catalog' };
  }

  const normalizedQuery = cleaned.toLowerCase().replace(/[\s-]+/g, '_');
  const tokens = normalizedQuery.split('_').filter(Boolean);

  const [apiNames, catalog] = await Promise.all([
    fetchIconifySearch(cleaned, limit, signal),
    loadMaterialSymbolsCatalog(signal),
  ]);

  const localMatches = catalog.filter(name =>
    tokens.every(token => name.includes(token)),
  );
  // Rank exact and prefix matches ahead of broad substring hits.
  localMatches.sort((a, b) => {
    const score = (n: string) =>
      n === normalizedQuery ? 0 : n.startsWith(normalizedQuery) ? 1 : 2;
    return score(a) - score(b) || a.length - b.length;
  });

  const combined = Array.from(new Set([...localMatches, ...apiNames]));
  return {
    names: combined.slice(0, limit),
    totalMatched: combined.length,
    source: apiNames.length ? 'api' : 'catalog',
  };
}

async function fetchIconifySearch(
  query: string,
  limit: number,
  signal?: AbortSignal,
): Promise<string[]> {
  try {
    const url =
      `https://api.iconify.design/search?query=${encodeURIComponent(query)}` +
      `&prefix=material-symbols&limit=${Math.max(32, Math.min(96, limit))}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { icons?: string[] };
    if (!Array.isArray(data.icons)) return [];
    return Array.from(new Set(data.icons.map(normalizeSymbolName).filter(Boolean)));
  } catch {
    return [];
  }
}

export async function fetchMaterialSymbolSvg(
  rawName: string,
  style: SymbolStyle = 'outlined',
  filled = false,
  signal?: AbortSignal,
): Promise<SvgGraphic | null> {
  const name = normalizeSymbolName(rawName);
  if (!name) return null;
  const key = svgKey(name, style, filled);
  const existing = svgCache.get(key);
  if (existing) return existing;

  if (style === 'outlined' && !filled && BUILTIN_ICONS[name]) {
    svgCache.set(key, BUILTIN_ICONS[name]);
    return BUILTIN_ICONS[name];
  }

  const pending = svgInflight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<SvgGraphic | null> => {
    const folder = STYLE_GSTATIC_FOLDER[style];
    const variant = filled ? 'fill1' : 'default';
    const gstaticUrl = `https://fonts.gstatic.com/s/i/short-term/release/${folder}/${encodeURIComponent(name)}/${variant}/24px.svg`;

    try {
      const res = await fetch(gstaticUrl, { signal });
      if (res.ok) {
        const parsed = parseSvgMarkup(await res.text(), name, style, filled);
        if (parsed) {
          svgCache.set(key, parsed);
          return parsed;
        }
      }
    } catch {
      if (signal?.aborted) return null;
    }

    // Fallback to Iconify Material Symbols SVG endpoint if gstatic variant path differs.
    const slug = name.replace(/_/g, '-');
    const styleSuffix = style === 'outlined' ? '' : `-${style}`;
    const fillSuffix = filled ? '' : '-outline';
    const candidates = Array.from(
      new Set([
        `${slug}${fillSuffix}${styleSuffix}`,
        `${slug}${styleSuffix}`,
        slug,
      ]),
    );
    for (const candidate of candidates) {
      try {
        const res = await fetch(
          `https://api.iconify.design/material-symbols/${encodeURIComponent(candidate)}.svg`,
          { signal },
        );
        if (res.ok) {
          const parsed = parseSvgMarkup(await res.text(), name, style, filled);
          if (parsed) {
            svgCache.set(key, parsed);
            return parsed;
          }
        }
      } catch {
        if (signal?.aborted) return null;
      }
    }

    if (BUILTIN_ICONS[name]) return BUILTIN_ICONS[name];
    return null;
  })();

  svgInflight.set(key, task);
  try {
    return await task;
  } finally {
    svgInflight.delete(key);
  }
}
