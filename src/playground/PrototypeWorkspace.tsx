import { memo, useLayoutEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/iconRegistry';
import { ComponentComposition } from './CanvasStage';
import { getWorldBoundingBox } from './transforms';
import { DEFAULT_BOARD_BACKGROUND } from './defaults';
import { triggerInfo } from './interactionMetadata';
import type { ComponentProject, StateNameValidation } from './types';
import './prototypeWorkspace.css';

type Point = { x: number; y: number };
export type GraphView = Point & { zoom: number };
type Drag = { kind: 'move' | 'connect' | 'pan'; index: number; from: Point; to: Point; pointer: number; target?: number };
type Props = {
  project: ComponentProject;
  index: number;
  edge: string | null;
  camera: MutableRefObject<GraphView | null>;
  onSelect: (index: number, edge?: string) => void;
  onMove: (id: string, position: Point) => void;
  onConnect: (from: number, to: number) => void;
  onStart: (id: string) => void;
  onDuplicate: () => void;
  onDelete: (id: string) => void;
  onEdit: (index: number) => void;
  onRename: (id: string, name: string) => StateNameValidation;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

const Artwork = memo(function Artwork({ project, index }: Pick<Props, 'project' | 'index'>) {
  const box = getWorldBoundingBox(project.layers, project.states, index);
  const scale = box ? Math.min(164 / Math.max(box.width, 1), 112 / Math.max(box.height, 1), 2) : 1;
  return <div className="graph-art" style={{ background: project.boardBackground ?? DEFAULT_BOARD_BACKGROUND }}>
    <div className="canvas-viewport" style={{ transform: box
      ? 'scale(' + scale + ') translate(' + -box.centerX + 'px,' + box.centerY + 'px)' : undefined }}>
      <ComponentComposition layers={project.layers} states={project.states} stateIndex={index} />
    </div>
  </div>;
});

// Node centers are graph coordinates. Reserve overhead lanes for links spanning intermediate nodes.
function route(a: Point, b: Point, lane: number, count: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const offset = (lane - (count - 1) / 2) * 38;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  if (a === b) {
    const top = a.y - 128 - lane * 38;
    return { x, y: top, d: `M${x-55} ${y-84} Q${x-88} ${top} ${x} ${top} Q${x+88} ${top} ${x+55} ${y-87}` };
  }
  if (Math.abs(dx) > 480 && Math.abs(dy) < 180 || Math.abs(dx) < 290 && Math.abs(dy) < 200) {
    const top = Math.min(a.y, b.y) - 132 - lane * 40;
    return { x, y: top, d: `M${a.x} ${a.y-84} Q${a.x} ${top} ${x} ${top} Q${b.x} ${top} ${b.x} ${b.y-89}` };
  }
  const shift = Math.max(-48, Math.min(48, offset));
  if (Math.abs(dx) < 290) {
    const start = a.y + Math.sign(dy)*85, end = b.y - Math.sign(dy)*89;
    return { x: x + offset, y, d: `M${a.x+shift} ${start} C${a.x+shift} ${y} ${b.x+shift} ${y} ${b.x+shift} ${end}` };
  }
  const start = a.x + Math.sign(dx)*96, end = b.x - Math.sign(dx)*102;
  return { x, y: y + offset, d: `M${start} ${a.y+shift} C${x} ${a.y+shift} ${x} ${b.y+shift} ${end} ${b.y+shift}` };
}

export function PrototypeWorkspace(props: Props) {
  const { project, index, camera, onSelect } = props;
  const { states } = project;
  const graph = project.interactionGraph!;
  const confirm = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState(camera.current);
  const [drag, setDrag] = useState<Drag>();
  const [rename, setRename] = useState<string>();
  const [error, setError] = useState('');
  const points = states.map((s,i) => graph.positions[s.id] ?? { x: i * 320, y: 0 });
  const indices = new Map(states.map((s,i) => [s.id, i]));
  const edges = graph.connections.flatMap(c => c.destinationStateId ? [{
    c, from: indices.get(c.sourceVariantId)!, to: indices.get(c.destinationStateId)!,
  }] : []);
  const bounds = (selected: boolean) => {
    const list = selected ? [points[index]] : points;
    const xs = list.map(p => p.x), ys = list.map(p => p.y);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys) - (!selected && edges.some(e => Math.abs(points[e.from].x - points[e.to].x) > 480 || e.to === e.from) ? 84 : 0);
    const bottom = Math.max(...ys);
    return { x: (left+right)/2, y: (top+bottom)/2, zoom: Math.max(.08, Math.min(
      list.length === 1 ? 1.55 : 1.15, (size.width-32)/(right-left+248), (size.height-80)/(bottom-top+238))) };
  };
  const base = view ?? bounds(false);
  const dx = drag ? (drag.to.x-drag.from.x)/base.zoom : 0;
  const dy = drag ? (drag.to.y-drag.from.y)/base.zoom : 0;
  const current = drag?.kind === 'pan' ? { ...base, x: base.x-dx, y: base.y-dy } : base;
  const { zoom } = current;
  const offsetX = size.width/2-current.x*zoom, offsetY = size.height/2-current.y*zoom;
  if (drag?.kind === 'move') {
    const p = points[drag.index];
    points[drag.index] = { x: p.x+dx, y: p.y+dy };
  }
  const save = (v: GraphView) => { camera.current = v; setView(v); };
  useLayoutEffect(() => {
    const node = host.current!;
    const observer = new ResizeObserver(() => setSize({ width: node.clientWidth, height: node.clientHeight }));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!view && size.width && size.height) save(base);
  }, [size, view]);
  const previous = useRef(states.length);
  useLayoutEffect(() => {
    if (states.length > previous.current) save(bounds(false));
    previous.current = states.length;
  }, [states.length]);
  function zoomBy(factor: number, x = 0, y = 0) {
    const next = Math.max(.08, Math.min(3, zoom*factor));
    save({ x: current.x+x*(1/zoom-1/next), y: current.y+y*(1/zoom-1/next), zoom: next });
  }
  useLayoutEffect(() => {
    const node = host.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (drag) return;
      const r = node.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey || !e.deltaX && !e.shiftKey)
        zoomBy(Math.exp(-e.deltaY*.002), e.clientX-r.left-r.width/2, e.clientY-r.top-r.height/2);
      else save({ ...current, x: current.x+(e.deltaX || e.deltaY)/zoom, y: current.y+(e.shiftKey ? 0 : e.deltaY)/zoom });
    }
    function cancel(e: KeyboardEvent) { if (e.key === 'Escape') setDrag(undefined); }
    node.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', cancel);
    return () => { node.removeEventListener('wheel', wheel); window.removeEventListener('keydown', cancel); };
  });
  function begin(e: PointerEvent<HTMLElement>, kind: Drag['kind'], i = index) {
    e.stopPropagation();
    if (drag || !e.isPrimary || e.button > 1) return;
    if (e.button === 1) kind = 'pan';
    e.currentTarget.setPointerCapture(e.pointerId);
    const from = { x: e.clientX, y: e.clientY };
    setDrag({ kind, index: i, from, to: from, pointer: e.pointerId });
    if (kind !== 'pan') onSelect(i);
  }
  function track(e: PointerEvent, finish = false) {
    if (!drag || e.pointerId !== drag.pointer) return;
    const to = { x: e.clientX, y: e.clientY };
    const vx = (to.x-drag.from.x)/zoom, vy = (to.y-drag.from.y)/zoom;
    const target = drag.kind === 'connect'
      ? Number(document.elementFromPoint(to.x,to.y)?.closest<HTMLElement>('[data-variant]')?.dataset.variant)
      : undefined;
    if (!finish) return setDrag({ ...drag, to, target });
    setDrag(undefined);
    if (drag.kind === 'connect') {
      if (target !== undefined && states[target] && target !== drag.index) props.onConnect(drag.index, target);
    } else if (drag.kind === 'pan') save({ ...base, x: base.x-vx, y: base.y-vy });
    else if (Math.hypot(vx,vy)*zoom > 3) {
      const id = states[drag.index].id, p = graph.positions[id] ?? { x: drag.index*320, y: 0 };
      props.onMove(id, { x: p.x+vx, y: p.y+vy });
    }
  }
  function tool(label: string, icon: IconName, click: () => void, disabled = false) {
    return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={click}><Icon name={icon} size={17}/></button>;
  }
  const rect = drag && host.current?.getBoundingClientRect();
  const controlScale = Math.min(2.5, Math.max(1, .85 / zoom));
  const paths = edges.map(({ c, from, to }) => {
    const pair = edges.filter(e => e.from === from && e.to === to || e.from === to && e.to === from);
    return { c, from, to, ...route(points[from],points[to],pair.findIndex(e => e.c === c),pair.length) };
  });
  return <div className="workspace">
    <dialog ref={confirm} className="icons-modal project-engine-dialog variant-confirm" aria-label="Delete variant">
      <div className="icons-modal-inner">
        <h3>Delete {states[index].name}?</h3>
        <p className="coord-hint">This removes the variant and all its connections.</p>
        <div className="export-foot">
          <button className="workbar-tool-btn" onClick={() => confirm.current?.close()}>Cancel</button>
          <button className="export-primary-btn" onClick={() => {
            confirm.current?.close();
            props.onDelete(states[index].id);
          }}>Delete</button>
        </div>
      </div>
    </dialog>
    <div ref={host} className="graph-board" aria-label="Prototype workspace" onPointerDown={e => begin(e,'pan')}
      onPointerMove={e => track(e)} onPointerUp={e => track(e,true)} onPointerCancel={() => setDrag(undefined)}>
      <div className="graph-plane" style={{ transform: `translate(${offsetX}px,${offsetY}px) scale(${zoom})` }}>
        <svg className="graph-wires" width="1" height="1">
          <defs><marker id="graph-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0 L10 5 L0 10Z" fill="var(--md-sys-color-primary)" /></marker></defs>
          {paths.map(({ c, from, d }) => <g key={c.id} className={props.edge === c.id ? 'chosen' : ''}
            onPointerDown={e => e.stopPropagation()} onClick={() => onSelect(from,c.id)}>
            <path d={d} stroke="transparent" strokeWidth={16} fill="none" />
            <path className="graph-line" d={d} markerEnd="url(#graph-tip)" /></g>)}
          {drag?.kind === 'connect' && rect && <path className="graph-line pending"
            d={`M${points[drag.index].x+96} ${points[drag.index].y} L${(drag.to.x-rect.left-offsetX)/zoom} ${(drag.to.y-rect.top-offsetY)/zoom}`} />}
        </svg>
        {states.map((s,i) => {
          const selected = index === i, start = graph.startingVariantId === s.id;
          return <div key={s.id} aria-label={s.name + " variant"} data-variant={i} className={'graph-node' + (selected ? ' selected' : '') +
            (drag?.kind === 'connect' && drag.target === i && drag.index !== i ? ' target' : '')}
            style={{ left: points[i].x, top: points[i].y }} onPointerDown={e => begin(e,'move',i)}
            onDoubleClick={() => props.onEdit(i)}>
            <div className="graph-title" onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
              {tool(start ? 'Starting variant' : 'Start from '+s.name, 'play', () => props.onStart(s.id), start)}
              {rename === s.id ? <input autoFocus aria-label="Variant name" defaultValue={s.name}
                onFocus={e => e.target.select()} onBlur={e => {
                  if (e.currentTarget.value.trim() !== s.name) props.onRename(s.id, e.currentTarget.value);
                  setRename(undefined); setError('');
                }}
                onKeyDown={e => {
                  if (e.key === 'Escape') { e.currentTarget.value = s.name; setRename(undefined); }
                  if (e.key === 'Enter') {
                    const result = props.onRename(s.id,e.currentTarget.value);
                    if (result.ok) { e.currentTarget.value = s.name; setRename(undefined); } else setError(result.message);
                  }
                }}/> : <button title={'Rename '+s.name} onClick={() => { onSelect(i); setRename(s.id); }}>{s.name}</button>}
              {rename === s.id && error && <span role="alert">{error}</span>}
            </div>
            <Artwork project={project} index={i}/>
            <button className="graph-port" style={{ transform: `scale(${controlScale})` }} aria-label={'Connect from '+s.name} title="Drag to another variant"
              onPointerDown={e => begin(e,'connect',i)} onDoubleClick={e => e.stopPropagation()}><Icon name="add" size={16}/></button>
            {selected && <div className="graph-actions" style={{ transform: `translate(-50%, -50%) scale(${controlScale})`, top: `calc(100% + ${25*controlScale}px)` }} onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
              {tool('Edit in Design','edit',() => props.onEdit(i))}
              {tool('Duplicate variant','copy',props.onDuplicate)}
              {!s.isBase && !start && tool('Delete variant','delete',() => confirm.current?.showModal())}
            </div>}
          </div>;
        })}
        {paths.map(({ c, from, to, x, y }) => {
          const meta = triggerInfo(c);
          const label = meta.short + ' from ' + states[from].name + ' to ' + states[to].name;
          return <button key={c.id} className={'graph-pill'+(props.edge === c.id ? ' selected' : '')}
            aria-label={label} title={label + ' - ' + meta.description} data-connection={c.id}
            style={{ left:x, top:y }} onPointerDown={e => e.stopPropagation()} onClick={() => onSelect(from,c.id)}>
            <Icon name={meta.icon} size={15}/>{meta.short}
          </button>;
        })}
      </div>
      <div className="graph-tools" onPointerDown={e => e.stopPropagation()}>
        {tool('Undo (Ctrl+Z)','undo',props.undo,!props.canUndo)}
        {tool('Redo (Ctrl+Shift+Z)','redo',props.redo,!props.canRedo)}
        {tool('Zoom out','remove',() => zoomBy(.8))}
        <span>{Math.round(zoom*100)}%</span>
        {tool('Zoom in','add',() => zoomBy(1.25))}
        {tool('Fit all variants','fitScreen',() => save(bounds(false)))}
        {tool('Fit selected variant','fitSelection',() => save(bounds(true)))}
      </div>
    </div>
  </div>;
}
