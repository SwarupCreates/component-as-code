import { normalizeNativeTextFont } from './googleFonts';
import { normalizeNativeTypography } from './nativeTextModel';
import { clamp, normalizeHex, type NativeTextAxes, type NativeTextRangeStyle, type NativeTextRun } from './types';

export type NativeTextRange = { start: number; end: number };
export type NativeTextRangeInspector = {
  style: NativeTextRangeStyle;
  mixed: Partial<Record<keyof NativeTextRangeStyle, boolean>>;
  overridden: Partial<Record<keyof NativeTextRangeStyle, boolean>>;
  mixedFamily: boolean;
  mixedFace: boolean;
  overriddenAxes?: NativeTextAxes;
  axisValues: NativeTextRangeStyle['font'][];
  onChange: (patch: NativeTextRangeStyle) => void;
  onAxisChange: (tag: string, value: number | undefined, font: NonNullable<NativeTextRangeStyle['font']>) => void;
};

export function summarizeNativeTextRange(text: string, runs: NativeTextRun[] | undefined, range: NativeTextRange,
  defaults: NativeTextRangeStyle) {
  const pieces = nativeTextPieces(text, runs, range.start, range.end);
  const style = { ...defaults, ...pieces[0]?.style };
  const keys = ['font', 'size', 'tracking', 'fill', 'fillOpacity', 'underline', 'strikethrough'] as const;
  const mixed = Object.fromEntries(keys.map(key => [key, pieces.some(piece =>
    JSON.stringify(piece.style[key] ?? defaults[key]) !== JSON.stringify(style[key]))]));
  const overridden = Object.fromEntries(keys.map(key => [key, pieces.some(piece => piece.style[key] !== undefined)]));
  const axisValues = pieces.map(piece => piece.style.font ?? defaults.font);
  const identity = (font: NativeTextRangeStyle['font']) => JSON.stringify([font?.family, font?.localAsset?.id]);
  const mixedFamily = axisValues.some(font => identity(font) !== identity(style.font));
  const mixedFace = mixedFamily || axisValues.some(font => font?.style !== style.font?.style);
  return { style, mixed, overridden, axisValues, mixedFamily, mixedFace };
}

export function snapNativeTextRange(text: string, range: NativeTextRange): NativeTextRange {
  const offsets = boundaries(text);
  let start = Math.max(0, Math.min(text.length, range.start));
  let end = Math.max(start, Math.min(text.length, range.end));
  while (!offsets.has(start)) start -= 1;
  while (!offsets.has(end)) end += 1;
  return { start, end };
}

export function nativeTextPieces(text: string, runs?: NativeTextRun[], start = 0, end = text.length) {
  const pieces: NativeTextRun[] = [];
  let position = start;
  for (const run of runs ?? []) {
    if (run.end <= start) continue;
    if (run.start >= end) break;
    const from = Math.max(start, run.start);
    if (position < from) pieces.push({ id: `gap:${position}`, start: position, end: from, style: {} });
    position = Math.min(end, run.end);
    pieces.push({ ...run, start: from, end: position });
  }
  if (position < end) pieces.push({ id: `gap:${position}`, start: position, end, style: {} });
  return pieces;
}

const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined;

