import { supportsStrokeAlignment } from './shapes';
import { clamp, normalizeHex, resolveLayerFillPaint, resolveLayerProps, resolveLayerStrokePaint,
  type ComponentState, type NativeGradient, type VectorPaint, type LayerBase } from './types';
import { hasStrokePattern } from './strokeTrim';

export function defaultGradient(kind: NativeGradient['kind'], color: string): NativeGradient {
  return {
    kind, x1: 0, y1: 0, x2: 1, y2: 1, cx: 0.5, cy: 0.5, r: 0.5,
    stops: [{ offset: 0, color: normalizeHex(color), opacity: 1 }, { offset: 1, color: '#ffffff', opacity: 1 }],
  };
}

export const gradientStopId = (stop: NativeGradient['stops'][number], index: number) => stop.id ?? 'legacy-' + index;

export function editGradientStop(gradient: NativeGradient, id: string, patch: Partial<NativeGradient['stops'][number]>) {
  return {
    ...gradient,
    stops: gradient.stops.map((stop, index) => {
      const stopId = gradientStopId(stop, index);
      return { ...stop, ...(stopId === id ? patch : {}), id: stopId };
    }),
  };
}

export function addGradientStop(gradient: NativeGradient, offset: number, id: string) {
  const stops = normalizedStops(gradient);
  const left = [...stops].reverse().find(stop => stop.offset <= offset) ?? stops[0];
  const right = stops.find(stop => stop.offset > offset) ?? stops[stops.length - 1];
  const fraction = left.offset === right.offset ? 0 : clamp((offset - left.offset) / (right.offset - left.offset), 0, 1);
  const opacity = left.opacity + (right.opacity - left.opacity) * fraction;
  const color = '#' + [1, 3, 5].map(start => {
    const a = Number.parseInt(left.color.slice(start, start + 2), 16);
    const b = Number.parseInt(right.color.slice(start, start + 2), 16);
    const channel = opacity > 0
      ? (a * left.opacity * (1 - fraction) + b * right.opacity * fraction) / opacity
      : a + (b - a) * fraction;
    return Math.round(channel).toString(16).padStart(2, '0');
  }).join('');
  return {
    ...gradient,
    stops: [...gradient.stops.map((stop, index) => ({ ...stop, id: gradientStopId(stop, index) })), { id, offset, color, opacity }],
  };
}

export type PaintChannel = 'fill' | 'stroke';
export const nativePaintId = (instance: string, layerId: string) =>
  instance + '-native-' + Array.from(layerId, character => character.codePointAt(0)!.toString(36)).join('-');

export function nativeStrokeIds(id: string, normalizedCount: number | null, openD: string, decorated = false) {
  if (normalizedCount !== null) return Array.from({ length: normalizedCount }, (_, index) => id + '-stroke-' + index + (decorated ? '-ink' : ''));
  return openD ? [id + '-path', id + '-open'] : [id + '-path'];
}
export type NativePaintTrack = { maskBounds?: { x: number; y: number; width: number; height: number }; alignment?: 'inner' | 'center' | 'outer';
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

export function nativeGradientFrame(gradient: NativeGradient, x: number, y: number, width: number, height: number): NonNullable<NativePaintTrack['gradient']> {
  const coordX = (value: number, fallback: number) => x + normalized(value, fallback) * width;
  const coordY = (value: number, fallback: number) => y + normalized(value, fallback) * height;
  const kind = gradient.kind === 'radial' ? 'radial' : 'linear';
  return {
    kind, stops: normalizedStops(gradient),
    coords: kind === 'linear'
      ? { x1: coordX(gradient.x1, 0), y1: coordY(gradient.y1, 0), x2: coordX(gradient.x2, 1), y2: coordY(gradient.y2, 1) }
      : { cx: coordX(gradient.cx, 0.5), cy: coordY(gradient.cy, 0.5), r: Math.max(0.001, normalized(gradient.r, 0.5) * Math.max(width, height)) },
  };
}

export function nativePaintFrames(states: ComponentState[], layer: LayerBase): NativePaintTrack[][] | null {
  if (layer.kind !== 'shape' && layer.kind !== 'path') return null;
  const patterned = hasStrokePattern(states, layer.id);
  const usesAdvancedPaint = states.some(state => {
    const props = state.layers[layer.id];
    return [props?.fillPaint, props?.strokePaint].some(p =>
      p?.kind === 'gradient' && p.definition || layer.kind === 'path' && p?.kind === 'none');
  });
  const aligned = states.some(state => {
    const mode = state.layers[layer.id]?.strokeAlignment;
    return mode === 'inner' || mode === 'outer';
  });
  if (!aligned && !usesAdvancedPaint && !patterned) return null;
  const layers = states.map((_, index) => resolveLayerProps(states, index, layer.id));
  const fills = layers.map(resolveLayerFillPaint);
  const strokes = layers.map(resolveLayerStrokePaint);
  if (!aligned && !patterned && ![fills, strokes].some(paints =>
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
        const bounds = layer.kind === 'path' ? props.pathGeometry ?? layer.geometry : null;
        const width = bounds?.width ?? Math.max(8, props.width);
        const height = bounds?.height ?? Math.max(8, props.height);
        const origin = bounds ? 0.5 : 0;
        track.gradient = nativeGradientFrame(gradient, -origin * width, -origin * height, width, height);
      }
      const entry = tracks.get(key) ?? { sample: track, states: new Map() };
      entry.states.set(index, track);
      tracks.set(key, entry);
    });
  }
  // Keep a stable region through trims and state changes. A percentage of
  // the painted bbox can collapse on thin contours or clip wide miters.
  const bounds = aligned ? layers.map(props => {
    const geometry = layer.kind === 'path' ? props.pathGeometry ?? layer.geometry : undefined;
    const width = geometry?.width ?? Math.max(8, props.width);
    const height = geometry?.height ?? Math.max(8, props.height);
    const pad = Math.ceil(props.strokeWidth * (props.strokeLinejoin === 'miter' ? 4 : 2)) + 2;
    return { left: (geometry ? width / 2 : 0) + pad, top: (geometry ? height / 2 : 0) + pad,
      right: (geometry ? width / 2 : width) + pad, bottom: (geometry ? height / 2 : height) + pad };
  }) : [];
  const left = Math.max(0, ...bounds.map(b => b.left));
  const top = Math.max(0, ...bounds.map(b => b.top));
  const maskBounds = aligned ? { x: -left, y: -top,
    width: left + Math.max(...bounds.map(b => b.right)), height: top + Math.max(...bounds.map(b => b.bottom)) } : undefined;
  return states.map((_, index) => Array.from(tracks.values(), entry => ({
    maskBounds,
    ...(entry.states.get(index) ?? { ...entry.sample, opacity: 0 }),
    alignment: aligned && supportsStrokeAlignment(layer, layers[index]) ? layers[index].strokeAlignment : undefined,
  })));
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
