import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { m } from 'motion/react';
import { inspectCanvasNode, modelMatrix, readDevice } from './canvasDiagnosticReport';
import type { Srt2D } from './transforms';
import type { SvgGraphic } from './types';
import './canvasDiagnostics.css';

const arrow = 'M8 11H53V4L67 20L53 36V29H8Z';
const dot = 'M13 34a3 3 0 1 0 0 6a3 3 0 1 0 0-6';
const diagnosticGraphic: SvgGraphic = {
  name: 'Diagnostic arrow', style: 'outlined', filled: true, viewBox: '0 0 72 44', paths: [arrow, dot],
};

type Props = {
  board: { readonly current: HTMLDivElement | null };
  readContext: () => {
    rootTransform: Srt2D;
    layers: { local: Srt2D; world: Srt2D }[];
  };
  renderFixture: (rotation: number, graphic: SvgGraphic) => ReactNode;
};

function Sample({ label, degrees, children }: { label: string; degrees: number; children: ReactNode }) {
  return <figure data-debug-sample={label}>
    <div className="canvas-debug-grid">{children}</div>
    <figcaption>{label} · {degrees}°</figcaption>
  </figure>;
}

function HtmlArrow({ style, probe = false }: { style?: CSSProperties; probe?: boolean }) {
  return <div className="canvas-debug-arrow" data-debug-probe={probe || undefined} style={style} />;
}

