import { compileSubpath } from './vectorPath';
import type { BezierAnchor, VectorSubpath } from './types';

export function VectorOverlay({ paths, zoom, tail, closing, selectedIds = [], draft = false, insertion }: {
  paths: VectorSubpath[];
  zoom: number;
  tail?: BezierAnchor[] | null;
  closing?: boolean;
  selectedIds?: string[];
  draft?: boolean;
  insertion?: { x: number; y: number };
}) {
  return (
    <svg width="1" height="1" className="vector-editor-overlay" data-vector-overlay={draft ? 'draft' : 'points'} aria-hidden="true">
      <path className="vector-editor-outline" d={paths.map(path => compileSubpath(path)).join(' ')} vectorEffect="non-scaling-stroke" />
      {tail && <path className="vector-editor-tail" d={compileSubpath({ id: 'tail', closed: false, anchors: tail })} vectorEffect="non-scaling-stroke" />}
      {paths.flatMap(path => path.anchors.map((anchor, i) => {
        const selected = selectedIds.includes(anchor.id);
        const showHandles = selected || (draft && i === path.anchors.length - 1);
        const endpoint = !draft && !path.closed && (i === 0 || i === path.anchors.length - 1);
        return <g key={anchor.id}>
          {showHandles && [anchor.inHandle, anchor.outHandle].map((handle, index) => handle && (
            <g key={index}>
              <line className="vector-editor-handle-line" x1={anchor.x} y1={-anchor.y} x2={anchor.x + handle.dx} y2={-anchor.y - handle.dy} vectorEffect="non-scaling-stroke" />
              <circle className="vector-editor-handle" data-vector-handle={index ? 'out' : 'in'} cx={anchor.x + handle.dx} cy={-anchor.y - handle.dy} r={3.5 / zoom} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          <circle className={'vector-editor-anchor' + (selected ? ' is-selected' : '') + (closing && i === 0 ? ' is-closing' : '')}
            data-vector-anchor={anchor.id} data-open-endpoint={endpoint || undefined} cx={anchor.x} cy={-anchor.y}
            r={(closing && i === 0 ? 6 : endpoint ? 5 : 4) / zoom} vectorEffect="non-scaling-stroke" />
        </g>;
      }))}
      {insertion && <circle className="vector-editor-anchor is-closing" cx={insertion.x} cy={-insertion.y} r={4 / zoom} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}
