import type { NativeTextTypography } from './types';

export const NATIVE_TEXT_WIDTH = 240;
export const NATIVE_TEXT_HEIGHT = 90;
export const MAX_NATIVE_TEXT_LENGTH = 10_000;
export type TextPlacement = { x: number; y: number; width: number; height: number; parentId?: string };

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
  const lineHeightUnit = data.lineHeightUnit === 'auto' || data.lineHeightUnit === 'px' ||
    data.lineHeightUnit === 'percent' ? data.lineHeightUnit : undefined;
  const letterSpacingUnit = data.letterSpacingUnit === 'percent' ? data.letterSpacingUnit : undefined;
  const align = data.align === 'center' || data.align === 'end' || data.align === 'left' ||
    data.align === 'right' || data.align === 'justify' ? data.align : 'start';
  return {
    size: within(data.size, DEFAULT_NATIVE_TYPOGRAPHY.size, 4, 384),
    lineHeight: lineHeightUnit === 'px' ? within(data.lineHeight, 30, 1, 1536)
      : lineHeightUnit === 'percent' ? within(data.lineHeight, 125, 1, 400)
      : within(data.lineHeight, DEFAULT_NATIVE_TYPOGRAPHY.lineHeight, 0.7, 4),
    lineHeightUnit,
    letterSpacing: within(data.letterSpacing, 0, letterSpacingUnit ? -100 : -24, letterSpacingUnit ? 400 : 80),
    letterSpacingUnit,
    align,
    verticalAlign: data.verticalAlign === 'middle' || data.verticalAlign === 'bottom' ? data.verticalAlign : undefined,
    wrap: data.wrap !== false,
  };
}

export function nativeTypographyCss(value?: NativeTextTypography) {
  const t = normalizeNativeTypography(value);
  return {
    ...NATIVE_TEXT_STYLE,
    fontSize: t.size,
    lineHeight: t.lineHeightUnit === 'auto' ? 'normal'
      : t.lineHeightUnit === 'px' ? t.lineHeight + 'px'
      : t.lineHeightUnit === 'percent' ? t.lineHeight + '%' : t.lineHeight,
    letterSpacing: t.letterSpacingUnit ? t.letterSpacing * t.size / 100 : t.letterSpacing,
    textAlign: !t.wrap && t.align === 'justify' ? 'start' : t.align,
    ...(t.verticalAlign ? { alignContent: t.verticalAlign === 'middle' ? 'safe center' : 'safe end' } : {}),
    whiteSpace: t.wrap ? 'pre-wrap' : 'pre',
    overflowWrap: t.wrap ? 'anywhere' : 'normal',
  } as const;
}

export function normalizeNativeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').slice(0, MAX_NATIVE_TEXT_LENGTH).replace(/[\ud800-\udbff]$/, '');
}
