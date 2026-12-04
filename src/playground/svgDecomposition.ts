import { isValidSubpath, vectorExtrema, type PathPoint } from './vectorPath';
import type { BezierAnchor, SvgGraphic, SvgNode, VectorGeometry, VectorSubpath } from './types';

type NativeGeometry = {
  geometry: VectorGeometry;
  center: PathPoint;
};

export type SvgDecompositionNode =
  | { kind: 'group'; source: SvgNode; children: SvgDecompositionNode[] }
  | ({ kind: 'native-geometry'; source: SvgNode } & NativeGeometry)
  | { kind: 'preserve'; source: SvgNode; reason: 'unsupported-element' | 'unsupported-geometry' };

const numberPattern = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?';
const singleNumber = new RegExp('^' + numberPattern + '$');
const svgNumbers = new RegExp(numberPattern, 'g');
const lengths = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2 } as const;
const scaledPoint = (from: PathPoint, to: PathPoint, amount: number) => ({
  x: from.x + (to.x - from.x) * amount,
  y: from.y + (to.y - from.y) * amount,
});
const reflectedPoint = (origin: PathPoint, control: PathPoint) => scaledPoint(origin, control, -1);
const handle = (origin: PathPoint, control: PathPoint) => ({ dx: control.x - origin.x, dy: control.y - origin.y });

function readPath(data: string): VectorSubpath[] | null {
  const tokenPattern = new RegExp(numberPattern + '|[a-zA-Z]|[^\\s,]', 'g');
  const tokens = data.match(tokenPattern) ?? [];
  const paths: VectorSubpath[] = [];
  let path: VectorSubpath | undefined;
  let current: PathPoint = { x: 0, y: 0 };
  let command = '';
  let cubic: PathPoint | undefined;
  let quadratic: PathPoint | undefined;
  let nextId = 0;

  function append(to: PathPoint, first?: PathPoint, second?: PathPoint) {
    const previous = path?.anchors.at(-1);
    if (previous && first) previous.outHandle = handle(current, first);
    const anchor: BezierAnchor = { ...to, id: 'point-' + nextId++, handleMode: 'independent' };
    if (second) anchor.inHandle = handle(to, second);
    path!.anchors.push(anchor);
    current = to;
  }

  for (let i = 0; i < tokens.length;) {
    if (/^[a-z]$/i.test(tokens[i])) command = tokens[i++];
    const op = command.toUpperCase();
    if (op === 'Z' && path && !path.closed) {
      const start = path.anchors[0];
      const end = path.anchors.at(-1)!;
      if (end !== start && end.x === start.x && end.y === start.y) {
        start.inHandle = end.inHandle;
        path.anchors.pop();
      }
      path.closed = true;
      current = start;
      command = '';
      cubic = quadratic = undefined;
      continue;
    }
    if (!Object.hasOwn(lengths, op) || (!path && op !== 'M')) return null;
    const count = lengths[op as keyof typeof lengths];
    const values = tokens.slice(i, i + count).map(Number);
    if (values.length !== count || values.some(value => !Number.isFinite(value))) return null;
    i += count;
    const relative = command !== op;
    const point = (at: number) => ({
      x: (relative ? current.x : 0) + values[at],
      y: (relative ? current.y : 0) - values[at + 1],
    });
    if (op === 'M') {
      path = { id: 'contour-' + paths.length, closed: false, anchors: [] };
      paths.push(path);
      append(point(0));
      command = relative ? 'l' : 'L';
    } else {
      // SVG allows a drawing command after closepath. Start its new contour at the current point.
      if (path!.closed) {
        path = { id: 'contour-' + paths.length, closed: false, anchors: [] };
        paths.push(path);
        append(current);
      }
      if (op === 'C' || op === 'S') {
        const first = op === 'C' ? point(0) : cubic ? reflectedPoint(current, cubic) : current;
        cubic = point(count - 4);
        append(point(count - 2), first, cubic);
      } else if (op === 'Q' || op === 'T') {
        quadratic = op === 'Q' ? point(0) : quadratic ? reflectedPoint(current, quadratic) : current;
        const to = point(count - 2);
        append(to, scaledPoint(current, quadratic, 2 / 3), scaledPoint(to, quadratic, 2 / 3));
      } else if (op === 'H') {
        append({ x: (relative ? current.x : 0) + values[0], y: current.y });
      } else if (op === 'V') {
        append({ x: current.x, y: (relative ? current.y : 0) - values[0] });
      } else {
        append(point(0));
      }
    }
    if (op !== 'C' && op !== 'S') cubic = undefined;
    if (op !== 'Q' && op !== 'T') quadratic = undefined;
  }
  return paths.length && paths.every(isValidSubpath) ? paths : null;
}

