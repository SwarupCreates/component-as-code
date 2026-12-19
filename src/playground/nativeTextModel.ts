import type { NativeTextSizing, NativeTextTypography } from './types';
import { clamp, colorWithOpacity, normalizeHex, type LayerBase, type LayerProps } from './types';

export const MAX_NATIVE_TEXT_LENGTH = 10_000;
export type TextDimensions = { width: number; height: number };
export type TextPlacement = TextDimensions & { x: number; y: number; parentId?: string; sizing: NativeTextSizing };
export const DEFAULT_TEXT_FILL = '#24231f';

export function hasIntrinsicTextFrame(layer: LayerBase) {
  return layer.kind === 'text' && (layer.typography?.sizing === 'auto-width' || layer.typography?.sizing === 'auto-height');
}

export function resolveTextFill(props: Pick<LayerProps, 'textFill' | 'textFillOpacity'>) {
  return {
    color: typeof props.textFill === 'string' ? normalizeHex(props.textFill, DEFAULT_TEXT_FILL) : DEFAULT_TEXT_FILL,
    opacity: typeof props.textFillOpacity === 'number' && Number.isFinite(props.textFillOpacity)
      ? clamp(props.textFillOpacity, 0, 1) : 1,
  };
}

export function nativeTextColor(props: Pick<LayerProps, 'textFill' | 'textFillOpacity'>) {
  const paint = resolveTextFill(props);
  return colorWithOpacity(paint.color, paint.opacity);
}

export function nativeTextPaintStyle(paint: ReturnType<typeof resolveTextFill>) {
  return { color: colorWithOpacity(paint.color, paint.opacity),
    '--cac-text-fill': paint.color, '--cac-text-fill-opacity': `${paint.opacity * 100}%` };
}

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
  color: DEFAULT_TEXT_FILL,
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
    sizing: data.sizing === 'auto-width' || data.sizing === 'auto-height' || data.sizing === 'fixed' ? data.sizing : undefined,
    kerning: data.kerning === 'normal' || data.kerning === 'none' ? data.kerning : undefined,
    commonLigatures: data.commonLigatures === 'normal' || data.commonLigatures === 'none' ? data.commonLigatures : undefined,
    underline: data.underline === true || undefined,
    strikethrough: data.strikethrough === true || undefined,
    textCase: data.textCase === 'uppercase' || data.textCase === 'lowercase' || data.textCase === 'capitalize' ? data.textCase : undefined,
    wrap: data.wrap !== false,
  };
}

export function nativeTypographyCss(value?: NativeTextTypography) {
  const t = normalizeNativeTypography(value);
  const wrap = t.sizing === 'auto-width' ? false : t.sizing === 'auto-height' ? true : t.wrap;
  return {
    ...NATIVE_TEXT_STYLE,
    fontSize: t.size,
    lineHeight: t.lineHeightUnit === 'auto' ? 'normal'
      : t.lineHeightUnit === 'px' ? t.lineHeight + 'px'
      : t.lineHeightUnit === 'percent' ? t.lineHeight + '%' : t.lineHeight,
    letterSpacing: t.letterSpacingUnit ? t.letterSpacing * t.size / 100 : t.letterSpacing,
    textAlign: !wrap && t.align === 'justify' ? 'start' : t.align,
    ...((!t.sizing || t.sizing === 'fixed') && t.verticalAlign
      ? { alignContent: t.verticalAlign === 'middle' ? 'safe center' : 'safe end' } : {}),
    whiteSpace: wrap ? 'pre-wrap' : 'pre',
    overflowWrap: wrap ? 'anywhere' : 'normal',
    fontKerning: t.kerning,
    fontVariantLigatures: t.commonLigatures === 'none' ? 'no-common-ligatures'
      : t.commonLigatures === 'normal' ? 'common-ligatures' : undefined,
    textDecorationLine: [t.underline ? 'underline' : '', t.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
    textTransform: t.textCase,
  } as const;
}

export const textProbeStyle = {
  position: 'absolute', insetInlineStart: 0, top: 0, height: 'auto', width: 'max-content',
  maxWidth: 'none', boxSizing: 'border-box', overflow: 'visible', visibility: 'hidden',
  pointerEvents: 'none', alignContent: 'start',
} as const;

export function textProbeContent(text: string) {
  return text + (!text || text.endsWith('\n') ? '\u200b' : '');
}

export function normalizeNativeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').slice(0, MAX_NATIVE_TEXT_LENGTH).replace(/[\ud800-\udbff]$/, '');
}

export function animatedTextLayout(typography?: NativeTextTypography) {
  const t = normalizeNativeTypography(typography);
  const animatedLayout = (t.sizing === 'auto-width' || t.sizing === 'auto-height') ? {
    width: t.sizing === 'auto-width' ? 'max-content' : '100%', height: 'auto',
    position: 'absolute' as const, left: '50%', top: '50%', translate: '-50% -50%',
  } : {};
  const lineHeight = t.lineHeightUnit === 'auto' ? 'normal' : t.lineHeightUnit === 'px' ? t.lineHeight + 'px'
    : (t.lineHeight * t.size / (t.lineHeightUnit === 'percent' ? 100 : 1)) + 'px';
  return { lineHeight, ...animatedLayout };
}
