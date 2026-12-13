import { MaterialLinearProgress } from '../components/MaterialProgress';
import { MaterialSelect } from '../components/MaterialSelect';
import outlinedSpecimen from './symbol-specimens/outlined.svg';
import roundedSpecimen from './symbol-specimens/rounded.svg';
import sharpSpecimen from './symbol-specimens/sharp.svg';
import React, { useEffect, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { Icon } from '../components/Icon';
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

const familySpecimens = { outlined: outlinedSpecimen, rounded: roundedSpecimen, sharp: sharpSpecimen };

function FamilySpecimen({ family }: { family: SymbolStyle }) {
  const style = { '--symbol-specimen': `url("${familySpecimens[family]}")` } as React.CSSProperties;
  return <span className="icons-family-preview" aria-hidden="true" style={style} />;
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
            title="Close icons modal"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="icons-modal-toolbar">
          <label className="icons-modal-search">
            <Icon name="search" size={16} />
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
              <MaterialSelect
                className="icons-fill-select"
                label="Fill style"
                value={filled ? 'filled' : 'outline'}
                onChange={next => setFilled(next === 'filled')}
                options={[{ value: "outline", label: "Outline" }, { value: "filled", label: "Filled" }]}
              />
            </label>
          </div>
        </div>

        <div className="icons-modal-status" aria-live="polite">
          <span>
            {loading
              ? <MaterialLinearProgress wavy label="Searching Google Material Symbols" />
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
