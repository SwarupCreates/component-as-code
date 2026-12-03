import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { applySrtToPoint, screenDeltaToLocalDelta, type Srt2D } from './transforms';
import type { BezierAnchor, VectorSubpath } from './types';
import { isValidSubpath, moveBezierHandle, reverseSubpath, type PathPoint } from './vectorPath';

export type PenDraftActions = { finish: () => boolean; cancel: () => void };
export type PenContinuation = { layerId: string; subpath: VectorSubpath; fromStart: boolean };

export function mapSubpathToWorld(path: VectorSubpath, project: (point: PathPoint) => PathPoint): VectorSubpath {
  return {
    ...path,
    anchors: path.anchors.map(anchor => {
      const at = project(anchor);
      const mapHandle = (side: 'inHandle' | 'outHandle') => {
        const handle = anchor[side];
        if (!handle) return undefined;
        const end = project({ x: anchor.x + handle.dx, y: anchor.y + handle.dy });
        return { dx: end.x - at.x, dy: end.y - at.y };
      };
      return { ...anchor, ...at, inHandle: mapHandle('inHandle'), outHandle: mapHandle('outHandle') };
    }),
  };
}

type PenOptions = {
  enabled: boolean;
  parent: Srt2D;
  context: string;
  zoom: number;
  seed?: PenContinuation;
  fitX?: number;
  fitY?: number;
  nextId: (prefix: string) => string;
  commit: (path: VectorSubpath) => void;
};

export function usePenDraft({ enabled, parent, context, zoom, seed, fitX = 1, fitY = 1, nextId, commit }: PenOptions) {
  const [draft, setDraft] = useState<VectorSubpath | null>(null);
  const [hover, setHover] = useState<PathPoint | null>(null);
  const [dragging, setDragging] = useState(false);
  const latest = useRef<VectorSubpath | null>(null);
  const press = useRef<{ pointer: number; x: number; y: number; anchor: BezierAnchor; board: HTMLElement } | null>(null);

  function update(path: VectorSubpath | null) {
    latest.current = path;
    setDraft(path);
  }
  function release() {
    const current = press.current;
    press.current = null;
    if (current?.board.hasPointerCapture(current.pointer)) current.board.releasePointerCapture(current.pointer);
    setDragging(false);
  }
  function cancel() {
    release();
    update(null);
    setHover(null);
  }
  useEffect(() => {
    cancel();
    if (enabled && seed) update(seed.fromStart ? reverseSubpath(seed.subpath) : seed.subpath);
  }, [enabled, context, seed]);

  const project = (p: PathPoint) => applySrtToPoint(parent, { x: p.x * fitX, y: p.y * fitY });
  const local = (world: PathPoint) => {
    const d = screenDeltaToLocalDelta(world.x - parent.x, -(world.y - parent.y), parent.rotation, parent.scale, 1, parent);
    return { x: d.dx / fitX, y: d.dy / fitY };
  };
  const canClose = (world: PathPoint | null) => {
    const path = latest.current;
    if (!world || !path || !isValidSubpath({ ...path, closed: true })) return false;
    const first = project(path.anchors[0]);
    return Math.hypot(first.x - world.x, first.y - world.y) * zoom <= 10;
  };
  function finish(closed = false) {
    const current = latest.current;
    if (!current) return false;
    const path = { ...current, closed };
    const changed = !seed || closed || path.anchors.length > seed.subpath.anchors.length;
    cancel();
    if (!changed || !isValidSubpath(path)) return false;
    commit(seed?.fromStart ? reverseSubpath(path) : path);
    return true;
  }
  function down(e: PointerEvent<HTMLDivElement>, world: PathPoint) {
    if (e.button !== 0 || !e.isPrimary || Math.abs(parent.scale * fitX * fitY) < 1e-8) return;
    if (canClose(world)) {
      finish(true);
      return;
    }
    const coordinates = local(world);
    const path = latest.current ?? { id: nextId('subpath'), closed: false, anchors: [] };
    const last = path.anchors.at(-1);
    const projected = last && project(last);
    if (projected && Math.hypot(world.x - projected.x, world.y - projected.y) * zoom < 2) return;
    const anchor: BezierAnchor = { ...coordinates, id: nextId('anchor'), handleMode: 'corner' };
    update({ ...path, anchors: [...path.anchors, anchor] });
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, anchor, board: e.currentTarget };
    setDragging(true);
    setHover(null);
  }
  function move(e: PointerEvent<HTMLDivElement>, world: PathPoint) {
    const current = press.current;
    const path = latest.current;
    if (!current || !path) {
      if (path) setHover(world);
      return;
    }
    if (e.pointerId !== current.pointer) return;
    const screen = screenDeltaToLocalDelta(e.clientX - current.x, e.clientY - current.y, parent.rotation, parent.scale, zoom, parent);
    const delta = { dx: screen.dx / fitX, dy: screen.dy / fitY };
    const moved = Math.hypot(e.clientX - current.x, e.clientY - current.y) >= 3;
    const anchor = moved ? moveBezierHandle({ ...current.anchor, handleMode: 'mirrored' }, 'outHandle', delta, e.altKey) : current.anchor;
    update({ ...path, anchors: [...path.anchors.slice(0, -1), anchor] });
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== press.current?.pointer) return;
    if (e.type === 'pointercancel' && latest.current) {
      const anchors = latest.current.anchors.slice(0, -1);
      update(anchors.length ? { ...latest.current, anchors } : null);
    }
    release();
  }
  const closing = !dragging && canClose(hover);
  const worldDraft = enabled && draft ? mapSubpathToWorld(draft, project) : null;
  const tail = worldDraft && hover && !dragging
    ? [worldDraft.anchors.at(-1)!, closing ? worldDraft.anchors[0] : { ...hover, id: 'cursor', handleMode: 'corner' as const }]
    : null;
  return { worldDraft, tail, closing, down, move, end, finish, cancel, leave: () => setHover(null) };
}
