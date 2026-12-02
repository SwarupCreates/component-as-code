import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { Icon } from '../components/Icon';
import {
  SHAPE_CATEGORIES,
  SHAPE_DEFINITIONS,
  buildShapePreviewSvg,
  type ShapeCategory,
  type ShapeDefinition,
} from './shapes';
import type { ShapeType } from './types';

type ShapeModalProps = {
  open: boolean;
  lastSelectedType?: ShapeType;
  onSelect: (shapeType: ShapeType) => void;
  onClose: () => void;
};

function ShapeTile({
  shape,
  active,
  onPick,
}: {
  shape: ShapeDefinition;
  active: boolean;
  onPick: (shapeType: ShapeType) => void;
}) {
  const preview = useMemo(() => buildShapePreviewSvg(shape), [shape]);

  return (
    <button
      type="button"
      className={'icon-modal-tile shape-modal-tile' + (active ? ' is-current' : '')}
      aria-pressed={active}
      aria-label={`Select shape ${shape.name}`}
      title={shape.name}
      onClick={() => onPick(shape.type)}
    >
      <span className="icon-modal-preview shape-modal-preview">
        <svg viewBox={preview.viewBox} className="shape-modal-svg" aria-hidden="true">
          <path
            d={preview.d}
            fill={preview.isOpen ? 'none' : 'currentColor'}
            fillOpacity={preview.isOpen ? undefined : 0.16}
            stroke="currentColor"
            strokeWidth={preview.isOpen ? 3.2 : 2.2}
            fillRule={preview.fillRule}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="icon-modal-name">{shape.name}</span>
    </button>
  );
}

export function ShapeModal({
  open,
  lastSelectedType,
  onSelect,
  onClose,
}: ShapeModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ShapeCategory>('all');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery('');
      setCategory('all');
      dialog.showModal();
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHAPE_DEFINITIONS.filter(def => {
      if (category !== 'all' && def.category !== category) return false;
      if (!q) return true;
      const haystack = `${def.name} ${def.category} ${def.keywords.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [category, query]);

  return (
    <dialog
      ref={dialogRef}
      className="icons-modal shape-modal"
      aria-labelledby="shape-modal-title"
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
            <h2 id="shape-modal-title">Add Shape</h2>
            <p className="icons-modal-subtitle">
              Choose a predefined geometric shape, polygon, line, or curve to insert as an editable vector layer.
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close shape modal"
            title="Close shape modal"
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
              placeholder="Search shapes (e.g. circle, star, arrow, arc)..."
              aria-label="Search shapes"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </label>

          <div className="icons-modal-filters">
            <AnimatedSegmentedControl<ShapeCategory | 'all'>
              ariaLabel="Shape category"
              className="shape-category-group"
              wrapSafe
              value={category}
              onChange={setCategory}
              options={SHAPE_CATEGORIES.map(option => ({
                value: option.id,
                label: <span>{option.label}</span>,
              }))}
            />
          </div>
        </div>

        <div className="icons-modal-status shape-modal-status" aria-live="polite">
          <span>
            {filtered.length} {filtered.length === 1 ? 'shape' : 'shapes'} shown
          </span>
        </div>

        <div className="icons-modal-grid shape-modal-grid">
          {filtered.length ? (
            filtered.map(def => (
              <ShapeTile
                key={def.type}
                shape={def}
                active={lastSelectedType === def.type}
                onPick={shapeType => {
                  onSelect(shapeType);
                  onClose();
                }}
              />
            ))
          ) : (
            <div className="icons-modal-empty">
              <p>No shapes matched "{query}".</p>
              <button
                type="button"
                className="chip"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
              >
                Reset filters
              </button>
            </div>
          )}
        </div>

        <div className="shape-modal-foot">
          <button type="button" className="chip" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