function boundaries(text: string) {
  // Older engines can still edit whole lines of plain text. Keep a styled string indivisible there.
  return new Set([...(graphemes ? Array.from(graphemes.segment(text), item => item.index) : [0]), text.length]);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function normalizeTextAxes(value: unknown): NativeTextAxes | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const entries = Object.entries(value).filter(([tag, coordinate]) => /^[a-zA-Z0-9]{4}$/.test(tag) && isNumber(coordinate));
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function normalizeRangeStyle(value: unknown): NativeTextRangeStyle {
  if (!value || typeof value !== 'object') return {};
  const style = value as Partial<NativeTextRangeStyle>;
  const font = normalizeNativeTextFont(style.font);
  const axes = normalizeTextAxes(style.axes);
  const tracking = style.tracking;
  return {
    ...(font ? { font } : {}),
    ...(axes ? { axes } : {}),
    ...(isNumber(style.size) ? { size: normalizeNativeTypography({ size: style.size }).size } : {}),
    ...(tracking && isNumber(tracking.value) && (tracking.unit === 'px' || tracking.unit === 'percent') ? {
      tracking: { unit: tracking.unit, value: normalizeNativeTypography({ letterSpacing: tracking.value,
        letterSpacingUnit: tracking.unit }).letterSpacing },
    } : {}),
    ...(typeof style.fill === 'string' && /^#?[a-f\d]{3}(?:[a-f\d]{3})?$/i.test(style.fill)
      ? { fill: normalizeHex(`#${style.fill.replace(/^#/, '')}`) } : {}),
    ...(isNumber(style.fillOpacity) ? { fillOpacity: clamp(style.fillOpacity, 0, 1) } : {}),
    ...(typeof style.underline === 'boolean' ? { underline: style.underline } : {}),
    ...(typeof style.strikethrough === 'boolean' ? { strikethrough: style.strikethrough } : {}),
  };
}

function equalStyle(left: NativeTextRangeStyle, right: NativeTextRangeStyle) {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Canonicalize data at both document and mutation boundaries. Unstyled gaps inherit layer defaults. */
export function normalizeNativeTextRuns(text: string, value: unknown): NativeTextRun[] | undefined {
  if (!text || !Array.isArray(value) || !value.length) return undefined;
  const offsets = boundaries(text);
  const ordered = value.flatMap((raw: unknown) => {
    if (!raw || typeof raw !== 'object') return [];
    const { start, end, style, id } = raw as NativeTextRun;
    if (!offsets.has(start) || !offsets.has(end) || end <= start) return [];
    const validated = normalizeRangeStyle(style);
    if (!Object.keys(validated).length) return [];
    return [{ id: typeof id === 'string' && /^[\w-]{1,96}$/.test(id) ? id : '', start, end, style: validated }];
  }).sort((left, right) => left.start - right.start);
  const runs: NativeTextRun[] = [];
  const reserved = new Set(ordered.map(run => run.id));
  const used = new Set<string>();
  for (const run of ordered) {
    const previous = runs.at(-1);
    const start = Math.max(run.start, previous?.end ?? 0);
    if (start >= run.end) continue;
    if (previous && previous.end === start && equalStyle(previous.style, run.style)) {
      previous.end = run.end;
      continue;
    }
    let id = run.id;
    if (!id || used.has(id)) {
      id = `run-${start.toString(36)}`;
      while (reserved.has(id) || used.has(id)) id += '-';
    }
    used.add(id);
    runs.push({ ...run, id, start });
  }
  return runs.length ? runs : undefined;
}

/** Apply only the supplied properties. An explicit undefined removes that property from the range. */
export function patchNativeTextRange(text: string, value: NativeTextRun[] | undefined, start: number, end: number,
  patch: NativeTextRangeStyle | ((style: NativeTextRangeStyle) => NativeTextRangeStyle)): NativeTextRun[] | undefined {
  const runs = normalizeNativeTextRuns(text, value);
  const offsets = boundaries(text);
  if (end <= start || !offsets.has(start) || !offsets.has(end)) return runs;
  const change = typeof patch === 'function' ? patch : () => patch;
  const next: NativeTextRun[] = [];
  let cursor = start;
  for (const run of runs ?? []) {
    if (run.end <= start || run.start >= end) {
      next.push(run);
      continue;
    }
    const from = Math.max(start, run.start);
    const to = Math.min(end, run.end);
    if (run.start < from) next.push({ ...run, end: from });
    if (cursor < from) next.push({ id: '', start: cursor, end: from, style: change({}) });
    next.push({ ...run, id: run.start < from ? '' : run.id, start: from, end: to, style: { ...run.style, ...change(run.style) } });
    if (run.end > to) next.push({ ...run, id: '', start: to });
    cursor = to;
  }
  if (cursor < end) next.push({ id: '', start: cursor, end, style: change({}) });
  return normalizeNativeTextRuns(text, next);
}

/** Rebase runs after a plain-text edit. When possible, the editor supplies the actual replacement range. */
export function rebaseNativeTextRuns(before: string, after: string, runs?: NativeTextRun[],
  replaced?: { start: number; end: number }): NativeTextRun[] | undefined {
  if (!runs?.length || before === after) return runs;
  const oldOffsets = boundaries(before);
  const newOffsets = boundaries(after);
  const delta = after.length - before.length;
  let start = replaced?.start ?? 0;
  let end = replaced?.end ?? before.length;
  if (!replaced || end < start || !oldOffsets.has(start) || !oldOffsets.has(end) || end + delta < start ||
    before.slice(0, start) !== after.slice(0, start) || before.slice(end) !== after.slice(end + delta)) {
    start = 0;
    end = before.length;
    while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
    while (!oldOffsets.has(start) || !newOffsets.has(start)) start -= 1;
    while (end > start && end + delta > start && before[end - 1] === after[end + delta - 1]) end -= 1;
  }
  // An insertion can combine with neighboring text. Expand the replaced interval to whole clusters.
  while (!oldOffsets.has(start) || !newOffsets.has(start)) start -= 1;
  while (!oldOffsets.has(end) || !newOffsets.has(end + delta)) end += 1;
  const incoming = runs.find(run => run.start < start && start < run.end)
    ?? (start < end ? runs.find(run => run.start === start) : undefined);
  const next: NativeTextRun[] = [];
  for (const run of runs) {
    if (run.start < start) next.push({ ...run, end: Math.min(run.end, start) });
    if (run === incoming && end + delta > start) next.push({ ...run, start, end: end + delta });
    if (run.end > end) next.push({ ...run, start: Math.max(end, run.start) + delta, end: run.end + delta });
  }
  return normalizeNativeTextRuns(after, next);
}
