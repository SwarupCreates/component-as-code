import React, { useRef, useState } from 'react';
import { EditorGlyph } from './EditorIcons';
import { parseInlineStyleString } from './svgToReact';
import {
  colorWithOpacity,
  resolveLayerProps,
  resolveRootProps,
  type ComponentState,
  type LayerBase,
  type LayerProps,
  type RootProps,
  type Selection,
  type SvgNode,
} from './types';

type HandleCorner = 'nw' | 'ne' | 'se' | 'sw';

type DragSession =
  | {
      kind: 'move-root';
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
    }
  | {
      kind: 'move-layer';
      layerId: string;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      rootRotation: number;
      rootScale: number;
    }
  | {
      kind: 'resize-layer';
      layerId: string;
      corner: HandleCorner;
      startClientX: number;
      startClientY: number;
      startWidth: number;
      startHeight: number;
      startX: number;
      startY: number;
      totalRotation: number;
      totalScale: number;
    };

type CanvasStageProps = {
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  previewStateIndex: number;
  preview: boolean;
  selection: Selection;
  over: boolean;
  selectedInPreview: boolean;
  onSelect: (selection: Selection) => void;
  onSelectState: (index: number) => void;
  onAddState: () => void;
  onDeleteState: (stateId: string) => void;
  onMoveRoot: (patch: Partial<RootProps>) => void;
  onTransformLayer: (layerId: string, patch: Partial<LayerProps>) => void;
  onPreviewPointerEnter: (isTouch: boolean) => void;
  onPreviewPointerLeave: () => void;
  onPreviewFocus: () => void;
  onPreviewBlur: () => void;
  onPreviewToggleSelected: () => void;
};

function parseViewBoxSize(viewBox: string): { w: number; h: number } {
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  return {
    w: parts[2] > 0 ? parts[2] : 24,
    h: parts[3] > 0 ? parts[3] : 24,
  };
}

function renderGraphicNodes(
  nodes: SvgNode[],
  overrideColors?: { fill: string; stroke: string; strokeWidth: number },
): React.ReactNode {
  const shapeTags = new Set([
    'path',
    'circle',
    'rect',
    'ellipse',
    'polygon',
    'polyline',
    'line',
  ]);
  return nodes.map((node, index) => {
    const reactProps: Record<string, unknown> = { key: index };
    for (const [k, v] of Object.entries(node.attrs)) {
      if (k === 'style') {
        reactProps.style = parseInlineStyleString(v);
      } else {
        reactProps[k] = v;
      }
    }
    if (overrideColors && shapeTags.has(node.tag)) {
      reactProps.fill = overrideColors.fill;
      reactProps.stroke = overrideColors.stroke;
      reactProps.strokeWidth = overrideColors.strokeWidth;
    }
    const children = node.children.length
      ? renderGraphicNodes(node.children, overrideColors)
      : undefined;
    return React.createElement(node.tag, reactProps, children);
  });
}