function primitivePath({ tag, attrs }: SvgNode): string | undefined {
  const read = (key: string, fallback = 0) => {
    const raw = attrs[key]?.trim();
    return raw === undefined ? fallback : singleNumber.test(raw) ? Number(raw) : NaN;
  };
  if (tag === 'path') return attrs.d;
  if (tag === 'line') return `M ${read('x1')} ${read('y1')} L ${read('x2')} ${read('y2')}`;
  if (tag === 'polyline' || tag === 'polygon') {
    return attrs.points && !/[^\s,]/.test(attrs.points.replace(svgNumbers, ''))
      ? 'M ' + attrs.points + (tag === 'polygon' ? ' Z' : '')
      : undefined;
  }
  if (tag === 'rect') {
    const x = read('x'), y = read('y'), w = read('width'), h = read('height');
    const rx = Math.min(w / 2, read('rx', read('ry'))), ry = Math.min(h / 2, read('ry', read('rx')));
    if (!(w > 0 && h > 0 && rx >= 0 && ry >= 0)) return;
    if (rx === 0 || ry === 0) return `M ${x} ${y} h ${w} v ${h} h ${-w} Z`;
    const k = 0.5522847498307936;
    const right = x + w, bottom = y + h, dx = k * rx, dy = k * ry;
    return `M ${x + rx} ${y} H ${right - rx}
      C ${right - rx + dx} ${y} ${right} ${y + ry - dy} ${right} ${y + ry}
      V ${bottom - ry} C ${right} ${bottom - ry + dy} ${right - rx + dx} ${bottom} ${right - rx} ${bottom}
      H ${x + rx} C ${x + rx - dx} ${bottom} ${x} ${bottom - ry + dy} ${x} ${bottom - ry}
      V ${y + ry} C ${x} ${y + ry - dy} ${x + rx - dx} ${y} ${x + rx} ${y} Z`;
  }
  if (tag === 'circle' || tag === 'ellipse') {
    const x = read('cx'), y = read('cy');
    const rx = read(tag === 'circle' ? 'r' : 'rx'), ry = read(tag === 'circle' ? 'r' : 'ry');
    if (!(rx > 0 && ry > 0)) return;
    const dx = rx * 0.5522847498307936, dy = ry * 0.5522847498307936;
    return `M ${x + rx} ${y}
      C ${x + rx} ${y + dy} ${x + dx} ${y + ry} ${x} ${y + ry}
      C ${x - dx} ${y + ry} ${x - rx} ${y + dy} ${x - rx} ${y}
      C ${x - rx} ${y - dy} ${x - dx} ${y - ry} ${x} ${y - ry}
      C ${x + dx} ${y - ry} ${x + rx} ${y - dy} ${x + rx} ${y} Z`;
  }
}

const geometryTags = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);

function analyzeNode(source: SvgNode): SvgDecompositionNode {
  if (source.tag === 'g') return { kind: 'group', source, children: source.children.map(analyzeNode) };
  if (!geometryTags.has(source.tag)) return { kind: 'preserve', source, reason: 'unsupported-element' };
  const data = primitivePath(source);
  const subpaths = data && readPath(data);
  if (!subpaths) return { kind: 'preserve', source, reason: 'unsupported-geometry' };
  const geometry: VectorGeometry = {
    width: 1, height: 1, subpaths,
    fillRule: source.attrs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero',
  };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { x, y } of vectorExtrema(geometry, point => point)) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const center = { x: minX / 2 + maxX / 2, y: minY / 2 + maxY / 2 };
  geometry.width = Math.max(1, maxX - minX);
  geometry.height = Math.max(1, maxY - minY);
  if (![center.x, center.y, geometry.width, geometry.height].every(Number.isFinite)) {
    return { kind: 'preserve', source, reason: 'unsupported-geometry' };
  }
  for (const path of subpaths) {
    for (const anchor of path.anchors) {
      anchor.x -= center.x;
      anchor.y -= center.y;
    }
  }
  return { kind: 'native-geometry', source, geometry, center };
}

/** Plan geometry from the sanitized import tree. Source attributes and references stay available for 6B. */
export function analyzeSvgDecomposition(graphic: SvgGraphic): SvgDecompositionNode[] {
  return graphic.sourceKind === 'svg' ? (graphic.nodes ?? []).map(analyzeNode) : [];
}
