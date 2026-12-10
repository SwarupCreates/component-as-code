import type { NativeFontAxis, NativeTextFont } from './types';
import { fontMetadata, safeFontName, type CatalogFamily } from './fontMetadata';
import { fontFormats, localFontAlias } from './localFontBytes';

type Family = {
  name: string;
  weights: readonly number[];
  italic: boolean;
  scripts: readonly string[];
};

const variable = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
const latin = ['Latin'] as const;

// Keyless starter catalog from the public google/fonts family metadata.
// CSS2 lazily serves only the family/style/weight the author chooses to load.
export const GOOGLE_FONTS: readonly Family[] = [
  { name: 'DM Sans', weights: variable, italic: true, scripts: latin },
  { name: 'Inter', weights: variable, italic: true, scripts: latin },
  { name: 'Montserrat', weights: variable, italic: true, scripts: latin },
  { name: 'Noto Sans', weights: variable, italic: true, scripts: ['Latin', 'Cyrillic', 'Greek'] },
  { name: 'Noto Sans Arabic', weights: variable, italic: false, scripts: ['Arabic'] },
  { name: 'Noto Sans Bengali', weights: variable, italic: false, scripts: ['Bengali'] },
  { name: 'Noto Sans Devanagari', weights: variable, italic: false, scripts: ['Devanagari'] },
  { name: 'Noto Serif', weights: variable, italic: true, scripts: ['Latin', 'Cyrillic', 'Greek'] },
  { name: 'Noto Serif Bengali', weights: variable, italic: false, scripts: ['Bengali'] },
  { name: 'Open Sans', weights: [300, 400, 500, 600, 700, 800], italic: true, scripts: latin },
  { name: 'Playfair Display', weights: [400, 500, 600, 700, 800, 900], italic: true, scripts: latin },
  { name: 'Poppins', weights: variable, italic: true, scripts: ['Latin', 'Devanagari'] },
  { name: 'Roboto', weights: variable, italic: true, scripts: latin },
];

export const CURATED_FONT_CATALOG: CatalogFamily[] = GOOGLE_FONTS.map(family => ({
  name: family.name,
  scripts: [...family.scripts],
  variants: (family.italic ? ['normal', 'italic'] as const : ['normal'] as const)
    .flatMap(style => family.weights.map(weight => ({ weight, style }))),
  axes: family.name === 'Inter' ? [{ tag: 'opsz', min: 14, max: 32, initial: 14 }]
    : ['Roboto', 'Open Sans'].includes(family.name) ? [{ tag: 'wdth', min: 75, max: 100, initial: 100 }] : [],
}));

// Extracted from the fvar and name tables of public/fonts/google-sans-flex-latin.woff2.
// This records the bundled subset only, whose axes can differ from the Google directory.
export const BUNDLED_GOOGLE_SANS_FLEX: CatalogFamily = {
  name: 'Google Sans Flex',
  scripts: ['Latin'],
  variants: variable.map(weight => ({ weight, style: 'normal' })),
  axes: [
    { tag: 'opsz', name: 'Optical Size', min: 1, max: 144, initial: 18 },
    { tag: 'wght', name: 'Weight', min: 1, max: 1000, initial: 400 },
  ],
  instances: ['Thin', 'ExtraLight', 'Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black']
    .map((name, index) => ({ name, style: 'normal', weight: variable[index]!, axes: { opsz: 18, wght: variable[index]! } })),
};

export function nativeFontFamily(font: NativeTextFont | undefined): CatalogFamily | undefined {
  if (!font) return undefined;
  return font.metadata ? { name: font.family, ...font.metadata } : CURATED_FONT_CATALOG.find(item => item.name === font.family);
}

export function closestFontVariant(family: CatalogFamily, style: NativeTextFont['style'], weight: number) {
  return family.variants.reduce((best, current) => {
    const score = (variant: typeof current) => Math.abs(weight - variant.weight) + (variant.style === style ? 0 : 1000);
    return score(current) < score(best) ? current : best;
  });
}

const axisNames: Record<string, string> = {
  wght: 'Weight', opsz: 'Optical size', wdth: 'Font width', slnt: 'Slant', GRAD: 'Grade', ROND: 'Roundness',
};

