type Point = { x: number; y: number };
const turn = Math.PI * 2;
const wrap = (radians: number) => (radians % turn + turn) % turn;

// The shape registry emits absolute commands and axis-aligned elliptical arcs.
export function shapeExtrema(d: string, project: (point: Point) => Point) {
  const extrema: Point[] = [];
  let current = { x: 0, y: 0 };
  let start = current;
  for (const [, command, values] of d.matchAll(/([MLHVQAZ])([^A-Z]*)/g)) {
    const [a, b, c, fourth, sweep, endX, endY] = values.trim().split(/\s+/).map(Number);
    let next = { x: a, y: b };
    if (command === 'M') start = next;
    if (command === 'H') next = { x: a, y: current.y };
    if (command === 'V') next = { x: current.x, y: a };
    if (command === 'Z') next = start;
    if (command === 'Q') {
      next = { x: c, y: fourth };
      const p0 = project(current);
      const p1 = project({ x: a, y: b });
      const p2 = project(next);
      for (const axis of ['x', 'y'] as const) {
        const t = (p0[axis] - p1[axis]) / (p0[axis] - 2 * p1[axis] + p2[axis]);
        if (t > 0 && t < 1) {
          const u = 1 - t;
          extrema.push({
            x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
            y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
          });
        }
      }
    }
    if (command === 'A') {
      next = { x: endX, y: endY };
      const hx = (current.x - endX) / 2;
      const hy = (current.y - endY) / 2;
      if (a > 0 && b > 0 && (hx || hy)) {
        const factor = Math.max(1, Math.hypot(hx / a, hy / b));
        const rx = a * factor;
        const ry = b * factor;
        const ux = hx / rx;
        const uy = hy / ry;
        const sq = ux * ux + uy * uy;
        const f = (fourth === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (1 - sq) / sq));
        const cx = (current.x + endX) / 2 + f * rx * uy;
        const cy = (current.y + endY) / 2 - f * ry * ux;
        const first = Math.atan2((current.y - cy) / ry, (current.x - cx) / rx);
        const last = Math.atan2((endY - cy) / ry, (endX - cx) / rx);
        const direction = sweep ? 1 : -1;
        const range = wrap((last - first) * direction);
        const origin = project({ x: cx, y: cy });
        const xAxis = project({ x: cx + rx, y: cy });
        const yAxis = project({ x: cx, y: cy + ry });
        for (const axis of ['x', 'y'] as const) {
          const angle = Math.atan2(yAxis[axis] - origin[axis], xAxis[axis] - origin[axis]);
          for (const t of [angle, angle + Math.PI]) {
            if (wrap((t - first) * direction) < range) extrema.push(project({
              x: cx + rx * Math.cos(t),
              y: cy + ry * Math.sin(t),
            }));
          }
        }
      }
    }
    current = next;
    extrema.push(project(next));
  }
  return extrema;
}
