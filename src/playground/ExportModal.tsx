import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TechStackLogo } from '../components/TechStackLogo';
import { EditorGlyph } from './EditorIcons';
import { generateComponentCode, generateSvgLayerModule } from './codegen';
import type { ComponentProject, MotionEngine } from './types';
import { createStarterZip } from './starterZip';
import { launchPreview } from '../preview/launch';

type ExportModalProps = {
  open: boolean;
  project: ComponentProject;
  onChangeMotionEngine?: (engine: MotionEngine) => void;
  onExport?: (format: 'tsx' | 'jsx') => void;
  onClose: () => void;
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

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
    layer.visible && layer.kind === 'icon' && layer.graphic), [project.layers]);
  const showSvg = tab === 'svgr' && svgLayers.length > 0;
  const activeCode = useMemo(() => showSvg ? generateSvgLayerModule(svgLayers, format) : exported.code,
    [showSvg, svgLayers, format, exported.code]);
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
    triggerDownload(
      new Blob([activeCode], { type: 'text/plain;charset=utf-8' }),
      !showSvg ? exported.fileName : `${exported.componentName}Icons.${format}`,
    );
    onExport?.(format);
  }

  function handleDownloadStarterZip() {
    const zipBytes = createStarterZip(exported, format);
    triggerDownload(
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
            onClick={onClose}
          >
            <EditorGlyph name="close" size={18} />
          </button>
        </div>

        <div className="export-toolbar">
          <div className="segmented-pills" role="group" aria-label="Export view">
            <button
              type="button"
              aria-pressed={!showSvg}
              onClick={() => setTab('component')}
            >
              {exported.fileName}
            </button>
            {svgLayers.length > 0 && (
              <button
                type="button"
                aria-pressed={tab === 'svgr'}
                onClick={() => setTab('svgr')}
              >
                SVG Components ({svgLayers.length})
              </button>
            )}
          </div>

          {!showSvg && onChangeMotionEngine && (
            <div className="segmented-pills" role="group" aria-label="Export animation engine">
              {(
                [
                  ['framer-motion', 'Framer Motion'],
                  ['animejs', 'Anime.js'],
                  ['css', 'CSS'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={engine === id}
                  onClick={() => onChangeMotionEngine(id)}
                >
                  <TechStackLogo id={id} size={14} inverted={engine === id} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="segmented-pills" role="group" aria-label="Code language">
            <button
              type="button"
              aria-pressed={format === 'tsx'}
              onClick={() => setFormat('tsx')}
            >
              <TechStackLogo id="typescript" size={13} inverted={format === 'tsx'} />
              <span>TSX</span>
            </button>
            <button
              type="button"
              aria-pressed={format === 'jsx'}
              onClick={() => setFormat('jsx')}
            >
              <TechStackLogo id="react" size={13} inverted={format === 'jsx'} />
              <span>JSX</span>
            </button>
          </div>
        </div>

        <pre className="export-code-box">
          <code>{activeCode}</code>
        </pre>

        {actionError && <p role="status">{actionError}</p>}
        <div className="export-foot">
          <button type="button" className="workbar-tool-btn" onClick={() => {
            setActionError('');
            onExport?.(format);
            launchPreview(exported, setActionError);
          }}>
            <EditorGlyph name="openInNew" size={15} />
            <span>Preview in New Tab</span>
          </button>
          <button type="button" className="workbar-tool-btn" onClick={handleDownloadStarterZip}>
            <EditorGlyph name="download" size={15} />
            <span>Download ZIP</span>
          </button>

          <div className="svg-foot-actions">
            <button type="button" className="workbar-tool-btn" onClick={handleDownloadFile}>
              <EditorGlyph name="download" size={15} />
              <span>Download .{format}</span>
            </button>
            <button type="button" className="export-primary-btn" onClick={handleCopy}>
              <EditorGlyph name={copied ? 'check' : 'copy'} size={15} />
              <span>{copied ? 'Copied!' : 'Copy ' + format.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
