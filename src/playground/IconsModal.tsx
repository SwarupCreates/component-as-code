import React, { useEffect, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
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

const STYLES: { id: SymbolStyle; label: string; description: string }[] = [
  { id: 'outlined', label: 'Outlined', description: 'Crisp uniform stroke with subtle corner radius' },
  { id: 'rounded', label: 'Rounded', description: 'Softly rounded terminals and corners' },
  { id: 'sharp', label: 'Sharp', description: 'Crisp 90-degree corners with zero radius' },
];

function FamilySpecimen({ family }: { family: SymbolStyle }) {
  if (family === 'rounded') {
    return (
      <svg className="icons-family-preview" width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="14" height="14" rx="4.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7.5 10.2 9.4 12.1 13 8.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (family === 'sharp') {
    return (
      <svg className="icons-family-preview" width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="14" height="14" rx="0" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="miter" />
        <path d="M7.2 10.3 9.3 12.4 13.2 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter" />
      </svg>
    );
  }
  return (
    <svg className="icons-family-preview" width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M7.4 10.2 9.4 12.2 13 8.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="butt" strokeLinejoin="miter" />
    </svg>
  );
}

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
            <AnimatedSegmentedControl<SymbolStyle>
              ariaLabel="Symbol family"
              className="icons-family-group"
              value={style}
              onChange={setStyle}
              options={STYLES.map(option => ({
                value: option.id,
                className: 'icons-family-btn',
                ariaLabel: `${option.label} family`,
                title: option.description,
                label: (
                  <>
                    <FamilySpecimen family={option.id} />
                    <span>{option.label}</span>
                  </>
                ),
              }))}
            />
            <label className="icons-fill-field">
              <span className="visually-hidden">Fill style</span>
              <select
                className="icons-fill-select"
                aria-label="Fill style"
                value={filled ? 'filled' : 'outline'}
                onChange={e => setFilled(e.target.value === 'filled')}
              >
                <option value="outline">Outline</option>
                <option value="filled">Filled</option>
              </select>
            </label>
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
