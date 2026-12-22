import { copyText } from '../mobile';
import { MaterialCircularProgress } from '../components/MaterialProgress';
import { useOperation } from '../components/useOperation';
import { renderGraphicNodes } from './renderGraphicNodes';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { TechStackLogo } from '../components/TechStackLogo';
import { Icon } from '../components/Icon';
import { convertSvgToReactComponent, parseSvgToGraphic } from './svgToReact';
import type { SvgGraphic } from './types';

type SvgImportModalProps = {
  open: boolean;
  onImport: (graphic: SvgGraphic) => void;
  onClose: () => void;
};

const SAMPLE_SVG = `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="6" y="6" width="52" height="52" rx="14" stroke="#963d22" stroke-width="4" fill="#fffaf1"/>
  <path d="M22 33L29 40L43 24" stroke="#963d22" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export function SvgImportModal({ open, onImport, onClose }: SvgImportModalProps) {
  const instance = useId();
  const read = useOperation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('ReactComponent');
  const [markup, setMarkup] = useState(SAMPLE_SVG);
  const [preserveColors, setPreserveColors] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) read.cancel();
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open,read.cancel]);

  const parsed = useMemo(() => {
    if (typeof DOMParser === 'undefined') return null;
    const result = parseSvgToGraphic(markup, name);
    if (!result) return null;
    return {
      ...result,
      graphic: { ...result.graphic, preserveColors },
    };
  }, [markup, name, preserveColors]);

  const svgrPreview = useMemo(() => {
    if (typeof DOMParser === 'undefined') return '';
    return (
      convertSvgToReactComponent(markup, {
        name,
        typescript: true,
        exportType: 'named',
      }) ?? '// Paste valid <svg>...</svg> markup to inspect React TSX output.'
    );
  }, [markup, name]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const baseName = file.name.replace(/\.svg$/i, '') || 'CustomSvg';
    void read.run(() => file.text(), text => { setName(baseName); setMarkup(text); });
    e.target.value = '';
  }

  async function copyReactSvg() {
    try {
      await copyText(svgrPreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* Clipboard may be unavailable in restricted contexts. */
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="icons-modal svg-import-modal"
      aria-labelledby="svg-import-title"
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
            <h2 id="svg-import-title">Import SVG / SVG to React</h2>
            <p className="icons-modal-subtitle">
              Upload or paste an SVG to add it as a canvas layer, or copy its React SVGR-style TSX component.
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close SVG import modal"
            title="Close SVG import modal"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="svg-import-controls">
          <label className="svg-name-field">
            <span>Layer / Component name</span>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="ReactComponent"
            />
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,image/svg+xml"
            hidden
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="workbar-tool-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            {read.busy ? <MaterialCircularProgress label="Reading SVG" size={15} /> : <Icon name="upload" size={15} />}
            <span>Choose .svg file</span>
          </button>
          {read.error && <span role="alert">{read.error}</span>}

          <label className="svg-preserve-toggle">
            <input
              type="checkbox"
              checked={preserveColors}
              onChange={e => setPreserveColors(e.target.checked)}
            />
            <span>Preserve original SVG colors</span>
          </label>
        </div>

        <div className="svg-import-split">
          <div className="svg-import-pane">
            <span className="svg-pane-label">Raw SVG markup</span>
            <textarea
              aria-label="Raw SVG markup"
              spellCheck={false}
              value={markup}
              onChange={e => { read.cancel(); setMarkup(e.target.value); }}
            />
          </div>

          <div className="svg-import-pane">
            <div className="svg-pane-head">
              <span className="svg-pane-label">
                <TechStackLogo id="react" size={13} />
                <TechStackLogo id="typescript" size={13} />
                <span>React TSX (named export Â· zero SVGO strip)</span>
              </span>
              <button
                type="button"
                className="tool-chip"
                onClick={copyReactSvg}
              >
                <Icon name={copied ? 'check' : 'copy'} size={13} />
                {copied ? 'Copied' : 'Copy TSX'}
              </button>
            </div>
            <pre className="code-preview-block">
              <code>{svgrPreview}</code>
            </pre>
          </div>
        </div>

        <div className="svg-import-foot">
          <div className="svg-live-preview-chip">
            <span className="svg-preview-box" aria-hidden="true">
              {parsed ? (
                <svg viewBox={parsed.graphic.viewBox} preserveAspectRatio={parsed.graphic.preserveAspectRatio}>
                  {renderGraphicNodes(parsed.graphic.nodes ?? [], instance + '-')}
                </svg>
              ) : (
                '!'
              )}
            </span>
            <span>
              {parsed
                ? `Valid SVG (${parsed.graphic.viewBox})`
                : 'Enter valid <svg>...</svg> markup'}
            </span>
          </div>

          <div className="svg-foot-actions">
            <button type="button" className="tool-chip" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="export-primary-btn"
              disabled={!parsed || read.busy}
              onClick={() => {
                if (!parsed) return;
                onImport(parsed.graphic);
                onClose();
              }}
            >
              <Icon name="add" size={16} />
              <span>Add SVG to canvas</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
