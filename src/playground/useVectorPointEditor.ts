import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { VectorGeometry, VectorPathLayer } from './types';
import { nearestSegment, moveBezierHandle, pointOnSegment, pathSegments, splitSegment, type PathPoint } from './vectorPath';
import { mapSubpathToWorld } from './usePenDraft';

export type PointEditSelection = { layerId: string; anchorIds: string[] };

type PointEditorOptions = {
  layer: VectorPathLayer | undefined;
  anchorIds: string[];
  project: (point: PathPoint) => PathPoint;
  local: (point: PathPoint) => PathPoint;
  zoom: number;
  context: string;
  nextId: (prefix: string) => string;
  select: (ids: string[]) => void;
  remove: (ids: string[]) => void;
  commit: (geometry: VectorGeometry, label: string) => void;
};

type Drag = {
  id: number;
  board: HTMLDivElement;
  start: PathPoint;
  anchorId: string;
  anchorIds: string[];
  side?: 'inHandle' | 'outHandle';
  geometry: VectorGeometry;
  pending?: VectorGeometry;
};

export function useVectorPointEditor({ layer, anchorIds, project, local, zoom, context, nextId, select, remove, commit }: PointEditorOptions) {
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<VectorGeometry | null>(null);
  const [hover, setHover] = useState<{ point: PathPoint; alt: boolean } | null>(null);

  function release() {
    const current = drag.current;
    drag.current = null;
    if (current?.board.hasPointerCapture(current.id)) current.board.releasePointerCapture(current.id);
    setDraft(null);
  }
  useEffect(() => {
    release();
    setHover(null);
  }, [layer?.id, context]);

  function hit(world: PathPoint, alt: boolean) {
    if (!layer) return {};
    const distance = (p: PathPoint) => Math.hypot(p.x - world.x, p.y - world.y) * zoom;
    const anchors = layer.geometry.subpaths.flatMap(path => path.anchors);
    const anchor = anchors.reduce<typeof anchors[number] | undefined>((best, candidate) =>
      distance(project(candidate)) <= Math.min(9, best ? distance(project(best)) : Infinity) ? candidate : best, undefined);
    if (alt && anchor) return { anchor };
    for (const a of anchors) {
      if (!anchorIds.includes(a.id)) continue;
      for (const side of ['outHandle', 'inHandle'] as const) {
        const handle = a[side];
        if (handle && Math.hypot(handle.dx, handle.dy) > 0.01 &&
            distance(project({ x: a.x + handle.dx, y: a.y + handle.dy })) <= 8 &&
            (!anchor || distance(project(anchor)) > 4)) return { anchor: a, side };
      }
    }
    if (anchor) return { anchor };
    return { segment: nearestSegment(layer.geometry.subpaths, world, project, 8 / zoom) };
  }

  function down(e: PointerEvent<HTMLDivElement>, world: PathPoint) {
    if (!layer || e.button !== 0 || !e.isPrimary) return;
    const target = hit(world, e.altKey);
    if (target.anchor) {
      const anchorId = target.anchor.id;
      if (e.altKey && !target.side) {
        remove([anchorId]);
        return;
      }
      const selected = anchorIds.includes(anchorId);
      const ids = target.side || (selected && !e.shiftKey) ? anchorIds
        : e.shiftKey ? selected ? anchorIds.filter(id => id !== anchorId) : [...anchorIds, anchorId]
        : [anchorId];
      select(ids);
      if (!ids.includes(anchorId)) return;
      drag.current = { id: e.pointerId, board: e.currentTarget, start: local(world), anchorId, anchorIds: ids, geometry: layer.geometry, side: target.side };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (target.segment) {
      const { path, index, t } = target.segment;
      const id = nextId('anchor');
      commit({
        ...layer.geometry,
        subpaths: layer.geometry.subpaths.map(candidate => candidate.id === path.id ? splitSegment(path, index, t, id) : candidate),
      }, 'Insert anchor');
      select([id]);
    } else select([]);
  }

  function move(e: PointerEvent<HTMLDivElement>, world: PathPoint) {
    if (!layer) return;
    const current = drag.current;
    if (!current) {
      setHover({ point: world, alt: e.altKey });
      return;
    }
    if (e.pointerId !== current.id) return;
    const p = local(world);
    const dx = p.x - current.start.x, dy = p.y - current.start.y;
    if (!current.pending && Math.hypot(dx, dy) < 0.001) return;
    const geometry = {
      ...current.geometry,
      subpaths: current.geometry.subpaths.map(path => ({
        ...path,
        anchors: path.anchors.map(anchor => {
          if (current.side && anchor.id === current.anchorId) {
            const handle = anchor[current.side] ?? { dx: 0, dy: 0 };
            return moveBezierHandle(anchor, current.side, { dx: handle.dx + dx, dy: handle.dy + dy }, e.altKey);
          }
          if (!current.side && current.anchorIds.includes(anchor.id)) return { ...anchor, x: anchor.x + dx, y: anchor.y + dy };
          return anchor;
        }),
      })),
    };
    current.pending = geometry;
    setDraft(geometry);
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (e.pointerId !== current?.id) return;
    if (e.type !== 'pointercancel' && current.pending) commit(current.pending, current.side ? 'Move Bézier handle' : 'Move anchors');
    release();
  }

  const target = hover && !drag.current ? hit(hover.point, hover.alt) : {};
  const insertion = target.segment && project(pointOnSegment(pathSegments(target.segment.path)[target.segment.index], target.segment.t));
  const cursor = insertion ? 'pen-add' : hover?.alt && target.anchor && !target.side ? 'pen-remove' : undefined;
  const geometry = (draft ?? layer?.geometry);
  return {
    geometry, insertion, cursor, down, move, end,
    paths: geometry?.subpaths.map(path => mapSubpathToWorld(path, project)) ?? [],
    leave: () => setHover(null),
  };
}
