import { normalizeNativeTypography } from './nativeTextModel';
import { nativeTextPieces, rebaseNativeTextRuns, type NativeTextRange } from './nativeTextRuns';
import { getBaseState, type ComponentProject, type ComponentState, type NativeTextFont, type NativeTextLayer, type NativeTextTypography } from './types';

export function resolveStateText(layer: NativeTextLayer, states: ComponentState[], stateIndex: number): NativeTextLayer {
  const state = states[stateIndex];
  const props = state && state.id !== getBaseState(states)?.id ? state.layers[layer.id] : undefined;
  if (!props?.textTypography && props?.textFont === undefined && !props?.textRuns && !props?.textAxes) return layer;
  const font = props.textFont === undefined ? layer.font : props.textFont ?? undefined;
  const resolvedFont = font && props.textAxes ? { ...font, axes: { ...font.axes, ...props.textAxes } } : font;
  return {
    ...layer, runs: overlayTextRuns(layer.text, layer.runs, props.textRuns, resolvedFont),
    typography: props.textTypography ? normalizeNativeTypography({ ...normalizeNativeTypography(layer.typography), ...props.textTypography }) : layer.typography,
    font: resolvedFont,
  };
}

export function overlayTextRuns(text: string, shared: NativeTextLayer['runs'], overrides: NativeTextLayer['runs'], layerFont?: NativeTextFont) {
  if (!overrides?.length) return shared;
  const defaults = nativeTextPieces(text, shared);
  const patches = nativeTextPieces(text, overrides);
  const runs: NonNullable<NativeTextLayer['runs']> = [];
  let left = 0;
  let right = 0;
  while (left < defaults.length && right < patches.length) {
    const base = defaults[left];
    const override = patches[right];
    const start = Math.max(base.start, override.start);
    const end = Math.min(base.end, override.end);
    const { axes, ...style } = { ...base.style, ...override.style };
    if (axes) {
      const font = style.font ?? layerFont;
      if (font) style.font = { ...font, axes: { ...font.axes, ...axes } };
    }
    if (Object.keys(style).length) runs.push({ id: (override.id.startsWith('gap:') ? base.id : override.id) + '-' + start, start, end, style });
    if (end === base.end) left++;
    if (end === override.end) right++;
  }
  return runs.length ? runs : undefined;
}

export function stateTextTracks(layer: NativeTextLayer, resolved: NativeTextLayer, states: ComponentState[],
  paint: { color: string; opacity: number }) {
  const ranges = states.flatMap(state => state.layers[layer.id]?.textRuns ?? []);
  if (!ranges.length) return resolved.runs;
  const edges = [...new Set([0, layer.text.length, ...ranges.concat(layer.runs ?? []).flatMap(run => [run.start, run.end])])]
    .sort((left, right) => left - right);
  const typography = normalizeNativeTypography(resolved.typography);
  const pieces = nativeTextPieces(layer.text, resolved.runs);
  let index = 0;
  return edges.slice(0, -1).map((start, i) => {
    while (pieces[index] && pieces[index].end <= start) index++;
    return { id: `segment-${start}`, start, end: edges[i + 1], style: {
      font: resolved.font, size: typography.size, fill: paint.color, fillOpacity: paint.opacity,
      ...pieces[index]?.style,
    } };
  });
}

export function typographyStatePatch(base: NativeTextTypography, current: NativeTextTypography, next: NativeTextTypography,
  original?: Partial<NativeTextTypography>): Partial<NativeTextTypography> | undefined {
  const patch = { ...original };
  for (const key of Object.keys({ ...current, ...next }) as (keyof NativeTextTypography)[]) {
    if (next[key] === current[key]) continue;
    if (next[key] === base[key]) delete patch[key];
    else {
      // Use explicit reset values for optional fields cleared by a secondary state.
      Object.assign(patch, { [key]: next[key] ?? null });
    }
  }
  return Object.keys(patch).length ? patch : undefined;
}

export type TextEditStep = { text: string; range?: NativeTextRange };

export function rebaseStateTextRuns(before: string, after: string, runs: NativeTextLayer['runs'], edits: TextEditStep[]) {
  if (!runs) return runs;
  for (const edit of edits) {
    runs = rebaseNativeTextRuns(before, edit.text, runs, edit.range);
    before = edit.text;
  }
  return rebaseNativeTextRuns(before, after, runs);
}

export function editSharedText(project: ComponentProject, layer: NativeTextLayer, text: string, runs: NativeTextLayer['runs'],
  edits: TextEditStep[]): ComponentProject {
  const hasTextEdits = text !== layer.text || edits.length > 0;
  const states = !hasTextEdits ? project.states : project.states.map(state => {
    const props = state.layers[layer.id];
    if (!props?.textRuns) return state;
    const textRuns = rebaseStateTextRuns(layer.text, text, props.textRuns, edits);
    return { ...state, layers: { ...state.layers, [layer.id]: { ...props, textRuns } } };
  });
  const committedRuns = hasTextEdits && text === layer.text && runs === layer.runs ? [...(runs ?? [])] : runs;
  return { ...project, states, layers: project.layers.map(item => item.id === layer.id ? { ...layer, text, runs: committedRuns } : item) };
}

export const textTransitionProperties = ['font-variation-settings', 'font-size', 'letter-spacing', 'line-height', 'color'];
export function hasStateText(layer: NativeTextLayer, states: ComponentState[]) {
  return states.some(state => {
    if (state.isBase) return false;
    const props = state.layers[layer.id];
    return props && (props.textTypography || props.textFont !== undefined || props.textAxes || props.textRuns?.length ||
      props.textFill !== undefined || props.textFillOpacity !== undefined);
  });
}
