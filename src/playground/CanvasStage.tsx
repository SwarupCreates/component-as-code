import React, { useEffect, useId, useRef, useState } from 'react';
import { m } from 'motion/react';
import { shapeEnterSpring, useLayoutMotion } from '../motion';
import { componentTransitions, computeStageBounds, graphicStroke, transformStyle } from './composition';
import { EditorGlyph } from './EditorIcons';
import { LiveAnimatedComposition } from './LiveAnimatedComposition';
import { renderGraphicNodes } from './renderGraphicNodes';
import {
  buildShapeSvgPath,
  isBoxShape,
  resolveEffectiveCornerRadius,
  resolveShapeLayerProps,
  resolveShapeType,
} from './shapes';
import { resolveStateInteractions, type ActiveTransition, type useStateInteractionMachine } from './useStateMachine';
import {
  colorWithOpacity,
  resolveLayerProps,
  resolveRootProps,
  type ComponentState,
  type LayerBase,
  type LayerProps,
  type MotionEngine,
  type RootProps,
  type Selection,
  type StateNameValidation,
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
  selectedInPreview: boolean;
  motionEngine: MotionEngine;
  activeTransition: ActiveTransition;
  previewHandlers: ReturnType<typeof useStateInteractionMachine>['handlers'];
  enteringLayerIds?: string[];
  onLayerEnterComplete?: (layerId: string) => void;
  onSelect: (selection: Selection) => void;
  onSelectState: (index: number) => void;
  onEditStatePrototype: (index: number) => void;
  onAddState: () => void;
  onRenameState: (stateId: string, name: string) => StateNameValidation;
  onDeleteState: (stateId: string) => void;
  onMoveRoot: (patch: Partial<RootProps>) => void;
  onTransformLayer: (layerId: string, patch: Partial<LayerProps>) => void;
};

