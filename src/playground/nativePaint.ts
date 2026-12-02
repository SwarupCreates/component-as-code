import { clamp, normalizeHex, resolveLayerFillPaint, resolveLayerProps, resolveLayerStrokePaint,
  type ComponentState, type NativeGradient, type VectorPaint, type VectorPathLayer } from './types';

export function defaultGradient(kind: NativeGradient['kind'], color: string): NativeGradient {
  return {
    kind, x1: 0, y1: 0, x2: 1, y2: 1, cx: 0.5, cy: 0.5, r: 0.5,
    stops: [{ offset: 0, color: normalizeHex(color), opacity: 1 }, { offset: 1, color: '#ffffff', opacity: 1 }],
  };
}

export type PaintChannel = 'fill' | 'stroke';
export const nativePaintId = (instance: string, layerId: string) =>
  instance + '-native-' + Array.from(layerId, character => character.codePointAt(0)!.toString(36)).join('-');

export function nativeStrokeIds(id: string, normalizedCount: number | null, openD: string) {
  if (normalizedCount !== null) return Array.from({ length: normalizedCount }, (_, index) => id + '-stroke-' + index);
  return openD ? [id + '-path', id + '-open'] : [id + '-path'];
}
export type NativePaintTrack = {
  key: string;
  channel: PaintChannel;
  opacity: number;
  color?: string;
  gradient?: {
    kind: NativeGradient['kind'];
    coords: Record<string, number>;
    stops: NativeGradient['stops'];
  };
};

const normalized = (value: number, fallback: number) => Number.isFinite(value) ? clamp(value, 0, 1) : fallback;

export function nativePaintFrames(states: ComponentState[], layer: VectorPathLayer): NativePaintTrack[][] | null {
  const usesAdvancedPaint = states.some(state => {
    const props = state.layers[layer.id];
    return [props?.fillPaint, props?.strokePaint].some(p => p?.kind === 'none' || p?.kind === 'gradient' && p.definition);
  });
  if (!usesAdvancedPaint) return null;
  const layers = states.map((_, index) => resolveLayerProps(states, index, layer.id));
  const fills = layers.map(resolveLayerFillPaint);
  const strokes = layers.map(resolveLayerStrokePaint);
  if (![fills, strokes].some(paints =>
    paints.some(paint => paint.kind === 'gradient' && paint.definition) ||
    paints.some(paint => paint.kind === 'none') && paints.some(paint => paint.kind === 'solid'),
  )) {
    return null;
  }
  const tracks = new Map<string, { sample: NativePaintTrack; states: Map<number, NativePaintTrack> }>();
  for (const channel of ['fill', 'stroke'] as const) {
    layers.forEach((props, index) => {
      const paint: VectorPaint = (channel === 'fill' ? fills : strokes)[index];
      if (paint.kind === 'none') return;
      if (paint.kind === 'gradient' && !paint.definition) return;
      const gradient = paint.kind === 'gradient' ? paint.definition : undefined;
      const stops = gradient ? normalizedStops(gradient) : undefined;
      const kind = gradient?.kind === 'radial' ? 'radial' : 'linear';
      const key = channel + '-' + (gradient ? kind + '-' + stops!.length : 'solid');
      const track: NativePaintTrack = { key, channel, opacity: normalized(paint.opacity, 1) };
      if (paint.kind === 'solid') track.color = paint.color;
      if (gradient && stops) {
        const { width, height } = props.pathGeometry ?? layer.geometry;
        const x = (value: number, fallback: number) => (normalized(value, fallback) - 0.5) * width;
        const y = (value: number, fallback: number) => (normalized(value, fallback) - 0.5) * height;
        track.gradient = {
          kind, stops,
          coords: kind === 'linear'
            ? { x1: x(gradient.x1, 0), y1: y(gradient.y1, 0), x2: x(gradient.x2, 1), y2: y(gradient.y2, 1) }
            : { cx: x(gradient.cx, 0.5), cy: y(gradient.cy, 0.5), r: Math.max(0.001, normalized(gradient.r, 0.5) * Math.max(width, height)) },
        };
      }
      const entry = tracks.get(key) ?? { sample: track, states: new Map() };
      entry.states.set(index, track);
      tracks.set(key, entry);
    });
  }
  return states.map((_, index) => Array.from(tracks.values(), entry =>
    entry.states.get(index) ?? { ...entry.sample, opacity: 0 },
  ));
}

function normalizedStops(gradient: NativeGradient) {
  const stops = Array.isArray(gradient.stops) ? gradient.stops.filter(Boolean).slice(0, 16) : [];
  if (stops.length < 2) return defaultGradient(gradient.kind, '#22231e').stops;
  return stops.map(stop => ({
    offset: normalized(stop.offset, 0),
    color: normalizeHex(typeof stop.color === 'string' ? stop.color : ''),
    opacity: normalized(stop.opacity, 1),
  })).sort((a, b) => a.offset - b.offset);
}
