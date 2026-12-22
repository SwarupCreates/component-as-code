import { copyText } from '../mobile';
import { progressTokens } from '../components/progressGeometry';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { MaterialSelect } from '../components/MaterialSelect';
import { TechStackLogo } from '../components/TechStackLogo';
import { Icon } from '../components/Icon';
import { isLayerEffectivelyVisible } from './hierarchy';
import { componentExportName, generateSvgLayerModule } from './codegen';
import { MaterialCircularProgress } from '../components/MaterialProgress';
import { MAJOR_LOADING_MS, useOperation } from '../components/useOperation';
import { prepareMotionFonts } from './textCompiler';
import { cachedProject, compileProject } from './engineCompiler';
import { resolveMotionEngine, getMotionEngineMeta, SUPPORTED_MOTION_ENGINES } from './engines';
import type { ComponentProject, MotionEngine } from './types';
import { createStarterZip, triggerBlobDownload } from './starterZip';
import { getLocalFont } from './localFontStore';
import type { LocalFontPayload } from './localFontExport';
import { ExportCodeViewer } from './ExportCodeViewer';

type ExportModalProps = {
  open: boolean;
  project: ComponentProject;
  onExport?: (format: 'tsx' | 'jsx') => void;
  onClose: () => void;
};

const engineOptions = SUPPORTED_MOTION_ENGINES.map(engine => ({
  value: engine.id,
  label: engine.label,
  icon: <TechStackLogo id={engine.techLogoId} size={16} />,
}));