export function ComponentComposition({
  layers,
  states,
  stateIndex,
  interactive = false,
  selectedLayerId,
  rootSelected = false,
  onPointerDownRoot,
  onPointerDownLayer,
  onPointerDownHandle,
  enteringLayerIds,
  onLayerEnterComplete,
}: {
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  interactive?: boolean;
  selectedLayerId?: string | null;
  rootSelected?: boolean;
  enteringLayerIds?: string[];
  onLayerEnterComplete?: (layerId: string) => void;
  onPointerDownRoot?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerDownLayer?: (layerId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerDownHandle?: (
    layerId: string,
    corner: HandleCorner,
    e: React.PointerEvent<HTMLSpanElement>,
  ) => void;
}) {
  const root = resolveRootProps(states, stateIndex);
  const instance = useId();
  const allowMotion = useLayoutMotion();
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
        transform: transformStyle(root),
      }}
      onPointerDown={interactive ? onPointerDownRoot : undefined}
    >
      {interactive && rootSelected && visibleLayers.length > 0 && (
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
        const props = resolveShapeLayerProps(states, stateIndex, layer);
        const shapeType = resolveShapeType(layer);
        const isSelected = interactive && selectedLayerId === layer.id;
        const fillColor = colorWithOpacity(props.fill, props.fillOpacity);
        const strokeColor = colorWithOpacity(props.stroke, props.strokeOpacity);

        let svgStrokeWidth = 0;
        if (layer.kind === 'icon' && layer.graphic && props.strokeWidth > 0) {
          svgStrokeWidth = graphicStroke(layer.graphic.viewBox, props.width, props.height, props.strokeWidth);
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
              transform: transformStyle(props),
            }}
            onPointerDown={
              interactive && onPointerDownLayer
                ? e => onPointerDownLayer(layer.id, e)
                : undefined
            }
          >
            {layer.kind === 'shape' ? (() => {
              const shapeSurface = isBoxShape(shapeType) ? (
                <div
                  className="shape-surface"
                  style={{
                    backgroundColor: fillColor,
                    borderRadius: `${resolveEffectiveCornerRadius(shapeType, props)}px`,
                    border:
                      props.strokeWidth > 0
                        ? `${props.strokeWidth}px solid ${strokeColor}`
                        : 'none',
                  }}
                />
              ) : (() => {
                const geom = buildShapeSvgPath(shapeType, props);
                return (
                  <svg
                    className={
                      'shape-surface shape-vector-surface' +
                      (geom.isOpen ? ' is-open-path' : '')
                    }
                    viewBox={geom.viewBox}
                    style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
                    aria-hidden="true"
                  >
                    <path
                      d={geom.d}
                      fill={geom.isOpen ? 'none' : fillColor}
                      stroke={geom.isOpen || props.strokeWidth > 0 ? strokeColor : 'none'}
                      strokeWidth={geom.isOpen ? Math.max(1, props.strokeWidth) : props.strokeWidth}
                      fillRule={geom.fillRule}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                );
              })();
              if (!interactive || !allowMotion) {
                return <div className="shape-insert-wrap">{shapeSurface}</div>;
              }
              const isEntering = Boolean(enteringLayerIds?.includes(layer.id));
              return (
                <m.div
                  className="shape-insert-wrap"
                  initial={isEntering ? { scale: 0.24, opacity: 0.35 } : false}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={isEntering ? shapeEnterSpring : { duration: 0 }}
                  onAnimationComplete={isEntering ? () => onLayerEnterComplete?.(layer.id) : undefined}
                >
                  {shapeSurface}
                </m.div>
              );
            })() : layer.graphic ? (
              <svg
                className="icon-surface"
                viewBox={layer.graphic.viewBox}
                preserveAspectRatio={layer.graphic.preserveAspectRatio}
                aria-hidden="true"
              >
                {layer.graphic.nodes?.length
                  ? renderGraphicNodes(
                      layer.graphic.nodes,
                      `${instance}-${layer.id}-`,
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

      {interactive && rootSelected && visibleLayers.length > 0 && (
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
  selectedInPreview,
  motionEngine,
  activeTransition,
  previewHandlers,
  enteringLayerIds,
  onLayerEnterComplete,
  onSelect,
  onSelectState,
  onEditStatePrototype,
  onAddState,
  onRenameState,
  onDeleteState,
  onMoveRoot,
  onTransformLayer,
}: CanvasStageProps) {
  const artboardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const endDragRafRef = useRef<number | null>(null);
  const stateButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [editingStateId, setEditingStateId] = useState<string | null>(null);
  const [draftStateName, setDraftStateName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [dockFeedback, setDockFeedback] = useState<string | null>(null);
  const [contextMenuStateId, setContextMenuStateId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  useEffect(() => {
    if (preview) {
      setEditingStateId(null);
      setRenameError(null);
      setContextMenuStateId(null);
      setDockFeedback(null);
    }
  }, [preview]);

  useEffect(() => {
    if (editingStateId && !states.some(s => s.id === editingStateId)) {
      setEditingStateId(null);
      setRenameError(null);
    }
  }, [editingStateId, states]);

  useEffect(() => {
    if (!editingStateId) return;
    const raf = requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
  }, [editingStateId]);

  useEffect(() => {
    if (!dockFeedback) return;
    const timer = window.setTimeout(() => setDockFeedback(null), 3500);
    return () => window.clearTimeout(timer);
  }, [dockFeedback]);

  useEffect(() => {
    if (!contextMenuStateId) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && contextMenuRef.current && !contextMenuRef.current.contains(target)) {
        setContextMenuStateId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setContextMenuStateId(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenuStateId]);

  function beginRenameState(item: ComponentState) {
    if (preview) return;
    setContextMenuStateId(null);
    setDockFeedback(null);
    setRenameError(null);
    setEditingStateId(item.id);
    setDraftStateName(item.name);
  }

  function cancelStateRename(stateId: string) {
    setEditingStateId(null);
    setRenameError(null);
    requestAnimationFrame(() => stateButtonRefs.current[stateId]?.focus());
  }

  function commitStateRename(item: ComponentState, source: 'enter' | 'blur') {
    const check = onRenameState(item.id, draftStateName);
    if (check.ok) {
      setEditingStateId(null);
      setRenameError(null);
      if (source === 'enter') {
        requestAnimationFrame(() => stateButtonRefs.current[item.id]?.focus());
      }
      return;
    }
    if (source === 'enter') {
      setRenameError(check.message);
      requestAnimationFrame(() => renameInputRef.current?.focus());
      return;
    }
    setEditingStateId(null);
    setRenameError(null);
    if (check.error === 'duplicate') {
      setDockFeedback(`${check.message} Restored "${item.name}".`);
    }
  }
  const [dragging, setDragging] = useState(false);

  const cancelPendingEndDrag = () => {
    if (endDragRafRef.current !== null) {
      cancelAnimationFrame(endDragRafRef.current);
      endDragRafRef.current = null;
    }
  };

  useEffect(() => {
    if (preview) {
      cancelPendingEndDrag();
      artboardRef.current?.classList.remove('is-dragging');
      setDragging(false);
    }
    return cancelPendingEndDrag;
  }, [preview]);

  function beginDragSession() {
    cancelPendingEndDrag();
    artboardRef.current?.classList.add('is-dragging');
    setDragging(true);
  }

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
  const hasRootOffset = rootProps.x !== 0 || rootProps.y !== 0;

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
    beginDragSession();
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
    beginDragSession();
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
    beginDragSession();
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
    setSnapGuides({ x: null, y: null });
    cancelPendingEndDrag();
    // Wait until after the final pointermove frame paints before re-enabling CSS transitions.
    endDragRafRef.current = requestAnimationFrame(() => {
      endDragRafRef.current = requestAnimationFrame(() => {
        endDragRafRef.current = null;
        artboardRef.current?.classList.remove('is-dragging');
        setDragging(false);
      });
    });
  }

  return (
    <div className="workspace" style={{
      '--composition-root-transition': componentTransitions.root,
      '--composition-layer-transition': componentTransitions.layer,
      '--composition-shape-transition': componentTransitions.shape,
      '--composition-path-transition': componentTransitions.path,
    } as React.CSSProperties}>
      <div
        ref={artboardRef}
        className={'artboard' + (dragging && !preview ? ' is-dragging' : '')}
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
              {selectedLayerProps && hasRootOffset
                ? `X: ${activeCoords.x} · Y: ${activeCoords.y} (Root ${rootProps.x}, ${rootProps.y})`
                : `X: ${activeCoords.x} · Y: ${activeCoords.y}`}
            </span>
          )}
        </div>

        {!preview && layers.length === 0 && (
          <div className="empty-board-hint" data-canvas-bg="true">
            <p data-canvas-bg="true">Empty drawing board</p>
            <span data-canvas-bg="true">
              Add a Shape, Material Icon, or SVG to begin designing states and interactions.
            </span>
          </div>
        )}

        {preview ? (
          <button
            type="button"
            className={'preview-hit' + (motionEngine !== 'css' ? ' is-js-engine' : '')}
            style={{ ...computeStageBounds({ layers, states }), maxWidth: '100%', touchAction: 'none' }}
            aria-label="Interact with component preview"
            aria-pressed={selectedInPreview}
            {...previewHandlers}
          >
            <LiveAnimatedComposition
              layers={layers}
              states={states}
              stateIndex={previewStateIndex}
              motionEngine={motionEngine}
              activeTransition={activeTransition}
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
            enteringLayerIds={enteringLayerIds}
            onLayerEnterComplete={onLayerEnterComplete}
            onPointerDownRoot={handlePointerDownRoot}
            onPointerDownLayer={handlePointerDownLayer}
            onPointerDownHandle={handlePointerDownHandle}
          />
        )}
      </div>

      <div className="state-strip" role="group" aria-label="Component states">
        {dockFeedback && (
          <div className="state-dock-feedback" role="status">
            {dockFeedback}
          </div>
        )}
        {states.map((item, i) => {
          const triggerCount = resolveStateInteractions(item, states).filter(r => r.trigger !== 'none').length;
          const isActive = preview ? i === previewStateIndex : i === stateIndex;
          const isEditing = !preview && editingStateId === item.id;
          return (
            <div
              key={item.id}
              className={
                'state-pill-wrap' +
                (isActive ? ' is-selected' : '') +
                (isEditing ? ' is-editing' : '')
              }
              onContextMenu={e => {
                if (preview) return;
                e.preventDefault();
                setContextMenuStateId(prev => (prev === item.id ? null : item.id));
              }}
            >
              {isEditing ? (
                <div
                  className="state-option is-editing"
                  role="group"
                  aria-label={`Editing ${item.name} state name`}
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
                  <input
                    ref={renameInputRef}
                    type="text"
                    className="state-rename-input"
                    aria-label="Rename state"
                    aria-invalid={Boolean(renameError)}
                    value={draftStateName}
                    onChange={e => {
                      setDraftStateName(e.target.value);
                      if (renameError) setRenameError(null);
                    }}
                    onBlur={() => commitStateRename(item, 'blur')}
                    onKeyDown={e => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitStateRename(item, 'enter');
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        cancelStateRename(item.id);
                      }
                    }}
                  />
                </div>
              ) : (
                <button
                  ref={el => {
                    stateButtonRefs.current[item.id] = el;
                  }}
                  type="button"
                  className="state-option"
                  aria-pressed={isActive}
                  title={
                    item.isBase
                      ? `${item.name} · Base state (double-click or press F2 to rename)`
                      : `${item.name} (double-click or press F2 to rename)`
                  }
                  disabled={preview}
                  onClick={() => onSelectState(i)}
                  onDoubleClick={e => {
                    if (preview) return;
                    e.preventDefault();
                    beginRenameState(item);
                  }}
                  onKeyDown={e => {
                    if (preview) return;
                    if (e.key === 'F2') {
                      e.preventDefault();
                      e.stopPropagation();
                      beginRenameState(item);
                    }
                  }}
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
                  <span className="state-option-label">{item.name}</span>
                </button>
              )}

              {isEditing && renameError && (
                <div className="state-rename-error" role="alert">
                  {renameError}
                </div>
              )}

              {!preview && !isEditing && (
                <button
                  type="button"
                  className="state-rename-btn"
                  aria-label={`Rename ${item.name} state`}
                  title={`Rename ${item.name} (F2 or double-click)`}
                  onClick={() => beginRenameState(item)}
                >
                  <EditorGlyph name="edit" size={10} />
                </button>
              )}
              {!preview && !isEditing && (
                <button
                  type="button"
                  className="state-trigger-badge"
                  aria-label={`Edit ${item.name} interactions (${triggerCount})`}
                  title={`Configure interactions & delays for ${item.name}`}
                  onClick={() => onEditStatePrototype(i)}
                >
                  {triggerCount > 0 ? `${triggerCount}×` : '+'}
                </button>
              )}
              {!item.isBase && states.length > 1 && !preview && !isEditing && (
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
              {!preview && contextMenuStateId === item.id && (
                <div
                  ref={contextMenuRef}
                  className="state-context-menu"
                  role="menu"
                  aria-label={`${item.name} state actions`}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => beginRenameState(item)}
                  >
                    <span>Rename</span>
                    <kbd>F2</kbd>
                  </button>
                  {!item.isBase && states.length > 1 && (
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setContextMenuStateId(null);
                        onDeleteState(item.id);
                      }}
                    >
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          className="state-add-btn"
          disabled={preview}
          title="Add new component state"
          onClick={onAddState}
        >
          <span className="state-add-mini" aria-hidden="true">
            <EditorGlyph name="add" size={18} />
          </span>
          <span>Add state</span>
        </button>
      </div>
    </div>
  );
}
