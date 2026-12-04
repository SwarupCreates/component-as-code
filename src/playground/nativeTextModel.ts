import type { NativeTextTypography } from './types';

export const NATIVE_TEXT_WIDTH = 240;
export const NATIVE_TEXT_HEIGHT = 90;
export const MAX_NATIVE_TEXT_LENGTH = 10_000;

// Keep this serializable: generated TSX/JSX uses the same layout as Design and Preview.
export const NATIVE_TEXT_STYLE = {
  display: 'block',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  whiteSpace: 'pre-wrap',
  unicodeBidi: 'plaintext',
  overflowWrap: 'anywhere',
  fontFamily: 'system-ui, sans-serif',
  fontSize: 24,
  lineHeight: 1.25,
  color: '#24231f',
} as const;

export const DEFAULT_NATIVE_TYPOGRAPHY: NativeTextTypography = {
  size: 24, lineHeight: 1.25, letterSpacing: 0, align: 'start', wrap: true,
};

export function normalizeNativeTypography(value: unknown): NativeTextTypography {
  const data = value && typeof value === 'object' ? value as Partial<NativeTextTypography> : {};
  const within = (n: unknown, fallback: number, min: number, max: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  return {
    size: within(data.size, DEFAULT_NATIVE_TYPOGRAPHY.size, 4, 384),
    lineHeight: within(data.lineHeight, DEFAULT_NATIVE_TYPOGRAPHY.lineHeight, 0.7, 4),
    letterSpacing: within(data.letterSpacing, DEFAULT_NATIVE_TYPOGRAPHY.letterSpacing, -24, 80),
    align: data.align === 'center' || data.align === 'end' ? data.align : 'start',
    wrap: data.wrap !== false,
  };
}

export function nativeTypographyCss(value?: NativeTextTypography) {
  const t = normalizeNativeTypography(value);
  return {
    ...NATIVE_TEXT_STYLE,
    fontSize: t.size, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing,
    textAlign: t.align,
    whiteSpace: t.wrap ? 'pre-wrap' : 'pre',
    overflowWrap: t.wrap ? 'anywhere' : 'normal',
  } as const;
}

export function normalizeNativeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').slice(0, MAX_NATIVE_TEXT_LENGTH).replace(/[\ud800-\udbff]$/, '');
}