export function nativeFontAxes(font: NativeTextFont | undefined, supported?: readonly NativeFontAxis[], includeHidden = false) {
  if (!font) return [];
  return (supported ?? nativeFontFamily(font)?.axes ?? []).filter(axis => (font.localAsset || axis.tag !== 'ital') && (includeHidden || !axis.hidden))
    .flatMap(axis => {
      const fallback = axis.tag === 'wght' && font.weight >= axis.min && font.weight <= axis.max ? font.weight : axis.initial;
      const displayed = font.axes?.[axis.tag] ?? fallback;
      return displayed === undefined ? [] : [{ ...axis, displayed, name: axis.name ?? axisNames[axis.tag] ?? axis.tag,
        decimals: axis.decimals ?? (axis.tag === 'wght' ? 0 : 2) }];
    });
}

export function nativeFontInstanceIndex(font: NativeTextFont, family = nativeFontFamily(font)) {
  if (!family?.instances?.length) return -1;
  const displayed = Object.fromEntries(nativeFontAxes(font, family.axes, true).map(axis => [axis.tag, axis.displayed]));
  return family.instances.findIndex(instance => instance.style === font.style && family.axes.every(axis =>
    instance.axes[axis.tag] === (axis.tag === 'ital' && !font.localAsset ? Number(font.style === 'italic') : displayed[axis.tag])));
}

export function normalizeNativeTextFont(value: unknown): NativeTextFont | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { family, style, weight, axes, metadata, localAsset } = value as Partial<NativeTextFont>;
  if (!safeFontName(family)) return undefined;
  if (localAsset && (!/^[a-f0-9]{32}$/.test(localAsset.id) || !fontFormats.includes(localAsset.format))) return undefined;
  const validatedMetadata = fontMetadata(metadata);
  const variant = { style: style === 'italic' ? 'italic' as const : 'normal' as const,
    weight: typeof weight === 'number' && Number.isFinite(weight) ? Math.min(1000, Math.max(1, Math.round(weight))) : 400 };
  const local = localAsset && { id: localAsset.id, format: localAsset.format };
  if (local && !validatedMetadata) return { family, ...variant, localAsset: local };
  const entry = validatedMetadata ? { name: family, ...validatedMetadata } : CURATED_FONT_CATALOG.find(item => item.name === family);
  if (!entry) return undefined;
  const dimensions = entry.axes.flatMap((axis: NativeFontAxis) => {
    const entered = axes && Object.hasOwn(axes, axis.tag) ? axes[axis.tag] : undefined;
    return typeof entered === 'number' && Number.isFinite(entered)
      ? [[axis.tag, Math.min(axis.max, Math.max(axis.min, entered))] as const] : [];
  });
  return {
    family,
    ...(local ? variant : closestFontVariant(entry, variant.style, variant.weight)),
    ...(local ? { localAsset: local } : {}),
    ...(dimensions.length ? { axes: Object.fromEntries(dimensions) } : {}),
    ...(validatedMetadata ? { metadata: validatedMetadata } : {}),
  };
}

export function googleFontStylesheetUrl(font: NativeTextFont): string {
  return fontStylesheetUrl(font, true);
}

function fontStylesheetUrl(font: NativeTextFont, variable: boolean): string {
  const family = encodeURIComponent(font.family).replace(/%20/g, '+');
  const axes = new Map<string, string>([['wght', String(font.weight)]]);
  if (font.style === 'italic') axes.set('ital', '1');
  for (const axis of variable ? nativeFontFamily(font)?.axes ?? [] : []) {
    if (axis.tag !== 'ital' && /^[A-Za-z0-9]{4}$/.test(axis.tag)) {
      axes.set(axis.tag, axis.min + '..' + axis.max);
    }
  }
  const ordered = [...axes].sort(([a], [b]) => a.localeCompare(b, 'en-US'));
  return 'https://fonts.googleapis.com/css2?family=' + family + ':' + ordered.map(([tag]) => tag).join(',') +
    '@' + ordered.map(([, range]) => range).join(',') + '&display=swap';
}

