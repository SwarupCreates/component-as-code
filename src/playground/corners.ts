import type { BezierAnchor, LayerProps, VectorGeometry, VectorSubpath } from './types';
import { pathSegments, type PathSegment } from './vectorPath';

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const offset = (p: Point, q: Point, length: number) => {
  const factor = length / (distance(p, q) || 1);
  return { dx: (q.x - p.x) * factor, dy: (q.y - p.y) * factor };
};
const towards = (p: Point, q: Point, length: number) => {
  const v = offset(p,q,length);
  return { x:p.x + v.dx, y:p.y + v.dy };
};

export function cornerNodes(path: VectorSubpath) {
  if (!path.closed || path.anchors.length < 3) return [];
  const edges = pathSegments(path);
  return edges.flatMap(({from:p,to:b,cubic},i) => {
    const previous = edges[(i+edges.length-1)%edges.length];
    if (p.handleMode !== 'corner' || cubic || previous.cubic) return [];
    const a = previous.from;
    const u = offset(p,a,1), v = offset(p,b,1);
    const theta = Math.acos(Math.min(1,Math.max(-1,u.dx*v.dx+u.dy*v.dy))) / 2;
    if (theta < 1e-5 || Math.PI/2-theta < 1e-5 || Math.min(distance(a,p),distance(b,p)) < 1e-5) return [];
    return [{p,a,b,theta,u,v}];
  });
}

// A fillet stays inside its tangent triangle. Limit cuts to half each
// incident edge and keep them clear of other contours and narrow necks.
function clearance(p: Point, edges: PathSegment[], limit: number) {
  for (const edge of edges) {
    if (edge.from === p || edge.to === p) continue;
    const {from:a,to:b,p1,p2} = edge;
    if (edge.cubic) {
      // Conservative lower bound for an unrelated cubic's distance.
      const xs=[a.x,b.x,p1.x,p2.x], ys=[a.y,b.y,p1.y,p2.y];
      limit=Math.min(limit, .49*Math.hypot(Math.max(0,Math.min(...xs)-p.x,p.x-Math.max(...xs)),
        Math.max(0,Math.min(...ys)-p.y,p.y-Math.max(...ys))));
    } else {
      const dx=b.x-a.x, dy=b.y-a.y;
      const t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
      limit=Math.min(limit, .5*distance(p,{x:a.x+t*dx,y:a.y+t*dy}));
    }
  }
  return limit;
}

export function roundedGeometry(geometry: VectorGeometry, props: LayerProps): VectorGeometry {
  const s = Math.min(1, Math.max(0, props.cornerSmoothing ?? 0));
  const edges=props.pathGeometry ? geometry.subpaths.flatMap(pathSegments) : null;
  return {...geometry,subpaths:geometry.subpaths.map(path=>{
    const nodes=new Map(cornerNodes(path).map(n=>[n.p,n]));
    if (!nodes.size) return path;
    const anchors=path.anchors.flatMap((p):BezierAnchor[]=>{
      const node=nodes.get(p);
      if (!node) return [p];
      const {a,b,theta,u,v}=node;
      const radius=Math.max(0,props.cornerRadii?.[p.id] ?? props.cornerRadius);
      const tangent=1/Math.tan(theta);
      const maxCut=Math.min(distance(p,a),distance(p,b))/2;
      const limit=edges && radius > 0 ? clearance(p,edges,maxCut) : maxCut;
      const cut=Math.min(radius*tangent*(1+s*.6),limit);
      const base=cut/(1+s*.6);
      const midDistance=base*Math.cos(theta)/(1+Math.sin(theta));
      const mid=towards(p,{x:p.x+u.dx+v.dx,y:p.y+u.dy+v.dy},midDistance);
      const left=towards(p,a,cut), right=towards(p,b,cut);
      // Two equal circular cubic arcs at zero. At full smoothing the
      // second control also lies on the edge, giving zero entry curvature.
      const arc=4/3*Math.tan((Math.PI-2*theta)/8)*base/tangent;
      const middle=arc*(1-s)+s*midDistance*Math.tan(theta);
      const entry=arc*(1-s)+s*(cut-midDistance/Math.cos(theta))*.55;
      const dx=(v.dx-u.dx)/(2*Math.sin(theta))*middle;
      const dy=(v.dy-u.dy)/(2*Math.sin(theta))*middle;
      const knot={handleMode:'smooth' as const};
      return [
        {...knot,...left,id:p.id+'-in',outHandle:offset(p,a,-entry)},
        {...knot,...mid,id:p.id,inHandle:{dx:-dx,dy:-dy},outHandle:{dx,dy}},
        {...knot,...right,id:p.id+'-out',inHandle:offset(p,b,-entry)},
      ];
    });
    return {...path,anchors};
  })};
}
