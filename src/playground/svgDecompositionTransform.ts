import type { SvgGraphic } from './types';
import type { Srt2D } from './transforms';

const number = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
export function svgNumber(value: string | undefined, fallback = 0) {
  if (value === undefined) return fallback;
  const trimmed = value.trim();
  return number.test(trimmed) && Number.isFinite(Number(trimmed)) ? Number(trimmed) : NaN;
}

export type SvgMatrix = [number, number, number, number, number, number];
export const identitySvgMatrix: SvgMatrix = [1, 0, 0, 1, 0, 0];

export function multiplySvgMatrices([a, b, c, d, e, f]: SvgMatrix, [g, h, i, j, k, l]: SvgMatrix): SvgMatrix {
  return [a*g+c*h, b*g+d*h, a*i+c*j, b*i+d*j, a*k+c*l+e, b*k+d*l+f];
}

function transformMatrix(name: string, values: number[]): SvgMatrix | undefined {
  const [x, y, z] = values;
  const count = values.length;
  if (name === 'matrix' && count === 6) return values as SvgMatrix;
  if (name === 'translate' && (count === 1 || count === 2)) return [1, 0, 0, 1, x, y ?? 0];
  if (name === 'scale' && (count === 1 || count === 2)) return [x, 0, 0, y ?? x, 0, 0];
  const angle = x * Math.PI / 180;
  if (name === 'rotate' && (count === 1 || count === 3)) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const cx = y ?? 0, cy = z ?? 0;
    return [c, s, -s, c, cx - c*cx + s*cy, cy - s*cx - c*cy];
  }
  if (name === 'skewX' && count === 1) return [1, 0, Math.tan(angle), 1, 0, 0];
  if (name === 'skewY' && count === 1) return [1, Math.tan(angle), 0, 1, 0, 0];
}

export function svgTransformMatrix(value?: string): SvgMatrix | null {
  let matrix = identitySvgMatrix;
  const input = value?.trim() ?? '';
  if (input && input !== 'none') {
    let end = 0;
    for (const part of input.matchAll(/([A-Za-z]+)\s*\(([^()]*)\)/g)) {
      if (/[^\s,]/.test(input.slice(end, part.index))) return null;
      end = part.index + part[0].length;
      const values = part[2].trim().split(/[\s,]+/).map(value => svgNumber(value));
      if (!values.every(Number.isFinite)) return null;
      const next = transformMatrix(part[1], values);
      if (!next) return null;
      matrix = multiplySvgMatrices(matrix, next);
    }
    if (/[^\s,]/.test(input.slice(end))) return null;
  }
  return matrix.every(Number.isFinite) ? matrix : null;
}

export function svgTransform(value?: string): Srt2D | null {
  const matrix = svgTransformMatrix(value);
  if (!matrix) return null;
  const [a, b, c, d, x, y] = matrix;
  const scale = Math.hypot(a, b);
  const reflected = a*d - b*c < 0;
  const sign = reflected ? -1 : 1;
  const tolerance = scale * 1e-9;
  if (!matrix.every(Number.isFinite) || scale <= 1e-8 ||
      Math.abs(c + sign*b) > tolerance || Math.abs(d - sign*a) > tolerance) return null;
  return { x, y: -y, rotation: Math.atan2(b, a) * 180 / Math.PI, scale, ...(reflected ? { flipY: true } : {}) };
}

export function svgViewport(graphic: SvgGraphic, width: number, height: number) {
  const box = graphic.viewBox.trim().split(/[\s,]+/).map(value => svgNumber(value));
  const [x, y, w, h] = box;
  if (box.length !== 4 || ![...box, width, height].every(Number.isFinite) || Math.min(w, h, width, height) <= 0) return null;
  const aspect = (graphic.preserveAspectRatio ?? 'xMidYMid meet').trim().replace(/^defer\s+/, '');
  const alignment = /^(none|x(Min|Mid|Max)Y(Min|Mid|Max))(?:\s+(meet|slice))?$/.exec(aspect);
  if (!alignment) return null;
  const sx = width / w, sy = height / h;
  if (alignment[1] === 'none' && Math.abs(sx - sy) > 1e-9) return null;
  const slice = alignment[4] === 'slice';
  const scale = slice ? Math.max(sx, sy) : Math.min(sx, sy);
  const factor = (name: string) => name === 'Max' ? 1 : name === 'Mid' ? 0.5 : 0;
  const left = x - (width / scale - w) * factor(alignment[2]);
  const top = y - (height / scale - h) * factor(alignment[3]);
  const viewportWidth = width / scale, viewportHeight = height / scale;
  const center = { x: left + viewportWidth / 2, y: -(top + viewportHeight / 2) };
  return {
    transform: { x: -center.x * scale, y: -center.y * scale, rotation: 0, scale },
    center, width: viewportWidth, height: viewportHeight,
    viewBox: [left, top, viewportWidth, viewportHeight].join(' '),
    fit: alignment[1] === 'none' || Math.abs(sx - sy) <= 1e-9 ? 'both' : sx === scale ? 'width' : 'height',
  };
}
