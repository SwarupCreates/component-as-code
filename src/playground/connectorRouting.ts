type Point = { x: number; y: number };
type Edge = { from: number; to: number };

// Project the direction onto the 192 x 168 card. Ease toward the dominant
// axis so a small vertical drag leaves a horizontal link's handles nearly level.
function anchor(p: Point, dx: number, dy: number, gap: number) {
  const scale = Math.max(Math.abs(dx)/96, Math.abs(dy)/84);
  return { x: p.x + dx/scale + gap*dx, y: p.y + dy/scale + gap*dy };
}

function curve(a: Point, b: Point, span: number, lane: number, count: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  if (a === b) {
    const top = a.y - 128 - lane * 38;
    return { x, y: top, d: `M${x-55} ${y-84} Q${x-88} ${top} ${x} ${top} Q${x+88} ${top} ${x+55} ${y-87}` };
  }

  // Canonical pair order keeps the same physical lane for reverse links.
  const sign = Math.sign(span);
  const length = Math.hypot(dx,dy);
  const ux = length ? dx/length : sign, uy = length ? dy/length : 0;
  // Leave the right-edge add handle clear on centered and reciprocal links.
  const offset = count === 3 ? [-54,-20,20][lane] : (lane - (count-1)/2)*42 || -22;
  if (Math.abs(span) > 1) {
    // The original two quadratic halves rotate together as the row tilts.
    const nx = sign*uy, ny = -sign*ux;
    const rise = 132 + lane*40 + Math.min(60,(Math.abs(span)-2)*36);
    const tilt = 0.28*nx;
    const start = anchor(a,nx+ny*tilt,ny-nx*tilt,0);
    const end = anchor(b,nx+ny*tilt,ny-nx*tilt,5);
    const cx = x+nx*rise, cy = y+ny*rise;
    return { x:cx, y:cy, d:`M${start.x} ${start.y} Q${a.x+nx*rise} ${a.y+ny*rise} ${cx} ${cy} Q${b.x+nx*rise} ${b.y+ny*rise} ${end.x} ${end.y}` };
  }

  const angle = Math.atan2(uy**3,ux**3);
  const vx = Math.cos(angle), vy = Math.sin(angle);
  const shift = Math.max(-56,Math.min(56,offset))*sign;
  const start = anchor(a,vx-vy*shift/96,vy+vx*shift/96,0);
  const end = anchor(b,-vx-vy*shift/96,-vy+vx*shift/96,6);
  const reach = Math.max(24,Math.hypot(end.x-start.x,end.y-start.y)/2);
  const c1 = { x:start.x+vx*reach, y:start.y+vy*reach };
  const c2 = { x:end.x-vx*reach, y:end.y-vy*reach };
  // Symmetric control handles cancel at t = 1/2.
  return { x:(start.x+end.x)/2, y:(start.y+end.y)/2,
    d:`M${start.x} ${start.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}` };
}

export function connectorCurves<T extends Edge>(points: Point[], edges: T[]) {
  const counts = new Map<string,number>();
  const lanes = edges.map(({from,to}) => {
    const key = Math.min(from,to)+':'+Math.max(from,to);
    const lane = counts.get(key) ?? 0;
    counts.set(key,lane+1);
    return {key,lane};
  });
  return edges.map((edge,i) => {
    const {from,to} = edge, {key,lane} = lanes[i];
    return {...edge,...curve(points[from],points[to],to-from,lane,counts.get(key)!)};
  });
}
