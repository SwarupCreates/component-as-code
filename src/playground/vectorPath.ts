import type { BezierAnchor, BezierHandle, ComponentState, HandleMode, VectorGeometry, VectorSubpath } from './types';

export function getOpenEndpoint(geometry: VectorGeometry, anchorIds: string[]) {
  if (anchorIds.length !== 1) return undefined;
  for (const subpath of geometry.subpaths) {
    if (subpath.closed || subpath.anchors.length < 2) continue;
    const fromStart = subpath.anchors[0].id === anchorIds[0];
    if (fromStart || subpath.anchors.at(-1)?.id === anchorIds[0]) return { subpath, fromStart };
  }
}

export function reverseSubpath(path: VectorSubpath): VectorSubpath {
  return {
    ...path,
    anchors: [...path.anchors].reverse().map(anchor => ({
      ...anchor, inHandle: anchor.outHandle, outHandle: anchor.inHandle,
    })),
  };
}

export type PathPoint = { x: number; y: number };
export type PathSegment = {
  index: number;
  from: BezierAnchor;
  to: BezierAnchor;
  p1: PathPoint;
  p2: PathPoint;
  cubic: boolean;
};

const point = (p: PathPoint, h?: BezierHandle): PathPoint => ({ x: p.x + (h?.dx ?? 0), y: p.y + (h?.dy ?? 0) });
const offset = (p: PathPoint, origin: PathPoint): BezierHandle => ({ dx: p.x - origin.x, dy: p.y - origin.y });
const lerp = (a: PathPoint, b: PathPoint, t: number): PathPoint => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const distance = (a: PathPoint, b: PathPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const handleLength = (h?: BezierHandle) => Math.hypot(h?.dx ?? 0, h?.dy ?? 0);

export function pathSegments(subpath: VectorSubpath): PathSegment[] {
  return subpath.anchors.slice(0, subpath.closed ? undefined : -1).map((from, index) => {
    const to = subpath.anchors[(index + 1) % subpath.anchors.length];
    return { index, from, to, p1: point(from, from.outHandle), p2: point(to, to.inHandle), cubic: Boolean(handleLength(from.outHandle) || handleLength(to.inHandle)) };
  });
}

const format = (value: number) => String(Number(value.toFixed(8)));
const svgPoint = ({ x, y }: PathPoint) => format(x) + ' ' + format(-y);

export function compileSubpath(subpath: VectorSubpath, normalizeCubics = false): string {
  if (!subpath.anchors.length) return '';
  const parts = ['M ' + svgPoint(subpath.anchors[0])];
  for (const { index, from, to, p1, p2, cubic } of pathSegments(subpath)) {
    if (cubic) parts.push('C ' + [p1, p2, to].map(svgPoint).join(' '));
    else if (normalizeCubics) parts.push('C ' + [lerp(from, to, 1 / 3), lerp(from, to, 2 / 3), to].map(svgPoint).join(' '));
    else if (!subpath.closed || index < subpath.anchors.length - 1) parts.push('L ' + svgPoint(to));
  }
  if (subpath.closed) parts.push('Z');
  return parts.join(' ');
}

export function compileVectorPath(geometry: VectorGeometry, normalizeCubics = false) {
  const closed = geometry.subpaths.filter(path => path.closed);
  const open = geometry.subpaths.filter(path => !path.closed);
  const primary = closed.length ? closed : open;
  return {
    viewBox: [-geometry.width / 2, -geometry.height / 2, geometry.width, geometry.height].map(format).join(' '),
    d: primary.map(path => compileSubpath(path, normalizeCubics)).join(' '),
    openD: closed.length ? open.map(path => compileSubpath(path, normalizeCubics)).join(' ') : '',
    isOpen: closed.length === 0,
    fillRule: geometry.fillRule,
  };
}

export function pathTopology(geometry: VectorGeometry): string {
  return JSON.stringify([geometry.width, geometry.height, geometry.subpaths.map(path => [
    path.id, path.closed, path.anchors.map(anchor => anchor.id),
  ])]);
}

export function hasStatePathGeometry(states: ComponentState[], layerId: string) {
  return states.some(state => Boolean(state.layers[layerId]?.pathGeometry || state.layers[layerId]?.cornerRadii));
}

export function splitSegment(path: VectorSubpath, index: number, t: number, id: string): VectorSubpath {
  const segment = pathSegments(path)[index];
  if (!segment || t <= 0 || t >= 1) return path;
  const { from, to, p1, p2, cubic } = segment;
  const anchors = path.anchors.slice();
  let anchor: BezierAnchor = { ...lerp(from, to, t), id, handleMode: 'corner' };
  if (cubic) {
    const a = lerp(from, p1, t);
    const b = lerp(p1, p2, t);
    const c = lerp(p2, to, t);
    const d = lerp(a, b, t);
    const e = lerp(b, c, t);
    const at = lerp(d, e, t);
    anchor = { ...at, id, handleMode: 'smooth', inHandle: offset(d, at), outHandle: offset(e, at) };
    // Shortening one side of a mirrored anchor changes its mode, not its opposite curve.
    anchors[index] = { ...from, outHandle: offset(a, from), handleMode: from.handleMode === 'mirrored' ? 'smooth' : from.handleMode };
    anchors[(index + 1) % anchors.length] = { ...to, inHandle: offset(c, to), handleMode: to.handleMode === 'mirrored' ? 'smooth' : to.handleMode };
  }
  anchors.splice(index + 1, 0, anchor);
  return { ...path, anchors };
}

export function moveBezierHandle(anchor: BezierAnchor, side: 'inHandle' | 'outHandle', handle: BezierHandle, independent = false): BezierAnchor {
  const opposite = side === 'inHandle' ? 'outHandle' : 'inHandle';
  const mode = independent ? 'independent' : anchor.handleMode;
  const next = { ...anchor, handleMode: mode, [side]: handle };
  const length = handleLength(handle);
  if (mode === 'mirrored' || (mode === 'smooth' && length > 0)) {
    const ratio = mode === 'mirrored' ? 1 : handleLength(anchor[opposite]) / length;
    next[opposite] = { dx: -handle.dx * ratio, dy: -handle.dy * ratio };
  }
  return next;
}

export function setHandleMode(path: VectorSubpath, index: number, mode: HandleMode): BezierAnchor {
  const anchor = path.anchors[index];
  if (mode === 'corner') return { ...anchor, handleMode: mode, inHandle: undefined, outHandle: undefined };
  if (mode === 'independent') return { ...anchor, handleMode: mode };
  const count = path.anchors.length;
  const previous = path.anchors[index - 1] ?? (path.closed ? path.anchors[count - 1] : anchor);
  const next = path.anchors[index + 1] ?? (path.closed ? path.anchors[0] : anchor);
  const fallback = { dx: (next.x - previous.x) / 6, dy: (next.y - previous.y) / 6 };
  const incoming = anchor.inHandle;
  const out = handleLength(anchor.outHandle) ? anchor.outHandle! : handleLength(incoming) ? { dx: -incoming!.dx, dy: -incoming!.dy } : fallback;
  const seeded = { ...anchor, handleMode: mode, inHandle: incoming ?? out };
  return moveBezierHandle(seeded, 'outHandle', out);
}

export function isValidSubpath(path: VectorSubpath) {
  const min = path.closed ? 3 : 2;
  return path.anchors.length >= min && new Set(path.anchors.map(svgPoint)).size >= min;
}

export function normalizeVectorGeometry(value: VectorGeometry | undefined): VectorGeometry {
  const ids = new Set<string>();
  let counter = 0;
  const unique = (id: string) => {
    let result = id;
    while (!result || ids.has(result)) result = 'point-' + ++counter;
    ids.add(result);
    return result;
  };
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  const handle = (h?: BezierHandle) => h && finite(h.dx) && finite(h.dy) ? { dx: h.dx, dy: h.dy } : undefined;
  const subpaths = (Array.isArray(value?.subpaths) ? value.subpaths : []).filter(Boolean).map(path => ({
    id: unique(typeof path.id === 'string' ? path.id : ''),
    closed: path.closed === true,
    anchors: (Array.isArray(path.anchors) ? path.anchors : []).filter(a => a && finite(a.x) && finite(a.y)).map(a => ({
      id: unique(typeof a.id === 'string' ? a.id : ''),
      x: a.x, y: a.y, inHandle: handle(a.inHandle), outHandle: handle(a.outHandle),
      handleMode: (['corner', 'smooth', 'mirrored', 'independent'] as const).includes(a.handleMode) ? a.handleMode : 'corner' as const,
    })),
  })).filter(isValidSubpath);
  return {
    width: finite(value?.width) && value.width > 0 ? value.width : 1,
    height: finite(value?.height) && value.height > 0 ? value.height : 1,
    fillRule: value?.fillRule === 'evenodd' ? 'evenodd' : 'nonzero',
    subpaths,
  };
}

export function frameSubpath(path: VectorSubpath) {
  const points = path.anchors.flatMap(a => [a, point(a, a.inHandle), point(a, a.outHandle)]);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
  const x = (minX + maxX) / 2, y = (minY + maxY) / 2;
  const width = Math.max(1, maxX - minX), height = Math.max(1, maxY - minY);
  const geometry: VectorGeometry = {
    width, height, fillRule: 'nonzero',
    subpaths: [{ ...path, anchors: path.anchors.map(a => ({ ...a, x: a.x - x, y: a.y - y })) }],
  };
  return { x, y, width, height, geometry };
}

export function rekeyVectorGeometry(geometry: VectorGeometry, id: string): VectorGeometry {
  return createVectorGeometryRekeyer(id)(geometry);
}

export function createVectorGeometryRekeyer(layerId: string) {
  const ids = new Map<string, string>();
  const key = (original: string) => {
    const existing = ids.get(original);
    if (existing) return existing;
    const next = layerId + '-vector-' + ids.size;
    ids.set(original, next);
    return next;
  };
  return (value: VectorGeometry): VectorGeometry => {
    const geometry = normalizeVectorGeometry(value);
    return {
      ...geometry,
      subpaths: geometry.subpaths.map(path => ({
        ...path, id: key(path.id),
        anchors: path.anchors.map(anchor => ({ ...anchor, id: key(anchor.id) })),
      })),
    };
  };
}

export function pointOnSegment(segment: PathSegment, t: number): PathPoint {
  if (!segment.cubic) return lerp(segment.from, segment.to, t);
  const a = lerp(segment.from, segment.p1, t), b = lerp(segment.p1, segment.p2, t), c = lerp(segment.p2, segment.to, t);
  return lerp(lerp(a, b, t), lerp(b, c, t), t);
}

// Extrema must be found after projection. Rotating a tight local rectangle
// would overstate the bounds of a curve inside that rectangle.
export function vectorExtrema(geometry: VectorGeometry, project: (p: PathPoint) => PathPoint) {
  function roots(p0: number, p1: number, p2: number, p3: number) {
    const a = p3 - 3 * p2 + 3 * p1 - p0, b = 2 * (p2 - 2 * p1 + p0), c = p1 - p0;
    if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return [];
    const delta = Math.sqrt(discriminant);
    return [(-b + delta) / (2 * a), (-b - delta) / (2 * a)];
  }
  return geometry.subpaths.flatMap(path => [
    ...path.anchors.map(project),
    ...pathSegments(path).flatMap(segment => {
      if (!segment.cubic) return [];
      const [p0, p1, p2, p3] = [segment.from, segment.p1, segment.p2, segment.to].map(project);
      return [...roots(p0.x, p1.x, p2.x, p3.x), ...roots(p0.y, p1.y, p2.y, p3.y)]
        .filter(t => t > 0 && t < 1).map(t => project(pointOnSegment(segment, t)));
    }),
  ]);
}

export function nearestSegment(paths: VectorSubpath[], target: PathPoint, project: (p: PathPoint) => PathPoint, maxDistance: number) {
  let hit: { path: VectorSubpath; index: number; t: number; distance: number } | undefined;
  for (const path of paths) for (const segment of pathSegments(path)) {
    const from = { ...segment.from, ...project(segment.from) };
    const to = { ...segment.to, ...project(segment.to) };
    const p1 = project(segment.p1), p2 = project(segment.p2);
    const radius = hit?.distance ?? maxDistance;
    if (target.x < Math.min(from.x, p1.x, p2.x, to.x) - radius ||
        target.x > Math.max(from.x, p1.x, p2.x, to.x) + radius ||
        target.y < Math.min(from.y, p1.y, p2.y, to.y) - radius ||
        target.y > Math.max(from.y, p1.y, p2.y, to.y) + radius) continue;
    const projected = { ...segment, from, to, p1, p2 };
    const at = (t: number) => distance(pointOnSegment(projected, t), target);
    let t = 0, best = at(0);
    for (let i = 1; i <= 24; i++) {
      const d = at(i / 24);
      if (d < best) { t = i / 24; best = d; }
    }
    let low = Math.max(0, t - 1 / 24), high = Math.min(1, t + 1 / 24);
    for (let i = 0; i < 18; i++) {
      const a = (2 * low + high) / 3, b = (low + 2 * high) / 3;
      if (at(a) <= at(b)) high = b;
      else low = a;
    }
    t = (low + high) / 2;
    best = at(t);
    if (t > 0.001 && t < 0.999 && best <= maxDistance && (!hit || best < hit.distance)) hit = { path, index: segment.index, t, distance: best };
  }
  return hit;
}