function ComponentComposition({
  layers,
  states,
  stateIndex,
  interactive = false,
  selectedLayerId,
  rootSelected = false,
  onPointerDownRoot,
  onPointerDownLayer,
  onPointerDownHandle,
}: {
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  interactive?: boolean;
  selectedLayerId?: string | null;
  rootSelected?: boolean;
  onPointerDownRoot?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerDownLayer?: (layerId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerDownHandle?: (
    layerId: string,
    corner: HandleCorner,
    e: React.PointerEvent<HTMLSpanElement>,
  ) => void;
}) {
  const root = resolveRootProps(states, stateIndex);
  const visibleLayers = layers.filter(l => l.visible);

  // Compute component root bounding box across visible layers when root is selected.
  let minX = -74;
  let maxX = 74;
  let minY = -67;
  let maxY = 67;
  if (visibleLayers.length) {
    minX = Infinity;
    maxX = -Infinity;
    minY = Infinity;
    maxY = -Infinity;
    for (const l of visibleLayers) {
      const p = resolveLayerProps(states, stateIndex, l.id);
      const halfW = (p.width * p.scale) / 2;
      const halfH = (p.height * p.scale) / 2;
      minX = Math.min(minX, p.x - halfW);
      maxX = Math.max(maxX, p.x + halfW);
      minY = Math.min(minY, p.y - halfH);
      maxY = Math.max(maxY, p.y + halfH);
    }
  }
  const rootBoxWidth = Math.max(40, maxX - minX);
  const rootBoxHeight = Math.max(40, maxY - minY);
  const rootCenterX = (minX + maxX) / 2;
  const rootCenterY = (minY + maxY) / 2;

  return (
    <div
      className={'composition-root' + (interactive ? ' is-design' : '')}
      style={{
        transform: `translate(${root.x}px, ${-root.y}px) rotate(${root.rotation}deg) scale(${root.scale})`,
      }}
      onPointerDown={interactive ? onPointerDownRoot : undefined}
    >
      {interactive && rootSelected && (
        <div
          className="root-selection-box"
          aria-hidden="true"
          style={{
            width: `${rootBoxWidth + 14}px`,
            height: `${rootBoxHeight + 14}px`,
            marginLeft: `${-(rootBoxWidth + 14) / 2}px`,
            marginTop: `${-(rootBoxHeight + 14) / 2}px`,
            transform: `translate(${rootCenterX}px, ${-rootCenterY}px)`,
          }}
          onPointerDown={onPointerDownRoot}
        />
      )}

      {visibleLayers.map(layer => {
        const props = resolveLayerProps(states, stateIndex, layer.id);
        const isSelected = interactive && selectedLayerId === layer.id;
        const fillColor = colorWithOpacity(props.fill, props.fillOpacity);
        const strokeColor = colorWithOpacity(props.stroke, props.strokeOpacity);

        let svgStrokeWidth = 0;
        if (layer.kind === 'icon' && layer.graphic && props.strokeWidth > 0) {
          const vb = parseViewBoxSize(layer.graphic.viewBox);
          const avgRender = Math.max(1, (props.width + props.height) / 2);
          svgStrokeWidth = (props.strokeWidth * Math.max(vb.w, vb.h)) / avgRender;
        }

        return (
          <div
            key={layer.id}
            className={
              'canvas-layer' +
              (layer.kind === 'shape' ? ' is-shape' : ' is-icon') +
              (isSelected ? ' is-selected' : '')
            }
            style={{
              width: `${props.width}px`,
              height: `${props.height}px`,
              marginLeft: `${-props.width / 2}px`,
              marginTop: `${-props.height / 2}px`,
              transform: `translate(${props.x}px, ${-props.y}px) rotate(${props.rotation}deg) scale(${props.scale})`,
            }}
            onPointerDown={
              interactive && onPointerDownLayer
                ? e => onPointerDownLayer(layer.id, e)
                : undefined
            }
          >
            {layer.kind === 'shape' ? (
              <div
                className="shape-surface"
                style={{
                  backgroundColor: fillColor,
                  borderRadius: `${props.cornerRadius}px`,
                  border:
                    props.strokeWidth > 0
                      ? `${props.strokeWidth}px solid ${strokeColor}`
                      : 'none',
                }}
              />
            ) : layer.graphic ? (
              <svg
                className="icon-surface"
                viewBox={layer.graphic.viewBox}
                aria-hidden="true"
              >
                {layer.graphic.nodes?.length
                  ? renderGraphicNodes(
                      layer.graphic.nodes,
                      layer.graphic.preserveColors
                        ? undefined
                        : {
                            fill: fillColor,
                            stroke: props.strokeWidth > 0 ? strokeColor : 'none',
                            strokeWidth: svgStrokeWidth,
                          },
                    )
                  : layer.graphic.paths.map((d, i) => (
                      <path
                        key={i}
                        d={d}
                        fill={fillColor}
                        stroke={props.strokeWidth > 0 ? strokeColor : 'none'}
                        strokeWidth={svgStrokeWidth}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    ))}
              </svg>
            ) : null}

            {isSelected && (
              <span className="handles" aria-hidden="true">
                {(['nw', 'ne', 'se', 'sw'] as HandleCorner[]).map(corner => (
                  <span
                    key={corner}
                    className={'handle handle-' + corner}
                    onPointerDown={
                      onPointerDownHandle
                        ? e => onPointerDownHandle(layer.id, corner, e)
                        : undefined
                    }
                  />
                ))}
              </span>
            )}
          </div>
        );
      })}

      {interactive && rootSelected && (
        <div
          className="root-selection-tag-anchor"
          aria-hidden="true"
          style={{
            width: `${rootBoxWidth + 14}px`,
            height: `${rootBoxHeight + 14}px`,
            marginLeft: `${-(rootBoxWidth + 14) / 2}px`,
            marginTop: `${-(rootBoxHeight + 14) / 2}px`,
            transform: `translate(${rootCenterX}px, ${-rootCenterY}px)`,
          }}
        >
          <span
            className="root-selection-tag"
            title="Drag to move Component root"
            onPointerDown={onPointerDownRoot}
          >
            Component
          </span>
        </div>
      )}
    </div>
  );
}

function snapCoordinate(
  raw: number,
  candidates: number[],
  threshold = 5,
): { value: number; snappedTo: number | null } {
  let bestTarget: number | null = null;
  let bestDist = threshold + 1;
  for (const c of candidates) {
    const dist = Math.abs(raw - c);
    if (dist <= threshold && dist < bestDist) {
      bestDist = dist;
      bestTarget = c;
    }
  }
  if (bestTarget !== null) {
    return { value: bestTarget, snappedTo: bestTarget };
  }
  return { value: Math.round(raw), snappedTo: null };
}

export function CanvasStage({
  layers,
  states,
  stateIndex,
  previewStateIndex,
  preview,
  selection,
  over: _over,
  selectedInPreview,
  onSelect,
  onSelectState,
  onAddState,
  onDeleteState,
  onMoveRoot,
  onTransformLayer,
  onPreviewPointerEnter,
  onPreviewPointerLeave,
  onPreviewFocus,
  onPreviewBlur,
  onPreviewToggleSelected,
}: CanvasStageProps) {
  const dragRef = useRef<DragSession | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [dragging, setDragging] = useState(false);

  const activeState = states[stateIndex] ?? states[0];
  const liveState = states[previewStateIndex] ?? states[0];
  const rootProps = resolveRootProps(states, stateIndex);
  const selectedLayerProps =
    selection.type === 'layer'
      ? resolveLayerProps(states, stateIndex, selection.id)
      : null;

  const activeCoords = selectedLayerProps
    ? { x: selectedLayerProps.x, y: selectedLayerProps.y }
    : { x: rootProps.x, y: rootProps.y };

  function handlePointerDownRoot(e: React.PointerEvent<HTMLDivElement>) {
    if (preview) return;
    e.stopPropagation();
    onSelect({ type: 'root' });
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'move-root',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: rootProps.x,
      startY: rootProps.y,
    };
    setDragging(true);
  }

  function handlePointerDownLayer(layerId: string, e: React.PointerEvent<HTMLDivElement>) {
    if (preview) return;
    e.stopPropagation();
    onSelect({ type: 'layer', id: layerId });
    const layerProps = resolveLayerProps(states, stateIndex, layerId);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'move-layer',
      layerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layerProps.x,
      startY: layerProps.y,
      rootRotation: rootProps.rotation,
      rootScale: rootProps.scale || 1,
    };
    setDragging(true);
  }

  function handlePointerDownHandle(
    layerId: string,
    corner: HandleCorner,
    e: React.PointerEvent<HTMLSpanElement>,
  ) {
    if (preview) return;
    e.stopPropagation();
    onSelect({ type: 'layer', id: layerId });
    const layerProps = resolveLayerProps(states, stateIndex, layerId);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'resize-layer',
      layerId,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWidth: layerProps.width,
      startHeight: layerProps.height,
      startX: layerProps.x,
      startY: layerProps.y,
      totalRotation: rootProps.rotation + layerProps.rotation,
      totalScale: (rootProps.scale || 1) * (layerProps.scale || 1),
    };
    setDragging(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const session = dragRef.current;
    if (!session || preview) return;
    const dxScreen = e.clientX - session.startClientX;
    const dyScreen = e.clientY - session.startClientY;

    if (session.kind === 'move-root') {
      let rawX = session.startX + dxScreen;
      let rawY = session.startY - dyScreen;
      if (e.shiftKey) {
        if (Math.abs(dxScreen) >= Math.abs(dyScreen)) rawY = session.startY;
        else rawX = session.startX;
      }
      if (e.altKey) {
        setSnapGuides({ x: null, y: null });
        onMoveRoot({ x: Math.round(rawX), y: Math.round(rawY) });
      } else {
        const sx = snapCoordinate(rawX, [0]);
        const sy = snapCoordinate(rawY, [0]);
        setSnapGuides({ x: sx.snappedTo, y: sy.snappedTo });
        onMoveRoot({ x: sx.value, y: sy.value });
      }
      return;
    }

    if (session.kind === 'move-layer') {
      const rad = (session.rootRotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const localDx = (dxScreen * cos + dyScreen * sin) / session.rootScale;
      const localDy = (-dxScreen * sin + dyScreen * cos) / session.rootScale;

      let rawX = session.startX + localDx;
      let rawY = session.startY - localDy;

      if (e.shiftKey) {
        if (Math.abs(localDx) >= Math.abs(localDy)) rawY = session.startY;
        else rawX = session.startX;
      }

      if (e.altKey) {
        setSnapGuides({ x: null, y: null });
        onTransformLayer(session.layerId, {
          x: Math.round(rawX),
          y: Math.round(rawY),
        });
      } else {
        const siblingXs = [0];
        const siblingYs = [0];
        for (const l of layers) {
          if (l.id !== session.layerId && l.visible) {
            const sp = resolveLayerProps(states, stateIndex, l.id);
            siblingXs.push(sp.x);
            siblingYs.push(sp.y);
          }
        }
        const sx = snapCoordinate(rawX, siblingXs);
        const sy = snapCoordinate(rawY, siblingYs);
        setSnapGuides({ x: sx.snappedTo, y: sy.snappedTo });
        onTransformLayer(session.layerId, { x: sx.value, y: sy.value });
      }
      return;
    }

    if (session.kind === 'resize-layer') {
      const rad = (session.totalRotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const ldx = (dxScreen * cos + dyScreen * sin) / session.totalScale;
      const ldy = (-dxScreen * sin + dyScreen * cos) / session.totalScale;

      const signX = session.corner === 'ne' || session.corner === 'se' ? 1 : -1;
      const signY = session.corner === 'sw' || session.corner === 'se' ? 1 : -1;

      const multiplier = e.altKey ? 2 : 1;
      let nextW = Math.max(16, Math.round(session.startWidth + signX * ldx * multiplier));
      let nextH = Math.max(16, Math.round(session.startHeight + signY * ldy * multiplier));

      if (e.shiftKey) {
        const ratio = session.startWidth / Math.max(1, session.startHeight);
        if (Math.abs(ldx) >= Math.abs(ldy)) {
          nextH = Math.max(16, Math.round(nextW / ratio));
        } else {
          nextW = Math.max(16, Math.round(nextH * ratio));
        }
      }

      if (e.altKey) {
        onTransformLayer(session.layerId, { width: nextW, height: nextH });
      } else {
        const dw = nextW - session.startWidth;
        const dh = nextH - session.startHeight;
        // Shift center by half the size delta along the dragged corner direction.
        const localShiftX = (signX * dw) / 2;
        const localShiftY = (signY * dh) / 2;
        const layerOnlyRot = session.totalRotation - rootProps.rotation;
        const lRad = (layerOnlyRot * Math.PI) / 180;
        const pCssDx = localShiftX * Math.cos(lRad) - localShiftY * Math.sin(lRad);
        const pCssDy = localShiftX * Math.sin(lRad) + localShiftY * Math.cos(lRad);
        onTransformLayer(session.layerId, {
          width: nextW,
          height: nextH,
          x: Math.round(session.startX + pCssDx),
          y: Math.round(session.startY - pCssDy),
        });
      }
    }
  }

  function endDrag() {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    setSnapGuides({ x: null, y: null });
  }

  return (
    <div className="workspace">
      <div
        className={'artboard' + (dragging ? ' is-dragging' : '')}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerDown={e => {
          if (preview) return;
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasBg === 'true') {
            onSelect({ type: 'root' });
          }
        }}
      >
        {/* Cartesian coordinate axes centered at (0, 0) */}
        <div className="cartesian-overlay" data-canvas-bg="true" aria-hidden="true">
          <span className="axis-line axis-x" />
          <span className="axis-line axis-y" />
          <span className="origin-dot" />
          <span className="axis-tag axis-tag-pos-y">+Y</span>
          <span className="axis-tag axis-tag-neg-y">-Y</span>
          <span className="axis-tag axis-tag-neg-x">-X</span>
          <span className="axis-tag axis-tag-pos-x">+X</span>
          <span className="origin-label">(0, 0)</span>
        </div>

        {/* Snap guide highlights */}
        {!preview && snapGuides.x !== null && (
          <span
            className="snap-guide snap-guide-x"
            aria-hidden="true"
            style={{ transform: `translateX(${rootProps.x + snapGuides.x * (rootProps.scale || 1)}px)` }}
          />
        )}
        {!preview && snapGuides.y !== null && (
          <span
            className="snap-guide snap-guide-y"
            aria-hidden="true"
            style={{ transform: `translateY(${-rootProps.y - snapGuides.y * (rootProps.scale || 1)}px)` }}
          />
        )}

        <div className="canvas-hud">
          <span className="canvas-label">
            {preview ? `Live preview · ${liveState.name}` : activeState.name}
          </span>
          {!preview && (
            <span className="coord-pill" aria-live="polite">
              X: {activeCoords.x} · Y: {activeCoords.y}
            </span>
          )}
        </div>

        {preview ? (
          <button
            type="button"
            className="preview-hit"
            aria-label="Interact with component preview"
            aria-pressed={selectedInPreview}
            onPointerEnter={e => onPreviewPointerEnter(e.pointerType === 'touch')}
            onPointerLeave={onPreviewPointerLeave}
            onFocus={onPreviewFocus}
            onBlur={onPreviewBlur}
            onClick={onPreviewToggleSelected}
          >
            <ComponentComposition
              layers={layers}
              states={states}
              stateIndex={previewStateIndex}
            />
          </button>
        ) : (
          <ComponentComposition
            layers={layers}
            states={states}
            stateIndex={stateIndex}
            interactive
            selectedLayerId={selection.type === 'layer' ? selection.id : null}
            rootSelected={selection.type === 'root'}
            onPointerDownRoot={handlePointerDownRoot}
            onPointerDownLayer={handlePointerDownLayer}
            onPointerDownHandle={handlePointerDownHandle}
          />
        )}
      </div>

      <div className="state-strip" role="group" aria-label="Component states">
        {states.map((item, i) => (
          <div key={item.id} className="state-pill-wrap">
            <button
              type="button"
              className="state-option"
              aria-pressed={preview ? i === previewStateIndex : i === stateIndex}
              disabled={preview}
              onClick={() => onSelectState(i)}
            >
              <span className="state-mini" aria-hidden="true">
                <span className="state-mini-scale">
                  <ComponentComposition
                    layers={layers}
                    states={states}
                    stateIndex={i}
                  />
                </span>
              </span>
              <span>{item.name}</span>
            </button>
            {!item.isBase && states.length > 1 && !preview && (
              <button
                type="button"
                className="state-delete-btn"
                aria-label={`Delete ${item.name} state`}
                title={`Delete ${item.name}`}
                onClick={() => onDeleteState(item.id)}
              >
                <EditorGlyph name="close" size={11} />
              </button>
            )}
          </div>
        ))}

        <button
          type="button"
          className="state-add-btn"
          disabled={preview}
          title="Add new component state"
          onClick={onAddState}
        >
          <EditorGlyph name="add" size={16} />
          <span>Add state</span>
        </button>
      </div>
    </div>
  );
}