export const NATIVE_FONT_SCRIPTS = ['Latin', 'Bengali', 'Devanagari', 'Arabic', 'Cyrillic', 'Greek'] as const;

const supportedFallbacks = [
  { script: 'Bengali', pattern: /\p{Script=Bengali}/u, family: 'Noto Sans Bengali' },
  { script: 'Devanagari', pattern: /\p{Script=Devanagari}/u, family: 'Noto Sans Devanagari' },
  { script: 'Arabic', pattern: /\p{Script=Arabic}/u, family: 'Noto Sans Arabic' },
  { script: 'Cyrillic', pattern: /\p{Script=Cyrillic}/u, family: 'Noto Sans' },
  { script: 'Greek', pattern: /\p{Script=Greek}/u, family: 'Noto Sans' },
] as const;

export function nativeTextFontStack(font?: NativeTextFont, text = ''): NativeTextFont[] {
  const selected = normalizeNativeTextFont(font);
  const primary = nativeFontFamily(selected);
  const stack = selected ? [selected] : [];
  for (const fallback of supportedFallbacks) {
    if (!fallback.pattern.test(text) || primary?.scripts.includes(fallback.script)) continue;
    if (stack.some(item => item.family === fallback.family)) continue;
    const candidate = normalizeNativeTextFont({ family: fallback.family, weight: selected?.weight ?? 400, style: selected?.style ?? 'normal' });
    if (candidate) stack.push(candidate);
  }
  return stack;
}

export function nativeTextFontCss(font?: NativeTextFont, text = '') {
  const stack = nativeTextFontStack(font, text);
  if (!stack.length) return {};
  return {
    fontFamily: [...stack.map(item => JSON.stringify(item.localAsset ? localFontAlias(item.localAsset.id) : item.family)), 'system-ui', 'sans-serif'].join(', '),
    fontWeight: font?.weight ?? 400,
    fontStyle: font?.style ?? 'normal',
    fontSynthesis: 'none',
    ...(font?.axes ? {
      fontVariationSettings: Object.entries(font.axes).map(([axis, value]) => JSON.stringify(axis) + ' ' + value).join(', '),
      ...(font.axes.opsz !== undefined ? { fontOpticalSizing: 'none' as const } : {}),
    } : {}),
  } as const;
}

const stylesheetCache = new Map<string, { request: Promise<boolean>; retryAt?: number }>();
export function loadNativeGoogleFont(font: NativeTextFont) {
  if (typeof document === 'undefined' || font.localAsset) return Promise.resolve(false);
  const full = googleFontStylesheetUrl(font);
  return loadStylesheet(full).then(loaded => {
    const fallback = fontStylesheetUrl(font, false);
    return loaded || full === fallback ? loaded : loadStylesheet(fallback);
  });
}

function loadStylesheet(href: string) {
  const cached = stylesheetCache.get(href);
  if (cached && (cached.retryAt === undefined || Date.now() < cached.retryAt)) return cached.request;
  const request = new Promise<boolean>(resolve => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.referrerPolicy = 'no-referrer';
    link.dataset.cacGoogleFont = 'true';
    link.addEventListener('load', () => resolve(true), { once: true });
    link.addEventListener('error', () => {
      const failed = stylesheetCache.get(href);
      if (failed) failed.retryAt = Date.now() + 15_000;
      link.remove();
      resolve(false);
    }, { once: true });
    document.head.append(link);
  });
  stylesheetCache.set(href, { request });
  return request;
}

export async function loadFontSpecimen(font: NativeTextFont, sample = font.family) {
  const stylesheet = await loadNativeGoogleFont(font);
  if (!document.fonts) return undefined;
  try {
    const available = async (family: string) => (await document.fonts.load(
      font.style + ' ' + font.weight + ' 14px ' + JSON.stringify(family), sample)).some(face => face.status === 'loaded');
    if (stylesheet && await available(font.family)) return font.family;
    if (font.family === BUNDLED_GOOGLE_SANS_FLEX.name && await available('CAC Interface Sans')) return 'CAC Interface Sans';
  } catch {
    return undefined;
  }
}
