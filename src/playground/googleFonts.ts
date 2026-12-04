import type { NativeTextAxes, NativeTextFont } from './types';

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

type Axis = { tag: keyof NativeTextAxes; name: string; min: number; max: number; initial: number };
export function nativeFontAxis(family: string): Axis | undefined {
  if (family === 'Inter') return { tag: 'opsz', name: 'Optical size', min: 14, max: 32, initial: 14 };
  if (family === 'Roboto' || family === 'Open Sans') return { tag: 'wdth', name: 'Font width', min: 75, max: 100, initial: 100 };
}

export function normalizeNativeTextFont(value: unknown): NativeTextFont | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { family, style, weight, axes } = value as Partial<NativeTextFont>;
  const entry = GOOGLE_FONTS.find(item => item.name === family);
  if (!entry) return undefined;
  const axis = nativeFontAxis(entry.name);
  const axisValue = axis && axes?.[axis.tag];
  return {
    family: entry.name,
    ...(axis && typeof axisValue === 'number' && Number.isFinite(axisValue)
      ? { axes: { [axis.tag]: Math.min(axis.max, Math.max(axis.min, axisValue)) } } : {}),
    weight: typeof weight === 'number' && entry.weights.includes(weight) ? weight : 400,
    style: style === 'italic' && entry.italic ? 'italic' : 'normal',
  };
}

export function googleFontStylesheetUrl(font: NativeTextFont): string {
  const family = encodeURIComponent(font.family).replace(/%20/g, '+');
  const variableAxis = nativeFontAxis(font.family);
  const active = variableAxis && font.axes?.[variableAxis.tag] !== undefined ? variableAxis : undefined;
  const keys = [font.style === 'italic' ? 'ital' : null, active?.tag, 'wght'].filter(Boolean).join(',');
  const values = [font.style === 'italic' ? '1' : null, active ? active.min + '..' + active.max : null, String(font.weight)].filter(Boolean).join(',');
  return 'https://fonts.googleapis.com/css2?family=' + family + ':' + keys + '@' + values + '&display=swap';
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
  const primary = GOOGLE_FONTS.find(item => item.name === selected?.family);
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
    fontFamily: [...stack.map(item => JSON.stringify(item.family)), 'system-ui', 'sans-serif'].join(', '),
    fontWeight: font?.weight ?? 400,
    fontStyle: font?.style ?? 'normal',
    fontSynthesis: 'none',
    ...(font?.axes ? { fontVariationSettings: Object.entries(font.axes).map(([axis, value]) => JSON.stringify(axis) + ' ' + value).join(', ') } : {}),
  } as const;
}

const stylesheetCache = new Set<string>();
export function loadNativeGoogleFont(font: NativeTextFont) {
  if (typeof document === 'undefined') return;
  const href = googleFontStylesheetUrl(font);
  if (stylesheetCache.has(href)) return;
  stylesheetCache.add(href);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.referrerPolicy = 'no-referrer';
  link.dataset.cacGoogleFont = 'true';
  link.addEventListener('error', () => {
    stylesheetCache.delete(href);
    link.remove();
  }, { once: true });
  document.head.append(link);
}
