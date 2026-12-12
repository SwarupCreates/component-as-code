import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { MaterialSelect } from '../components/MaterialSelect';
import { TechStackLogo } from '../components/TechStackLogo';
import { Icon } from '../components/Icon';
import { isLayerEffectivelyVisible } from './hierarchy';
import { componentExportName, generateSvgLayerModule } from './codegen';
import { compileProject } from './engineCompiler';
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
  const [readyEngine, setReadyEngine] = useState(() => resolveMotionEngine(project.motionEngine));
  const [targetEngine, setTargetEngine] = useState<MotionEngine>(readyEngine);
  const [actionError, setActionError] = useState('');
  const [generationError, setGenerationError] = useState('');
  const pending = targetEngine !== readyEngine;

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
  const exported = useMemo(() => showSvg ? undefined : compileProject(project, format, readyEngine), [showSvg, project, format, readyEngine]);
  const activeCode = useMemo(
    () => exported?.code ?? generateSvgLayerModule(svgLayers, format, project.states),
    [svgLayers, format, project.states, exported],
  );
  useEffect(() => {
    if (!open || !pending) return;
    let nextFrame = 0;
    // Let the pending state paint before starting synchronous code generation.
    const frame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => {
        try {
          compileProject(project, format, targetEngine);
          setReadyEngine(targetEngine);
        } catch {
          setTargetEngine(readyEngine);
          setGenerationError(`Could not generate ${getMotionEngineMeta(targetEngine).label} output. Showing ${getMotionEngineMeta(readyEngine).label}.`);
        }
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(nextFrame);
    };
  }, [open, pending, project, format, targetEngine, readyEngine]);

  function requestEngine(engine: MotionEngine) {
    setGenerationError('');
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
    if (pending) return;
    try {
      await navigator.clipboard.writeText(activeCode);
      setActionError('');
      setCopied(true);
      onExport?.(format);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setActionError('Clipboard access is unavailable. Select and copy the displayed code or download the file.');
    }
  }

  function handleDownloadFile() {
    if (pending) return;
    triggerBlobDownload(
      new Blob([activeCode], { type: 'text/plain;charset=utf-8' }),
      fileName,
    );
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

  async function handleDownloadStarterZip() {
    if (pending) return;
    const source = exported ?? compileProject(project, format, readyEngine);
    const assets = includeLocalFonts ? await collectLocalFonts(source) : [];
    const zipBytes = createStarterZip(source, format, { licensedFontBytes: new Map(assets.map(({ font, bytes }) => [font.id, bytes])) });
    if (includeLocalFonts && assets.length !== source.localFonts.length) {
      setActionError('Some font files were unavailable, restricted, or over the bundle limit. Supply those licensed files using the ZIP manifest.');
    }
    triggerBlobDownload(
      new Blob([zipBytes], { type: 'application/zip' }),
      `${source.componentName}-starter.zip`,
    );
    onExport?.(format);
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
            onChange={setFormat}
            options={[
              {
                value: 'tsx',
                disabled: pending,
                renderContent: selected => (
                  <>
                    <TechStackLogo id="typescript" size={13} inverted={selected} />
                    <span>TSX</span>
                  </>
                ),
              },
              { value: 'jsx', disabled: pending,
                label: <><span className="export-js-mark" aria-hidden="true">JS</span><span>JSX</span></> },
            ]}
          />
          <button type="button" className="icon-button" aria-label="Close export modal"
            title="Close export modal" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <ExportCodeViewer source={activeCode} format={format}
          loading={pending ? `Generating ${getMotionEngineMeta(targetEngine).label} output…` : undefined}
          metadata={<div className="export-targets">
            <div title="Export engine only. Your project keeps its saved engine.">
              <MaterialSelect label="Export engine" className="export-engine-select" value={targetEngine}
                options={engineOptions} onChange={requestEngine} />
            </div>
            {svgLayers.length > 0 && <AnimatedSegmentedControl<'component' | 'svgr'> ariaLabel="Export view" value={showSvg ? 'svgr' : 'component'}
              onChange={setTab}
              options={[{ value: 'component', label: 'Component', disabled: pending },
                { value: 'svgr', label: 'SVG Components', disabled: pending }]} />}
          </div>} />

        {exported && exported.fontStylesheets.length > 0 && <p className="coord-hint">
          The ZIP loads selected web fonts.
        </p>}
        {exported && exported.localFonts.length > 0 && <div className="coord-hint">
          <p>Local fonts require the licensed files or equivalent registered faces. The ZIP manifest lists the required aliases and paths.</p>
          <button type="button" className="tool-chip" aria-pressed={includeLocalFonts}
            onClick={() => setIncludeLocalFonts(value => !value)}>
            {includeLocalFonts && <Icon name="check" size={14} />} Include local fonts I have permission to redistribute
          </button>
        </div>}
        {!pending && exported?.diagnostics.map(message => <p key={message} role="status">{message}</p>)}
        {generationError && <p role="alert">{generationError}</p>}
        {actionError && <p role="status">{actionError}</p>}
        <div className="export-foot">
          <button type="button" className="workbar-tool-btn" disabled={pending} onClick={handleDownloadStarterZip}>
            <Icon name="download" size={15} />
            <span>Download ZIP</span>
          </button>

          <div className="svg-foot-actions">
            <button type="button" className="workbar-tool-btn" disabled={pending} onClick={handleDownloadFile}>
              <Icon name="download" size={15} />
              <span>Download {format.toUpperCase()}</span>
            </button>
            <button type="button" className="export-primary-btn" disabled={pending} onClick={handleCopy}>
              <Icon name={copied ? 'check' : 'copy'} size={15} />
              <span>{copied ? 'Copied!' : 'Copy ' + format.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
