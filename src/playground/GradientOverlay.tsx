import { useRef, type PointerEvent } from 'react';
import { editGradientStop, gradientStopId } from './nativePaint';
import { applySrtToPoint, screenDeltaToLocalDelta, type Srt2D } from './transforms';
import { clamp, type NativeGradient } from './types';

type Point = { x: number; y: number };
type Handle = { id: string; label: string; point: Point; color?: string };

export function GradientOverlay({ gradient, draft, world, zoom, width, height, unitsWidth, unitsHeight, onDraft, onCommit }: {
  gradient: NativeGradient;
  draft?: NativeGradient;
  world: Srt2D;
  zoom: number;
  width: number;
  height: number;
  unitsWidth: number;
  unitsHeight: number;
  onDraft: (gradient?: NativeGradient) => void;
  onCommit: (gradient: NativeGradient) => void;
}) {
  const drag = useRef<{ id: string; pointerId: number; clientX: number; clientY: number; point: Point } | null>(null);
  const current = draft ?? gradient;
  const isLinear = current.kind === 'linear';
  const radiusUnits = Math.max(unitsWidth, unitsHeight);
  const start = isLinear ? { x: current.x1, y: current.y1 } : { x: current.cx, y: current.cy };
  const end = isLinear ? { x: current.x2, y: current.y2 } : { x: current.cx + current.r * radiusUnits / unitsWidth, y: current.cy };
  const at = (offset: number) => ({ x: start.x + (end.x - start.x) * offset, y: start.y + (end.y - start.y) * offset });
  const handles: Handle[] = current.stops.flatMap((stop, index) =>
    isLinear && (stop.offset === 0 || stop.offset === 1)
      ? []
      : [{ id: 'stop-' + gradientStopId(stop, index), label: 'Gradient stop ' + (index + 1), point: at(stop.offset), color: stop.color }]);
  handles.push({ id: 'start', point: start, label: isLinear ? 'Gradient start' : 'Gradient center' },
    { id: 'end', point: end, label: isLinear ? 'Gradient end' : 'Gradient radius' });
  const project = (p: Point) => applySrtToPoint(world, { x: (p.x - 0.5) * width, y: (0.5 - p.y) * height });

  function resolveDrag(event: PointerEvent<SVGCircleElement>) {
    const active = drag.current;
    if (active?.pointerId !== event.pointerId) return;
    const { dx, dy } = screenDeltaToLocalDelta(event.clientX - active.clientX, event.clientY - active.clientY, world.rotation, world.scale, zoom, world);
    const next = { x: active.point.x + dx / width, y: active.point.y - dy / height };
    const x = clamp(next.x, 0, 1);
    const y = clamp(next.y, 0, 1);
    if (active.id === 'start') return isLinear ? { ...gradient, x1: x, y1: y } : { ...gradient, cx: x, cy: y };
    if (active.id === 'end') return isLinear ? { ...gradient, x2: x, y2: y } : {
      ...gradient, r: clamp(Math.hypot((next.x - gradient.cx) * unitsWidth, (next.y - gradient.cy) * unitsHeight) / radiusUnits, 0, 1),
    };
    const axisX = (end.x - start.x) * unitsWidth;
    const axisY = (end.y - start.y) * unitsHeight;
    const length = axisX * axisX + axisY * axisY;
    if (length <= 1e-8) return;
    const offset = ((next.x - start.x) * unitsWidth * axisX + (next.y - start.y) * unitsHeight * axisY) / length;
    return editGradientStop(gradient, active.id.slice(5), { offset: clamp(offset, 0, 1) });
  }

  const a = project(start);
  const b = project(end);
  return <svg width="1" height="1" className="vector-editor-overlay gradient-editor-overlay" data-gradient-overlay>
    <line className="gradient-editor-axis" x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} vectorEffect="non-scaling-stroke" />
    {handles.map(handle => {
      const p = project(handle.point);
      return <circle key={handle.id} className="gradient-editor-handle" data-gradient-handle={handle.id}
        aria-label={handle.label} cx={p.x} cy={-p.y} r={(handle.color ? 4 : 6) / zoom} fill={handle.color}
        vectorEffect="non-scaling-stroke"
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: handle.id, pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, point: handle.point };
        }}
        onPointerMove={event => {
          if (drag.current?.pointerId !== event.pointerId) return;
          event.stopPropagation();
          onDraft(resolveDrag(event));
        }}
        onPointerUp={event => {
          if (drag.current?.pointerId !== event.pointerId) return;
          event.stopPropagation();
          const moved = event.clientX !== drag.current.clientX || event.clientY !== drag.current.clientY;
          const value = moved ? resolveDrag(event) : undefined;
          drag.current = null;
          onDraft();
          if (value) onCommit(value);
        }}
        onLostPointerCapture={() => { drag.current = null; onDraft(); }}
        onClick={event => event.stopPropagation()} />;
    })}
  </svg>;
}
