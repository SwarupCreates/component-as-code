import React, { useState } from 'react';
import { EditorGlyph } from './EditorIcons';
import {
  buildShapePreviewSvg,
  getShapeDefinition,
  resolveShapeType,
} from './shapes';
import type { LayerBase, Selection } from './types';

type LayerPanelProps = {
  fileName: string;
  layers: LayerBase[];
  selection: Selection;
  preview: boolean;
  onSelect: (selection: Selection) => void;
  onToggleVisibility: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onRenameLayer: (layerId: string, name: string) => void;
};

export function LayerPanel({
  fileName,
  layers,
  selection,
  preview,
  onSelect,
  onToggleVisibility,
  onDeleteLayer,
  onRenameLayer,
}: LayerPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  function commitRename(layer: LayerBase) {
    const trimmed = draftName.trim();
    onRenameLayer(layer.id, trimmed || layer.name);
    setEditingId(null);
  }

  return (
    <aside className="layer-panel" aria-label="Layers">
      <div className="panel-head">
        <h3>Layers</h3>
      </div>

      <div className="layer-list">
        <button
          type="button"
          className="layer-row root-row"
          aria-pressed={selection.type === 'root'}
          disabled={preview}
          onClick={() => onSelect({ type: 'root' })}
        >
          <EditorGlyph name="layers" size={16} />
          <span className="layer-name">{fileName}</span>
          <span className="layer-badge">Root</span>
        </button>

        {layers.map(layer => {
          const isSelected = selection.type === 'layer' && selection.id === layer.id;
          const isEditing = editingId === layer.id;
          return (
            <div
              key={layer.id}
              className={
                'layer-item' +
                (isSelected ? ' is-selected' : '') +
                (!layer.visible ? ' is-hidden' : '')
              }
            >
              <button
                type="button"
                className="layer-row child"
                aria-pressed={isSelected}
                disabled={preview}
                onClick={() => onSelect({ type: 'layer', id: layer.id })}
                onDoubleClick={() => {
                  if (preview) return;
                  setEditingId(layer.id);
                  setDraftName(layer.name);
                }}
              >
                {layer.kind === 'shape' ? (() => {
                  const preview = buildShapePreviewSvg(
                    getShapeDefinition(resolveShapeType(layer)),
                  );
                  return (
                    <svg
                      className="editor-svg-glyph layer-shape-thumb"
                      width={15}
                      height={15}
                      viewBox={preview.viewBox}
                      aria-hidden="true"
                    >
                      <path
                        d={preview.d}
                        fill={preview.isOpen ? 'none' : 'currentColor'}
                        fillOpacity={preview.isOpen ? undefined : 0.18}
                        stroke="currentColor"
                        strokeWidth={preview.isOpen ? 4 : 3}
                        fillRule={preview.fillRule}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  );
                })() : (
                  <EditorGlyph name="interests" size={15} />
                )}
                {isEditing ? (
                  <input
                    className="layer-rename-input"
                    value={draftName}
                    autoFocus
                    aria-label="Layer name"
                    onClick={e => e.stopPropagation()}
                    onChange={e => setDraftName(e.target.value)}
                    onBlur={() => commitRename(layer)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') commitRename(layer);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                  />
                ) : (
                  <span className="layer-name">{layer.name}</span>
                )}
              </button>

              <div className="layer-item-actions">
                <button
                  type="button"
                  className="layer-mini-btn"
                  disabled={preview}
                  aria-label={
                    (layer.visible ? 'Hide ' : 'Show ') + layer.name
                  }
                  aria-pressed={!layer.visible}
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                  onClick={() => onToggleVisibility(layer.id)}
                >
                  <EditorGlyph
                    name={layer.visible ? 'eye' : 'eyeOff'}
                    size={14}
                  />
                </button>
                <button
                  type="button"
                  className="layer-mini-btn danger"
                  disabled={preview}
                  aria-label={'Delete ' + layer.name}
                  title={'Delete ' + layer.name}
                  onClick={() => onDeleteLayer(layer.id)}
                >
                  <EditorGlyph name="delete" size={14} />
                </button>
              </div>
            </div>
          );
        })}

        {!layers.length && (
          <p className="layer-empty-hint">
            No layers yet. Add a Shape or search Google Material Symbols above.
          </p>
        )}
      </div>
    </aside>
  );
}
