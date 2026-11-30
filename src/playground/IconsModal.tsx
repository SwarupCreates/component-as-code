import React, { useEffect, useRef, useState } from 'react';
import { EditorGlyph } from './EditorIcons';
import {
  fetchMaterialSymbolSvg,
  searchMaterialSymbols,
} from './materialSymbols';
import type { SvgGraphic, SymbolStyle } from './types';

type IconsModalProps = {
  open: boolean;
  mode: 'add' | 'replace';
  currentIconName?: string;
  onSelect: (graphic: SvgGraphic) => void;
  onClose: () => void;
};

function IconTile({
  name,
  style,
  filled,
  active,
  onPick,
}: {
  name: string;
  style: SymbolStyle;
  filled: boolean;
  active: boolean;
  onPick: (graphic: SvgGraphic) => void;
}) {
  const [graphic, setGraphic] = useState<SvgGraphic | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetchMaterialSymbolSvg(name, style, filled, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result) {
        setGraphic(result);
      } else {
        setFailed(true);
      }
    });
    return () => controller.abort();
  }, [name, style, filled]);

  const label = name.replace(/_/g, ' ');

  return (
    <button
      type="button"
      className={'icon-modal-tile' + (active ? ' is-current' : '')}
      disabled={!graphic}
      title={name}
      aria-label={'Select icon ' + label}
      onClick={() => graphic && onPick(graphic)}
    >
      <span className="icon-modal-preview">
        {graphic ? (
          <svg viewBox={graphic.viewBox} fill="currentColor" aria-hidden="true">
            {graphic.paths.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
        ) : (
          <span className="icon-modal-placeholder" aria-hidden="true">
            {failed ? '—' : '·'}
          </span>
        )}
      </span>
      <span className="icon-modal-name">{label}</span>
    </button>
  );
}

const STYLES: { id: SymbolStyle; label: string }[] = [
  { id: 'outlined', label: 'Outlined' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'sharp', label: 'Sharp' },
];

export function IconsModal({
  open,
  mode,
  currentIconName,
  onSelect,
  onClose,
}: IconsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [style, setStyle] = useState<SymbolStyle>('outlined');
  const [filled, setFilled] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const res = await searchMaterialSymbols(query, 60, controller.signal);
      if (controller.signal.aborted) return;
      setResults(res.names);
      setTotalMatched(res.totalMatched);
      setLoading(false);
    }, query ? 180 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  return (
    <dialog
      ref={dialogRef}
      className="icons-modal"
      aria-labelledby="icons-modal-title"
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
            <h2 id="icons-modal-title">
              {mode === 'add' ? 'Add Material Symbol' : 'Choose Material Symbol'}
            </h2>
            <p className="icons-modal-subtitle">
              Search Google Material Symbols and insert as an editable vector layer.
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close icons modal"
            onClick={onClose}
          >
            <EditorGlyph name="close" size={18} />
          </button>
        </div>

        <div className="icons-modal-toolbar">
          <label className="icons-modal-search">
            <EditorGlyph name="search" size={16} />
            <input
              ref={inputRef}
              type="search"
              placeholder="Search Material Symbols (e.g. rocket, heart, bolt, arrow)..."
              aria-label="Search Google Material Symbols"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </label>

          <div className="icons-modal-filters">
            <div className="segmented-pills" role="group" aria-label="Symbol style">
              {STYLES.map(option => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={style === option.id}
                  onClick={() => setStyle(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={'chip' + (filled ? ' current' : '')}
              aria-pressed={filled}
              onClick={() => setFilled(prev => !prev)}
            >
              {filled ? 'Filled' : 'Outline'}
            </button>
          </div>
        </div>

        <div className="icons-modal-status" aria-live="polite">
          <span>
            {loading
              ? 'Searching Google Material Symbols...'
              : `${results.length} shown${totalMatched > results.length ? ` of ${totalMatched} matches` : ''}`}
          </span>
        </div>

        <div className="icons-modal-grid">
          {results.length ? (
            results.map(name => (
              <IconTile
                key={`${style}:${filled}:${name}`}
                name={name}
                style={style}
                filled={filled}
                active={currentIconName === name}
                onPick={graphic => {
                  onSelect(graphic);
                  onClose();
                }}
              />
            ))
          ) : !loading ? (
            <div className="icons-modal-empty">
              <p>No Material Symbols matched "{query}".</p>
              <button
                type="button"
                className="chip"
                onClick={() => setQuery('')}
              >
                Reset search
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
