import { clamp, type ComponentState, type LayerProps, type VectorGeometry } from './types';
import { compileSubpath, pathSegments } from './vectorPath';

export const trimTransitionProperties = ['stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'visibility'];
export const patternTransitionProperties = ['stroke-dasharray', 'stroke-dashoffset', 'stroke-width'];
const contourPeriod = 1.001;

export function hasStrokePattern(states: ComponentState[], layerId: string) {
  return states.some(state => {
    const pattern = state.layers[layerId]?.strokePattern;
    return pattern === 'dashed' || pattern === 'dotted';
  });
}

export function resolveStrokePattern(props: Partial<LayerProps>) {
  const dotted = props.strokePattern === 'dotted';
  const dashed = props.strokePattern === 'dashed';
  const width = props.strokeWidth ?? 1;
  const size = (value: number | undefined, fallback: number, min: number) =>
    value !== undefined && Number.isFinite(value) ? clamp(value, min, 512) : fallback;
  const dash = dotted ? 0 : size(props.strokeDashLength, 8, 0.5);
  const gap = size(props.strokeGapLength, dotted ? Math.max(2, width * 2) : 5, 0.5);
  return {
    strokeLinecap: dotted ? 'round' as const : props.strokeLinecap ?? 'round',
    strokeDasharray: dashed || dotted ? `${dash}px ${gap}px` : 'none',
    strokeDashoffset: size(props.strokeDashOffset, 0, -512),
  };
}

function normalized(value: number | undefined, fallback: number, min = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, 1) : fallback;
}

export function resolveStrokeTrim(props: Partial<LayerProps>) {
  const start = normalized(props.strokeTrimStart, 0);
  const end = normalized(props.strokeTrimEnd, 1);
  const offset = normalized(props.strokeTrimOffset, 0, -1);
  const direction = props.strokeTrimDirection === 'reverse' ? 'reverse' : 'forward';
  const length = Math.max(0, end - start);
  const position = direction === 'reverse' ? 1 - end - offset : start + offset;
  // Keep the next repeated cap beyond the endpoint. A complete span has no gap.
  const dash = length === 1 ? contourPeriod : length;
  return {
    start, end, offset, direction,
    length, position,
    dasharray: `${dash}px ${Number((contourPeriod - dash).toFixed(9))}px`,
    dashoffset: -position,
    visibility: length === 0 ? 'hidden' as const : 'inherit' as const,
  };
}

export function hasStrokeTrim(states: ComponentState[], layerId: string) {
  return states.some(state => {
    const layer = state.layers[layerId];
    return layer && (layer.strokeTrimStart !== undefined || layer.strokeTrimEnd !== undefined ||
      layer.strokeTrimOffset !== undefined || layer.strokeTrimDirection !== undefined);
  });
}

export function compileStrokeContours(geometry: VectorGeometry, normalizeCubics = false) {
  return geometry.subpaths
    .filter(path => pathSegments(path).some(({ from, to, p1, p2 }) =>
      [to, p1, p2].some(point => point.x !== from.x || point.y !== from.y),
    ))
    .map(path => ({ id: path.id, d: compileSubpath(path, normalizeCubics) }));
}