export function ExportModal({ open, project, onExport, onClose }: ExportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<'tsx' | 'jsx'>('tsx');
  const [tab, setTab] = useState<'component' | 'svgr'>('component');
  const [copied, setCopied] = useState(false);
  const [includeLocalFonts, setIncludeLocalFonts] = useState(false);
  const generation = useOperation();
  const zip = useOperation(true);
  const [switchingEngine, setSwitchingEngine] = useState(false);
  const [targetEngine, setTargetEngine] = useState<MotionEngine>(() => resolveMotionEngine(project.motionEngine));
  const [actionError, setActionError] = useState('');
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);
  useEffect(() => { if (!open) setIncludeLocalFonts(false); }, [open]);

  const svgLayers = useMemo(() => project.layers.filter(layer =>
    isLayerEffectivelyVisible(project.layers, layer.id) && layer.kind === 'icon' && layer.graphic), [project.layers]);
  const showSvg = tab === 'svgr' && svgLayers.length > 0;
  const componentName = componentExportName(project.fileName);
  const fileName = (showSvg ? componentName + 'Icons' : componentName) + '.' + format;
  // Snapshot the cache at request time. A new compilation populates it immediately,
  // but only its own presentation may reveal that result.
  const request = useMemo(() => ({
    project, format, targetEngine, showSvg,
    hit: showSvg ? undefined : cachedProject(project, format, targetEngine),
  }), [project, format, targetEngine, showSvg]);
  const [ready,setReady] = useState<{request: typeof request; source: ReturnType<typeof compileProject>}>();
  const exported = request.hit ?? (ready?.request === request ? ready.source : undefined);
  const pending = !showSvg && !exported && !generation.error;
  const blocked = pending || !!generation.error || zip.busy;
  const activeCode = useMemo(() => showSvg ? generateSvgLayerModule(svgLayers, format, project.states) : exported?.code ?? '',
    [showSvg,svgLayers,format,project.states,exported]);

  React.useLayoutEffect(() => {
    zip.cancel();
    generation.cancel();
    if (!open || request.hit || request.showSvg) return;
    void generation.run(async signal => {
      await prepareMotionFonts(request.project);
      signal.throwIfAborted();
      return compileProject(request.project, request.format, request.targetEngine);
    },
      source => setReady({request,source}), MAJOR_LOADING_MS, progressTokens.finish);
  }, [open, request, generation.run, generation.cancel, zip.cancel]);

  function requestEngine(engine: MotionEngine) {
    setSwitchingEngine(true);
    setCopied(false);
    setTargetEngine(engine);
  }

  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    setCopied(false);
    setActionError('');
    return () => window.clearTimeout(copyTimer.current);
  }, [activeCode, open]);

  async function handleCopy() {
    if (blocked) return;
    try {
      await copyText(activeCode);
      setActionError('');
      setCopied(true);
      onExport?.(format);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setActionError('Clipboard access is unavailable. Select and copy the displayed code or download the file.');
    }
  }

  async function handleDownloadFile() {
    if (blocked) return;
    try { await triggerBlobDownload(
      new Blob([activeCode], { type: 'text/plain;charset=utf-8' }),
      fileName,
    ); } catch { setActionError("Unable to save file."); return; }
    onExport?.(format);
  }

  async function collectLocalFonts(source: ReturnType<typeof compileProject>): Promise<LocalFontPayload[]> {
    const assets: LocalFontPayload[] = [];
    let bytes = 0;
    for (const font of source.localFonts.slice(0, 8)) {
      const asset = await getLocalFont(font.id).catch(() => undefined);
      if (!asset || asset.embeddingRestricted || bytes + asset.bytes.byteLength > 32 * 1024 * 1024) continue;
      bytes += asset.bytes.byteLength;
      assets.push({ font, bytes: asset.bytes });
    }
    return assets;
  }

  function handleDownloadStarterZip() {
    if (blocked) return;
    setActionError('');
    void zip.run(async signal => {
      const source = exported ?? compileProject(project, format, targetEngine);
      const assets = includeLocalFonts ? await collectLocalFonts(source) : [];
      signal.throwIfAborted();
      const bytes = createStarterZip(source, format, { licensedFontBytes: new Map(assets.map(({ font, bytes }) => [font.id, bytes])) });
      return { bytes, source, missing: includeLocalFonts && assets.length !== source.localFonts.length };
    }, ({bytes,source,missing}) => {
      if (missing) setActionError('Some font files were unavailable, restricted, or over the bundle limit. Supply those licensed files using the ZIP manifest.');
      void triggerBlobDownload(new Blob([bytes], { type: 'application/zip' }), `${source.componentName}-starter.zip`).catch(()=>setActionError("Unable to save ZIP."));
      onExport?.(format);
    }, MAJOR_LOADING_MS, progressTokens.finish);
  }

  return (
    <dialog
      ref={dialogRef}
      className="icons-modal export-modal"
      aria-labelledby="export-modal-title"
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="icons-modal-inner">
        <div className="export-header">
          <h2 id="export-modal-title" title={`Export ${fileName}`}>
            <TechStackLogo id="react" size={18} />
            <span className="export-filename">Export {fileName}</span>
          </h2>
          <AnimatedSegmentedControl<'tsx' | 'jsx'>
            ariaLabel="Code language"
            value={format}
            onChange={next => { setSwitchingEngine(false); setFormat(next); }}
            options={[
              {
                value: 'tsx',
                disabled: zip.busy,
                renderContent: selected => (
                  <>
                    <TechStackLogo id="typescript" size={13} inverted={selected} />
                    <span>TSX</span>
                  </>
                ),
              },
              { value: 'jsx', disabled: zip.busy,
                label: <><span className="export-js-mark" aria-hidden="true">JS</span><span>JSX</span></> },
            ]}
          />
          <button type="button" className="icon-button" aria-label="Close export modal"
            title="Close export modal" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <ExportCodeViewer source={activeCode} format={format}
          completing={generation.status === 'completing'} contained={switchingEngine} loading={pending ? `Generating ${getMotionEngineMeta(targetEngine).label} outputâ€¦` : undefined}
          metadata={<div className="export-targets">
            <div title="Export engine only. Your project keeps its saved engine.">
              <MaterialSelect label="Export engine" className="export-engine-select" value={targetEngine}
                options={engineOptions} onChange={requestEngine} />
            </div>
            {svgLayers.length > 0 && <AnimatedSegmentedControl<'component' | 'svgr'> ariaLabel="Export view" value={showSvg ? 'svgr' : 'component'}
              onChange={setTab}
              options={[{ value: 'component', label: 'Component', disabled: zip.busy },
                { value: 'svgr', label: 'SVG Components', disabled: zip.busy }]} />}
          </div>} />

        {exported && exported.fontStylesheets.length > 0 && <p className="coord-hint">
          The ZIP loads selected web fonts.
        </p>}
        {exported && exported.localFonts.length > 0 && <div className="coord-hint">
          <p>Local fonts require the licensed files or equivalent registered faces. The ZIP manifest lists the required aliases and paths.</p>
          <button type="button" className="tool-chip" disabled={zip.busy} aria-pressed={includeLocalFonts}
            onClick={() => setIncludeLocalFonts(value => !value)}>
            {includeLocalFonts && <Icon name="check" size={14} />} Include local fonts I have permission to redistribute
          </button>
        </div>}
        {!pending && exported?.diagnostics.map(message => <p key={message} role="status">{message}</p>)}
        {generation.error && <p role="alert">{generation.error}</p>}
        {zip.error && <p role="alert">{zip.error}</p>}
        {actionError && <p role="status">{actionError}</p>}
        <div className="export-foot">
          <button type="button" className="workbar-tool-btn" disabled={blocked && !zip.busy} aria-disabled={blocked} aria-label="Download ZIP" aria-busy={zip.busy} onClick={handleDownloadStarterZip}>
            {zip.busy ? <MaterialCircularProgress completing={zip.status === 'completing'} wavy size={17} label="Preparing Starter ZIP" /> : <Icon name="download" size={15} />}
            <span>Download ZIP</span>
          </button>

          <div className="svg-foot-actions">
            <button type="button" className="workbar-tool-btn" disabled={blocked} onClick={handleDownloadFile}>
              <Icon name="download" size={15} />
              <span>Download {format.toUpperCase()}</span>
            </button>
            <button type="button" className="export-primary-btn" disabled={blocked} onClick={handleCopy}>
              <Icon name={copied ? 'check' : 'copy'} size={15} />
              <span>{copied ? 'Copied!' : 'Copy ' + format.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