export default function CanvasDiagnostics({ board, readContext, renderFixture }: Props) {
  const [open, setOpen] = useState(false);
  const [threeD, setThreeD] = useState(false);
  const [motion, setMotion] = useState(true);
  const [rotation, setRotation] = useState(0);
  const [report, setReport] = useState('');
  const [message, setMessage] = useState('');
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const reportField = useRef<HTMLTextAreaElement>(null);
  const pointers = useRef(new Map<number, string>());
  const lastPointer = useRef<{ type: string; phase: string } | null>(null);

  useEffect(() => {
    const element = board.current;
    if (!element) return;
    const down = (event: PointerEvent) => {
      pointers.current.set(event.pointerId, event.pointerType);
      lastPointer.current = { type: event.pointerType, phase: event.type };
    };
    const finish = (event: PointerEvent) => {
      if (!pointers.current.delete(event.pointerId)) return;
      lastPointer.current = { type: event.pointerType, phase: event.type };
    };
    const clear = () => { pointers.current.clear(); };
    element.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
    window.addEventListener('blur', clear);
    return () => {
      element.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
      window.removeEventListener('blur', clear);
      clear();
    };
  }, [board]);

  function capture() {
    const artboard = board.current;
    const nodes = (root: ParentNode | null, selector: string) => [...root?.querySelectorAll(selector) ?? []];
    const selected = nodes(artboard, '.canvas-layer.is-selected');
    const context = readContext();
    const payload = {
      schema: 1,
      capturedAt: new Date().toISOString(),
      device: readDevice(),
      canvas: {
        ...context, rootMatrix: modelMatrix(context.rootTransform),
        layers: context.layers.map(layer => ({ ...layer, localMatrix: modelMatrix(layer.local), worldMatrix: modelMatrix(layer.world) })),
      },
      pointerEvents: { activeTypes: [...pointers.current.values()], last: lastPointer.current },
      artboard: artboard && inspectCanvasNode(artboard, true),
      designRoots: nodes(artboard, '.canvas-viewport, .canvas-viewport > .composition-root').map(node => inspectCanvasNode(node)),
      selectedArtwork: selected.map(element => ({
        layer: inspectCanvasNode(element, true),
        artwork: nodes(element, '.shape-insert-wrap, .shape-surface, [data-artwork-reflection], [data-native-text], .native-text-input, svg, svg g[transform], svg [style*="transform"], svg [transform], foreignObject')
          .slice(0, 32).map(node => inspectCanvasNode(node)),
      })),
      selectionOverlays: nodes(artboard, '.root-selection-box, .multi-selection-box, .canvas-layer.is-selected .handle, .marquee-selection-box').slice(0, 32)
        .map(element => inspectCanvasNode(element)),
      previewDomOrder: nodes(artboard, '.preview-hit .composition-root, .preview-hit .canvas-layer, .preview-hit svg').slice(0, 32)
        .map(element => inspectCanvasNode(element)),
      fixture: { rotation, threeD, motion, samples: nodes(panel.current, '[data-debug-sample]').map(sample => ({
        label: sample.getAttribute('data-debug-sample'),
        nodes: nodes(sample, '[data-debug-probe], .canvas-layer, .icon-surface').map(node => inspectCanvasNode(node, true)),
      })) },
      measurementNote: 'DOM layout points and SVG CTMs report browser geometry, not painted pixels. Compare with a physical-device screenshot.',
    };
    const json = JSON.stringify(payload, null, 2);
    setReport(json);
    return json;
  }

  async function copy() {
    const fresh = capture();
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(fresh);
      setMessage('Report copied.');
    } catch {
      // LAN HTTP usually has no Clipboard API. Offer a selectable report even on older Safari.
      const field = reportField.current;
      if (field) {
        field.hidden = false;
        field.value = fresh;
        field.focus();
        field.select();
        field.setSelectionRange(0, fresh.length);
      }
      let copied = false;
      try { copied = Boolean(field && document.execCommand('copy')); } catch { /* Manual Copy remains available. */ }
      setMessage(copied ? 'Report copied.' : 'The report is selected. Use Copy or Download JSON.');
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([capture()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cac-canvas-diagnostics.json';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setMessage('JSON report prepared.');
  }

  const transform = threeD
    ? `translate3d(0, 0, 0) rotateZ(${rotation}deg)`
    : `translate(0, 0) rotate(${rotation}deg)`;
  const a = Math.cos(rotation * Math.PI / 180);
  const b = Math.sin(rotation * Math.PI / 180);
  const cssMatrix = threeD ? `matrix3d(${a}, ${b}, 0, 0, ${-b}, ${a}, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)`
    : `matrix(${a}, ${b}, ${-b}, ${a}, 0, 0)`;
  const paths = <><path d={arrow} /><path d={dot} /></>;
  const svg = (children: ReactNode) => <svg className="canvas-debug-svg" viewBox="0 0 72 44" fill="currentColor">{children}</svg>;

  return createPortal(<div className="canvas-debug">
    <button type="button" ref={trigger} className="workbar-tool-btn" aria-expanded={open}
      aria-controls="canvas-debug-panel" onClick={() => setOpen(value => !value)}>Canvas diagnostics</button>
    {open && <section id="canvas-debug-panel" ref={panel} aria-label="Canvas diagnostics" onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <h2>Physical device canvas check</h2>
      <p>The arrow should point right at 0°. Compare it with the grid and capture a screenshot if it differs.</p>
      <div className="canvas-debug-actions">
        <button type="button" className="workbar-tool-btn" aria-pressed={threeD} onClick={() => setThreeD(value => !value)}>3D CSS path</button>
        <button type="button" className="workbar-tool-btn" aria-pressed={motion} onClick={() => setMotion(value => !value)}>Motion wrapper</button>
        <button type="button" className="workbar-tool-btn" aria-pressed={rotation !== 0} onClick={() => setRotation(value => value === 0 ? 20 : 0)}>+20° control</button>
      </div>
      <div className="canvas-debug-samples">
        <Sample label="HTML and CSS" degrees={rotation}><HtmlArrow probe style={rotation ? { transform } : undefined} /></Sample>
        <Sample label="Native SVG" degrees={rotation}>{svg(<g data-debug-probe style={{ transform: `rotate(${rotation}deg)`, transformBox: 'view-box', transformOrigin: 'center' }}>{paths}</g>)}</Sample>
        <Sample label="CSS matrix" degrees={rotation}><HtmlArrow probe style={{ transform: cssMatrix }} /></Sample>
        <Sample label="Individual CSS transforms" degrees={rotation}><HtmlArrow probe style={{ rotate: `${rotation}deg`, translate: '0px 0px', scale: '1' }} /></Sample>
        <Sample label="SVG attribute" degrees={rotation}>{svg(<g data-debug-probe transform={`rotate(${rotation} 36 22)`}>{paths}</g>)}</Sample>
        <Sample label={motion ? 'Motion' : 'Direct CSS'} degrees={rotation}>{motion
          ? <m.div className="canvas-debug-motion" data-debug-probe initial={false} animate={{ rotate: rotation }} transition={{ duration: 0 }}
              transformTemplate={(_, generated) => threeD ? `translate3d(0, 0, 0) ${generated === 'none' ? '' : generated}` : generated}><HtmlArrow /></m.div>
          : <HtmlArrow probe style={{ transform }} />}</Sample>
        <Sample label="SVG foreignObject" degrees={rotation}>{svg(<foreignObject data-debug-probe x="0" y="0" width="72" height="44"><HtmlArrow probe style={{ transform }} /></foreignObject>)}</Sample>
        <Sample label="CAC Design renderer" degrees={rotation}><div className="canvas-debug-cac">{renderFixture(rotation, diagnosticGraphic)}</div></Sample>
      </div>
      <div className="canvas-debug-actions">
        <button type="button" className="workbar-tool-btn" onClick={() => { capture(); setMessage('Report captured.'); }}>Capture report</button>
        <button type="button" className="workbar-tool-btn" onClick={() => void copy()}>Copy diagnostic report</button>
        <button type="button" className="workbar-tool-btn" onClick={download}>Download JSON</button>
      </div>
      {message && <p role="status">{message}</p>}
      <textarea ref={reportField} aria-label="Diagnostic JSON" readOnly value={report} hidden={!report} />
    </section>}
  </div>, document.body);
}
