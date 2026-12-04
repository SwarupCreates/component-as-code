import { parseSvgColor } from './svgPaint';
import { defaultGradient } from './nativePaint';
import { clamp, type SvgNode, type VectorGeometry, type VectorPaint } from './types';
import type { PathPoint } from './vectorPath';
import { svgNumber } from './svgDecompositionTransform';

export function svgOpacity(value?: string) {
  if (value === undefined) return 1;
  const raw = value.trim();
  return clamp(raw.endsWith('%') ? svgNumber(raw.slice(0, -1)) / 100 : svgNumber(raw), 0, 1);
}

function gradientPaint(
  node: SvgNode,
  opacity: number,
  geometry: VectorGeometry,
  center: PathPoint,
): VectorPaint | null {
  const { attrs } = node;
  const kind = node.tag === 'linearGradient' ? 'linear' : node.tag === 'radialGradient' ? 'radial' : null;
  const userSpace = attrs.gradientUnits === 'userSpaceOnUse';
  if (!kind || attrs.href || attrs.xlinkHref || attrs.gradientTransform || attrs.style || attrs.className ||
      (attrs.gradientUnits && !userSpace && attrs.gradientUnits !== 'objectBoundingBox') ||
      (attrs.spreadMethod && attrs.spreadMethod !== 'pad') ||
      (attrs.colorInterpolation && attrs.colorInterpolation !== 'sRGB')) return null;
  const stops = [];
  let offset = 0;
  for (const child of node.children) {
    if (child.tag === 'title' || child.tag === 'desc' || child.tag === '#text') continue;
    if (child.tag !== 'stop' || child.attrs.style || child.attrs.className || child.children.length) return null;
    const raw = child.attrs.offset?.trim() ?? '0';
    const next = raw.endsWith('%') ? svgNumber(raw.slice(0, -1)) / 100 : svgNumber(raw);
    const stopOpacity = svgOpacity(child.attrs.stopOpacity);
    const paint = parseSvgColor(child.attrs.stopColor ?? '#000000', stopOpacity);
    if (!Number.isFinite(next) || !Number.isFinite(stopOpacity) || paint?.kind !== 'solid') return null;
    offset = clamp(next, offset, 1);
    stops.push({ id: 'svg-stop-' + stops.length, offset, color: paint.color, opacity: paint.opacity });
  }
  if (stops.length === 1) return { kind: 'solid', color: stops[0].color, opacity: opacity * stops[0].opacity };
  if (stops.length === 0) return null;
  const definition = { ...defaultGradient(kind, stops[0].color), stops };
  const { width, height } = geometry;
  if (!userSpace && Math.min(width, height) <= 1) return null;
  const normalized = (value: string | undefined, fallback: number, origin: number, size: number) => {
    if (!userSpace) {
      const raw = value?.trim();
      return raw?.endsWith('%') ? svgNumber(raw.slice(0, -1)) / 100 : svgNumber(raw, fallback);
    }
    // SVG user-space percentages depend on the source viewport, not the path.
    return (svgNumber(value, NaN) - origin) / size;
  };
  const x = (key: string, fallback: number) => normalized(attrs[key], fallback, center.x - width / 2, width);
  const y = (key: string, fallback: number) => normalized(attrs[key], fallback, -center.y - height / 2, height);
  let coords: number[];
  if (kind === 'linear') {
    Object.assign(definition, { x1: x('x1', 0), y1: y('y1', 0), x2: x('x2', 1), y2: y('y2', 0) });
    coords = [definition.x1, definition.y1, definition.x2, definition.y2];
    if (definition.x1 === definition.x2 && definition.y1 === definition.y2) return null;
  } else {
    if (!userSpace && Math.abs(width - height) > 1e-8) return null;
    const cx = x('cx', 0.5), cy = y('cy', 0.5);
    if ((attrs.fx !== undefined && x('fx', 0.5) !== cx) ||
        (attrs.fy !== undefined && y('fy', 0.5) !== cy) || svgNumber(attrs.fr) !== 0) return null;
    const r = normalized(attrs.r, 0.5, 0, Math.max(width, height));
    if (r * Math.max(width, height) < 0.001) return null;
    Object.assign(definition, { cx, cy, r });
    coords = [cx, cy, r];
  }
  return coords.every(value => value >= 0 && value <= 1)
    ? { kind: 'gradient', gradientId: node.attrs.id, definition, opacity }
    : null;
}

export function materializeSvgPaint(
  value: string,
  opacity: number,
  definitions: Map<string, SvgNode>,
  geometry: VectorGeometry,
  center: PathPoint,
  color?: string,
): VectorPaint | null {
  if (!Number.isFinite(opacity)) return null;
  const raw = value.trim();
  if (raw.toLowerCase() === 'currentcolor') return color ? parseSvgColor(color, opacity) : null;
  const gradient = /^url\(\s*['"]?#([^\s'")]+)['"]?\s*\)$/.exec(raw);
  if (gradient) {
    const definition = definitions.get(gradient[1]);
    return definition ? gradientPaint(definition, opacity, geometry, center) : null;
  }
  return parseSvgColor(raw, opacity);
}
