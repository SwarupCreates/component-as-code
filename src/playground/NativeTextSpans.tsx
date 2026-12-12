import { useAuthoredFontCss } from './authoredFontFace';
import { normalizeNativeTypography } from './nativeTextModel';
import { nativeTextPieces } from './nativeTextRuns';
import type { NativeTextFont, NativeTextRangeStyle, NativeTextRun, NativeTextTypography } from './types';

export function nativeRangeCss(style: NativeTextRangeStyle, typography?: NativeTextTypography) {
  const base = normalizeNativeTypography(typography);
  const size = style.size ?? base.size;
  const tracking = style.tracking ?? { value: base.letterSpacing, unit: base.letterSpacingUnit ?? 'px' };
  const decoration = [style.underline ?? base.underline ? 'underline' : '',
    style.strikethrough ?? base.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ');
  return {
    fontSize: style.size,
    letterSpacing: tracking.unit === 'percent' ? size * tracking.value / 100 : tracking.value,
    textDecorationLine: decoration || undefined,
    color: style.fill !== undefined || style.fillOpacity !== undefined
      ? `color-mix(in srgb, ${style.fill ?? 'var(--cac-text-fill)'} ${style.fillOpacity === undefined
        ? 'var(--cac-text-fill-opacity)' : `${style.fillOpacity * 100}%`}, transparent)` : undefined,
  };
}

function FontSpan({ font, text, style, id, transition }: {
  font: NativeTextFont; text: string; style: ReturnType<typeof nativeRangeCss>; id: string; transition?: string;
}) {
  return <span data-text-run={id} style={{ ...style, transition, ...useAuthoredFontCss(font, text, Boolean(transition)) }}>{text}</span>;
}

export function NativeTextSpans({ text, runs, typography, start = 0, end = text.length, transition }: {
  text: string; runs?: NativeTextRun[]; typography?: NativeTextTypography; start?: number; end?: number; transition?: string;
}) {
  if (!runs?.length) return text.slice(start, end);
  const decorations = typography?.underline || typography?.strikethrough;
  return nativeTextPieces(text, runs, start, end).map(piece => {
    const value = text.slice(piece.start, piece.end);
    if (!decorations && !Object.keys(piece.style).length) return value;
    const css = nativeRangeCss(piece.style, typography);
    const font = piece.style.font;
    return font ? <FontSpan key={transition ? JSON.stringify([piece.id, font.family, font.style, font.localAsset?.id]) : piece.id}
      id={piece.id} font={font} text={value} style={css} transition={transition} />
      : <span key={piece.id} data-text-run={piece.id} style={{ ...css, transition }}>{value}</span>;
  });
}
