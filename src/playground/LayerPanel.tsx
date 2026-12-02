import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import {
  canReparentLayer,
  getGroupChildren,
  getLayerMap,
  getRootLayers,
} from './hierarchy';
import { selectRangeInList, toggleLayerInSelection } from './selection';
import {
  buildShapePreviewSvg,
  getShapeDefinition,
  resolveShapeType,
} from './shapes';
import {
  getSelectedLayerIds,
  isImportedSvgGraphic,
  isLayerSelected,
  singleLayerSelection,
  type LayerBase,
  type Selection,
} from './types';

type DropTargetState = {
  targetId: string;
  position: 'before' | 'inside' | 'after';
} | null;

type LayerPanelProps = {
  fileName: string;
  layers: LayerBase[];
  selection: Selection;
  preview: boolean;
  onSelect: (selection: Selection) => void;
  onToggleVisibility: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onGroupSelection: () => void;
  onUngroupSelection: () => void;
  onReparentLayer: (layerId: string, nextParentId?: string, insertIndex?: number) => void;
};

type FlattenedTreeRow = {
  layer: LayerBase;
  depth: number;
  siblingIndex: number;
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
  onGroupSelection,
  onUngroupSelection,
  onReparentLayer,
}: LayerPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Record<string, boolean>>({});
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetState>(null);

  const layerMap = useMemo(() => getLayerMap(layers), [layers]);
  const selectedIds = getSelectedLayerIds(selection);
  const canGroup = selectedIds.length >= 1;
  const canUngroup = selectedIds.some(id => layerMap.get(id)?.kind === 'group');

  const visibleRows = useMemo(() => {
    const rows: FlattenedTreeRow[] = [];
    const seen = new Set<string>();
    const walk = (list: LayerBase[], depth: number) => {
      list.forEach((layer, idx) => {
        if (seen.has(layer.id)) return;
        seen.add(layer.id);
        rows.push({ layer, depth, siblingIndex: idx });
        if (layer.kind === 'group' && !collapsedGroupIds[layer.id]) {
          walk(getGroupChildren(layers, layer.id), depth + 1);
        }
      });
    };
    walk(getRootLayers(layers), 0);
    return rows;
  }, [layers, collapsedGroupIds]);

  const visibleRowOrderIds = useMemo(
    () => visibleRows.map(r => r.layer.id),
    [visibleRows],
  );

  function commitRename(layer: LayerBase) {
    const trimmed = draftName.trim();
    onRenameLayer(layer.id, trimmed || layer.name);
    setEditingId(null);
  }

  function toggleGroupCollapse(groupId: string, e: React.MouseEvent) {
    e.stopPropagation();
    setCollapsedGroupIds(prev => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  }

  function handleRowClick(layerId: string, e: React.MouseEvent) {
    if (preview) return;
    if (e.shiftKey) {
      onSelect(selectRangeInList(visibleRowOrderIds, selection, layerId));
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      onSelect(toggleLayerInSelection(selection, layerId));
      return;
    }
    onSelect(singleLayerSelection(layerId));
  }

  function resolveDropIntent(
    e: React.DragEvent<HTMLDivElement>,
    targetLayer: LayerBase,
  ): 'before' | 'inside' | 'after' {
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    if (targetLayer.kind === 'group') {
      if (relY < rect.height * 0.25) return 'before';
      if (relY > rect.height * 0.75) return 'after';
      return 'inside';
    }
    return relY < rect.height * 0.5 ? 'before' : 'after';
  }

  function handleDropOnRow(
    e: React.DragEvent<HTMLDivElement>,
    targetRow: FlattenedTreeRow,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggedId || e.dataTransfer.getData('text/plain');
    setDraggedId(null);
    setDropTarget(null);
    if (!sourceId || preview) return;

    const intent = resolveDropIntent(e, targetRow.layer);
    if (intent === 'inside' && targetRow.layer.kind === 'group') {
      if (!canReparentLayer(layers, sourceId, targetRow.layer.id)) return;
      onReparentLayer(sourceId, targetRow.layer.id);
      setCollapsedGroupIds(prev => ({ ...prev, [targetRow.layer.id]: false }));
      return;
    }

    const nextParentId = targetRow.layer.parentId;
    if (!canReparentLayer(layers, sourceId, nextParentId)) return;
    const rawIdx = intent === 'before' ? targetRow.siblingIndex : targetRow.siblingIndex + 1;
    onReparentLayer(sourceId, nextParentId, rawIdx);
  }

  return (
    <aside className="layer-panel" aria-label="Layers">
      <div className="panel-head">
        <h3>Layers</h3>
        {!preview && (
          <div className="panel-head-actions">
            <button
              type="button"
              className="layer-mini-btn"
              disabled={!canGroup}
              aria-label="Group selection"
              title="Group selection (Ctrl+G)"
              onClick={onGroupSelection}
            >
              <Icon name="group" size={14} />
            </button>
            <button
              type="button"
              className="layer-mini-btn"
              disabled={!canUngroup}
              aria-label="Ungroup selection"
              title="Ungroup (Ctrl+Shift+G)"
              onClick={onUngroupSelection}
            >
              <Icon name="ungroup" size={14} />
            </button>
          </div>
        )}
      </div>

      <div
        className="layer-list"
        onDragOver={e => {
          if (draggedId) e.preventDefault();
        }}
        onDrop={e => {
          if (!draggedId || preview) return;
          e.preventDefault();
          const sourceId = draggedId;
          setDraggedId(null);
          setDropTarget(null);
          if (canReparentLayer(layers, sourceId, undefined)) {
            onReparentLayer(sourceId, undefined);
          }
        }}
      >
        <button
          type="button"
          className="layer-row root-row"
          aria-pressed={selection.type === 'root'}
          disabled={preview}
          onClick={() => onSelect({ type: 'root' })}
        >
          <Icon name="layers" size={16} />
          <span className="layer-name">{fileName}</span>
          <span className="layer-badge">Root</span>
        </button>

        {visibleRows.map(row => {
          const { layer, depth } = row;
          const isSelected = isLayerSelected(selection, layer.id);
          const isEditing = editingId === layer.id;
          const isGroup = layer.kind === 'group';
          const isCollapsed = Boolean(collapsedGroupIds[layer.id]);
          const dropClass =
            dropTarget?.targetId === layer.id ? ` drop-${dropTarget.position}` : '';

          return (
            <div
              key={layer.id}
              data-layer-id={layer.id}
              data-layer-kind={layer.kind}
              data-depth={depth}
              className={
                'layer-item' +
                (isGroup ? ' is-group' : '') +
                (isSelected ? ' is-selected' : '') +
                (!layer.visible ? ' is-hidden' : '') +
                dropClass
              }
              draggable={!preview && !isEditing}
              onDragStart={e => {
                if (preview || isEditing) return;
                setDraggedId(layer.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', layer.id);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDropTarget(null);
              }}
              onDragOver={e => {
                if (!draggedId || draggedId === layer.id) return;
                const intent = resolveDropIntent(e, layer);
                const nextParent = intent === 'inside' ? layer.id : layer.parentId;
                if (!canReparentLayer(layers, draggedId, nextParent)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDropTarget({ targetId: layer.id, position: intent });
              }}
              onDrop={e => handleDropOnRow(e, row)}
            >
              <div
                className="layer-row-indent"
                style={{ paddingLeft: `${0.42 + depth * 0.85}rem` }}
              >
                {isGroup ? (
                  <button
                    type="button"
                    className="layer-expand-btn"
                    aria-label={isCollapsed ? `Expand ${layer.name}` : `Collapse ${layer.name}`}
                    aria-expanded={!isCollapsed}
                    onClick={e => toggleGroupCollapse(layer.id, e)}
                  >
                    <Icon name={isCollapsed ? 'chevronRight' : 'chevronDown'} size={13} />
                  </button>
                ) : (
                  <span className="layer-expand-spacer" aria-hidden="true" />
                )}

                <button
                  type="button"
                  className="layer-row child"
                  aria-pressed={isSelected}
                  disabled={preview}
                  onClick={e => handleRowClick(layer.id, e)}
                  onDoubleClick={() => {
                    if (preview) return;
                    setEditingId(layer.id);
                    setDraftName(layer.name);
                  }}
                >
                  {isGroup ? (
                    <Icon name="folder" size={15} />
                  ) : layer.kind === 'shape' ? (() => {
                    const previewSvg = buildShapePreviewSvg(
                      getShapeDefinition(resolveShapeType(layer)),
                    );
                    return (
                      <svg
                        className="editor-svg-glyph layer-shape-thumb"
                        width={15}
                        height={15}
                        viewBox={previewSvg.viewBox}
                        aria-hidden="true"
                      >
                        <path
                          d={previewSvg.d}
                          fill={previewSvg.isOpen ? 'none' : 'currentColor'}
                          fillOpacity={previewSvg.isOpen ? undefined : 0.18}
                          stroke="currentColor"
                          strokeWidth={previewSvg.isOpen ? 4 : 3}
                          fillRule={previewSvg.fillRule}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    );
                  })() : layer.kind === 'path' ? <Icon name="pen" size={15} /> : (
                    <Icon
                      name={isImportedSvgGraphic(layer.graphic) ? 'code' : 'interests'}
                      size={15}
                    />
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
              </div>

              <div className="layer-item-actions">
                <button
                  type="button"
                  className="layer-mini-btn"
                  disabled={preview}
                  aria-label={(layer.visible ? 'Hide ' : 'Show ') + layer.name}
                  aria-pressed={!layer.visible}
                  title={layer.visible ? 'Hide layer' : 'Show layer'}
                  onClick={() => onToggleVisibility(layer.id)}
                >
                  <Icon name={layer.visible ? 'eye' : 'eyeOff'} size={14} />
                </button>
                <button
                  type="button"
                  className="layer-mini-btn danger"
                  disabled={preview}
                  aria-label={'Delete ' + layer.name}
                  title={'Delete ' + layer.name}
                  onClick={() => onDeleteLayer(layer.id)}
                >
                  <Icon name="delete" size={14} />
                </button>
              </div>
            </div>
          );
        })}

        {!layers.length && (
          <p className="layer-empty-hint">
            No layers yet. Use the toolbar below to draw a Shape, browse Material Symbols, or import an SVG.
          </p>
        )}
      </div>
    </aside>
  );
}
