import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { AnimationEngineSelector } from '../components/AnimationEngineSelector';
import { TechStackLogo } from '../components/TechStackLogo';
import { Icon } from '../components/Icon';
import { isLayerEffectivelyVisible } from './hierarchy';
import { generateComponentCode, generateSvgLayerModule } from './codegen';
import type { ComponentProject, MotionEngine } from './types';
import { hasStatePathGeometry } from './vectorPath';
import { createStarterZip, triggerBlobDownload } from './starterZip';
import { launchPreview } from '../preview/launch';

type ExportModalProps = {
  open: boolean;
  project: ComponentProject;
  onChangeMotionEngine?: (engine: MotionEngine) => void;
  onExport?: (format: 'tsx' | 'jsx') => void;
  onClose: () => void;
};

export function ExportModal({ open, project, onChangeMotionEngine, onExport, onClose }: ExportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<'tsx' | 'jsx'>('tsx');
  const [tab, setTab] = useState<'component' | 'svgr'>('component');
  const [copied, setCopied] = useState(false);
  const engine: MotionEngine = project.motionEngine ?? 'framer-motion';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const exported = useMemo(
    () => generateComponentCode(project, format),
    [project, format],
  );

  const svgLayers = useMemo(() => project.layers.filter(layer =>
    isLayerEffectivelyVisible(project.layers, layer.id) && layer.kind === 'icon' && layer.graphic), [project.layers]);
  const showSvg = tab === 'svgr' && svgLayers.length > 0;
  const activeCode = useMemo(
    () => (showSvg ? generateSvgLayerModule(svgLayers, format, project.states) : exported.code),
    [showSvg, svgLayers, format, project.states, exported.code],
  );
  const [actionError, setActionError] = useState('');
  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    setCopied(false);
    setActionError('');
    return () => window.clearTimeout(copyTimer.current);
  }, [activeCode, open]);

  async function handleCopy() {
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
    triggerBlobDownload(
      new Blob([activeCode], { type: 'text/plain;charset=utf-8' }),
      !showSvg ? exported.fileName : `${exported.componentName}Icons.${format}`,
    );
    onExport?.(format);
  }

  function handleDownloadStarterZip() {
    const zipBytes = createStarterZip(exported, format);
    triggerBlobDownload(
      new Blob([zipBytes], { type: 'application/zip' }),
      `${exported.componentName}-starter.zip`,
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
        <div className="icons-modal-head">
          <div>
            <h2 id="export-modal-title" className="export-modal-title-row">
              <TechStackLogo id="react" size={20} />
              <span>Export React Code</span>
            </h2>
            <p className="icons-modal-subtitle">
              Self-contained {format.toUpperCase()} component matching your current layers, Cartesian layout, and states.
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close export modal"
            title="Close export modal"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="export-toolbar">
          <AnimatedSegmentedControl<'component' | 'svgr'>
            ariaLabel="Export view"
            value={showSvg ? 'svgr' : 'component'}
            onChange={setTab}
            options={
              svgLayers.length > 0
                ? [
                    { value: 'component', label: exported.fileName },
                    { value: 'svgr', label: `SVG Components (${svgLayers.length})` },
                  ]
                : [{ value: 'component', label: exported.fileName }]
            }
          />

          {!showSvg && onChangeMotionEngine && (
            <AnimationEngineSelector
              value={engine}
              onChange={onChangeMotionEngine}
              ariaLabel="Export animation engine"
              compact
            />
          )}
          {!showSvg && engine === 'css' && project.layers.some(layer =>
            layer.kind === 'path' && hasStatePathGeometry(project.states, layer.id)) && (
            <p className="coord-hint">CSS switches path geometry between states. Framer Motion and Anime.js morph compatible paths.</p>
          )}

          <AnimatedSegmentedControl<'tsx' | 'jsx'>
            ariaLabel="Code language"
            value={format}
            onChange={setFormat}
            options={[
              {
                value: 'tsx',
                renderContent: selected => (
                  <>
                    <TechStackLogo id="typescript" size={13} inverted={selected} />
                    <span>TSX</span>
                  </>
                ),
              },
              {
                value: 'jsx',
                renderContent: selected => (
                  <>
                    <TechStackLogo id="react" size={13} inverted={selected} />
                    <span>JSX</span>
                  </>
                ),
              },
            ]}
          />
        </div>

        <pre className="export-code-box">
          <code>{activeCode}</code>
        </pre>

        {!showSvg && exported.fontStylesheets.length > 0 && <p className="coord-hint">
          The ZIP loads selected web fonts. The isolated preview uses local fallbacks.
        </p>}
        {actionError && <p role="status">{actionError}</p>}
        <div className="export-foot">
          <button type="button" className="workbar-tool-btn" onClick={() => {
            setActionError('');
            onExport?.(format);
            launchPreview(exported, setActionError);
          }}>
            <Icon name="openInNew" size={15} />
            <span>Preview in New Tab</span>
          </button>
          <button type="button" className="workbar-tool-btn" onClick={handleDownloadStarterZip}>
            <Icon name="download" size={15} />
            <span>Download ZIP</span>
          </button>

          <div className="svg-foot-actions">
            <button type="button" className="workbar-tool-btn" onClick={handleDownloadFile}>
              <Icon name="download" size={15} />
              <span>Download .{format}</span>
            </button>
            <button type="button" className="export-primary-btn" onClick={handleCopy}>
              <Icon name={copied ? 'check' : 'copy'} size={15} />
              <span>{copied ? 'Copied!' : 'Copy ' + format.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
