import { reflectArtwork } from './reflectArtwork';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { m } from 'motion/react';
import { shapeEnterSpring, useLayoutMotion } from '../motion';
import type { EditorToolId } from './commands';
import { componentTransitions, computeStageBounds, transformStyle, hasArtworkReflection } from './composition';
import { Icon } from '../components/Icon';
import { boardCursor, resolveBoardContrast } from './boardContrast';
import { usePenDraft, type PenContinuation, type PenDraftActions } from './usePenDraft';
import { useVectorPointEditor, type PointEditSelection } from './useVectorPointEditor';
import { VectorOverlay } from './VectorOverlay';
import { GradientOverlay } from './GradientOverlay';
import { artworkGradientOverlay, artworkPaintFrames } from './artworkPaint';
import { SvgArtworkOverride } from './SvgArtworkOverride';
import { hasStrokePattern, hasStrokeTrim, resolveStrokePattern } from './strokeTrim';
import { NativePaintLayers } from './NativePaintLayers';
import { nativePaintFrames, nativePaintId, nativeStrokeIds, type PaintChannel } from './nativePaint';
import { compileStrokeContours } from './strokeTrim';
import { TrimmedVectorStroke } from './TrimmedVectorStroke';
import { getGroupChildren, getLayerMap, getRootLayers, getTopmostSelectedIds } from './hierarchy';
import { LiveAnimatedComposition } from './LiveAnimatedComposition';
import { renderGraphicNodes } from './renderGraphicNodes';
import { findLayersIntersectingMarquee, resolveCanvasHitTarget, toggleLayerInSelection } from './selection';
import {
  buildLayerVectorGeometry,
  isBoxShape,
  needsVectorStrokeJoin,
  resolveEffectiveCornerRadius,
  resolveShapeLayerProps,
  resolveShapeType,
} from './shapes';
import { resolveSvgAppearance } from './svgPaint';
import {
  applySrtToPoint,
  cleanNumber,
  composeSrt,
  getCombinedBoundingBoxInParentSpace,
  getLayerWorldSrt,
  getParentRootRelativeSrt,
  relativeSrt,
  screenDeltaToLocalDelta,
  type BoundingBox2D,
  type Srt2D,
} from './transforms';
import { resolveStateInteractions, type ActiveTransition, type useStateInteractionMachine } from './useStateMachine';
import { DEFAULT_NATIVE_TYPOGRAPHY, resolveTextFill, type TextDimensions, type TextPlacement } from './nativeTextModel';
import { NativeText, NativeTextEditor } from './NativeText';
import { resolveStateText, type TextEditStep } from './stateTypography';
import { NativeRichTextEditor, type RichTextDraft } from './NativeRichTextEditor';
import { clientToCanvasCartesian, INITIAL_VIEWPORT, zoomViewportAtCenter, zoomViewportAtClientPoint, type ViewportState } from './viewport';
import {
  clamp,
  getSelectedLayerIds,
  isLayerSelected,
  resolveLayerFillPaint,
  resolveLayerProps,
  resolveLayerStrokePaint,
  resolveRootProps,
  singleLayerSelection,
  vectorPaintToCss,
  type ComponentState,
  type LayerBase,
  type LayerProps,
  type NativeTextRun,
  type MotionEngine,
  type NativeGradient,
  type RootProps,
  type Selection,
  type ShapeType,
  type VectorSubpath,
  type VectorGeometry,
} from './types';

type HandleCorner = 'nw' | 'ne' | 'se' | 'sw';

type MoveLayerSnapshot = {
  id: string;
  startX: number;
  startY: number;
  parent: Srt2D;
  lastDx?: number;
  lastDy?: number;
};

type DragSession =
  | {
      kind: 'pan-viewport';
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
    }
  | {
      kind: 'move-root';
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      zoom: number;
    }
  | {
      kind: 'move-layers';
      targetIds: string[];
      snapshots: MoveLayerSnapshot[];
      startClientX: number;
      startClientY: number;
      zoom: number;
      pendingAltClone: boolean;
      altCloned: boolean;
      moved: boolean;
    }
  | {
      kind: 'resize-layer';
      layerId: string;
      isGroup: boolean;
      isText: boolean;
      textSizing?: TextPlacement['sizing'];
      corner: HandleCorner;
      startClientX: number;
      startClientY: number;
      startWidth: number;
      startHeight: number;
      startScale: number;
      startX: number;
      startY: number;
      world: Srt2D;
      local: Srt2D;
      zoom: number;
    }
  | {
      kind: 'marquee';
      startClientX: number;
      startClientY: number;
      startCanvas: { x: number; y: number };
      additive: boolean;
      initialIds: string[];
    }
  | {
      kind: 'draw-shape';
      shapeType: ShapeType;
      startClientX: number;
      startClientY: number;
      startCanvas: { x: number; y: number };
      zoom: number;
    }
  | {
      kind: 'draw-text';
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startLocal: { x: number; y: number };
      parent: Srt2D;
      parentId?: string;
      stateId: string;
    };

type CanvasStageProps = {
  boardBackground: string;
  gradientChannel: PaintChannel | null;
  onCommitGradient: (id: string, patch: Partial<LayerProps>) => void;
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  previewStateIndex: number;
  preview: boolean;
  selection: Selection;
  enteredGroupId: string | null;
  viewport: ViewportState;
  activeTool: EditorToolId;
  penDraftRef: React.MutableRefObject<PenDraftActions | null>;
  penContinuation: PenContinuation | null;
  nextVectorId: (prefix: string) => string;
  onCreateVectorPath: (path: VectorSubpath) => void;
  textEditLayerId: string | null;
  onBeginTextEdit: (id: string) => void;
  onFinishTextEdit: (id: string, content: string | null, runs?: NativeTextRun[], edits?: TextEditStep[]) => void;
  onRichTextDraft: (id: string, draft: RichTextDraft) => void;
  onRichTextHistory: (forward: boolean) => void;
  onFinishTextPlacement: (placement: TextPlacement, content: string | null) => void;
  pointEdit: PointEditSelection | null;
  onStartPointEdit: (id: string) => void;
  onSelectVectorAnchors: (ids: string[]) => void;
  onDeleteVectorAnchors: (ids: string[]) => void;
  onCommitVectorGeometry: (id: string, geometry: VectorGeometry, label: string) => void;
  pendingShapeType: ShapeType | null;
  spacePanning: boolean;
  canvasOverlay?: React.ReactNode;
  artboardMeasureRef?: React.MutableRefObject<(() => DOMRect | null) | null>;
  selectedInPreview: boolean;
  motionEngine: MotionEngine;
  activeTransition: ActiveTransition;
  previewHandlers: ReturnType<typeof useStateInteractionMachine>['handlers'];
  enteringLayerIds?: string[];
  onLayerEnterComplete?: (layerId: string) => void;
  onSelect: (selection: Selection) => void;
  onEnterGroup: (groupId: string | null) => void;
  onChangeViewport: (updater: ViewportState | ((prev: ViewportState) => ViewportState)) => void;
  onFitArtwork: () => void;
  onZoomToSelection: () => void;
  onSelectState: (index: number) => void;
  onEditStatePrototype: (index: number) => void;
  onAddState: () => void;
  onDeleteState: (stateId: string) => void;
  onBeginGesture: (label: string) => void;
  onEndGesture: (committed: boolean) => void;
  onMoveRoot: (patch: Partial<RootProps>) => void;
  onTransformLayer: (layerId: string, patch: Partial<LayerProps>, textSizing?: TextPlacement['sizing']) => void;
  onBatchMoveLayers: (updates: Array<{ id: string; patch: Partial<LayerProps> }>) => void;
  onAltDuplicate: (targetIds: string[]) => string[];
  onRecordDuplicationDisplacement: (dx: number, dy: number) => void;
  onCreateDrawnShape: (
    shapeType: ShapeType,
    rectInRoot: { x: number; y: number; width?: number; height?: number },
  ) => void;
};

export function ComponentComposition({
  layers,
  states,
  stateIndex,
  interactive = false,
  selectedIds = [],
  rootSelected = false,
  enteredGroupId = null,
  onPointerDownRoot,
  onPointerDownLayer,
  onClickLayer,
  textEditLayerId,
  onFinishTextEdit,
  onRichTextDraft,
  onRichTextHistory,
  textPlacement,
  textSketch,
  onFinishTextPlacement,
  onPointerDownHandle,
  enteringLayerIds,
  onLayerEnterComplete,
}: {
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  interactive?: boolean;
  selectedLayerId?: string | null;
  selectedIds?: string[];
  rootSelected?: boolean;
  enteredGroupId?: string | null;
  enteringLayerIds?: string[];
  onLayerEnterComplete?: (layerId: string) => void;
  onPointerDownRoot?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerDownLayer?: (layerId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onClickLayer?: (layerId: string, e: React.MouseEvent<HTMLDivElement>) => void;
  textEditLayerId?: string | null;
  onFinishTextEdit?: CanvasStageProps['onFinishTextEdit'];
  onRichTextDraft?: CanvasStageProps['onRichTextDraft'];
  onRichTextHistory?: CanvasStageProps['onRichTextHistory'];
  textPlacement?: TextPlacement | null;
  textSketch?: TextPlacement | null;
  onFinishTextPlacement?: (content: string | null, size?: TextDimensions) => void;
  onPointerDownHandle?: (
    layerId: string,
    corner: HandleCorner,
    e: React.PointerEvent<HTMLSpanElement>,
  ) => void;
}) {
  const root = resolveRootProps(states, stateIndex);
  const instance = useId();
  const allowMotion = useLayoutMotion();
  const rootLayers = getRootLayers(layers).filter(l => l.visible);

  // Compute component root bounding box across visible layers when root is selected.
  const rootVisibleIds = rootLayers.map(l => l.id);
  const rootBounds = getCombinedBoundingBoxInParentSpace(layers, states, stateIndex, rootVisibleIds);
  const rootBoxWidth = Math.max(40, rootBounds?.width ?? 148);
  const rootBoxHeight = Math.max(40, rootBounds?.height ?? 134);
  const rootCenterX = rootBounds?.centerX ?? 0;
  const rootCenterY = rootBounds?.centerY ?? 0;

  const topmostSelected = interactive ? getTopmostSelectedIds(layers, selectedIds) : [];
  const multiBox =
    interactive && selectedIds.length > 1 && topmostSelected.length > 0
      ? getCombinedBoundingBoxInParentSpace(layers, states, stateIndex, topmostSelected, undefined, true)
      : null;

  const showHandlesForId = interactive && selectedIds.length === 1 ? selectedIds[0] : null;
  const [draftSize, setDraftSize] = useState<TextDimensions>();
  const [editingSize, setEditingSize] = useState<(TextDimensions & { layerId: string }) | null>(null);
  useEffect(() => { setEditingSize(null); }, [textEditLayerId]);
  function renderTextDraft(parentId?: string) {
    const draft = textPlacement ?? textSketch;
    if (!draft || draft.parentId !== parentId) return null;
    const auto = draft.sizing === 'auto-width';
    const style = auto ? {
      left: draft.x, top: -draft.y, width: draftSize?.width ?? 90, height: draftSize?.height ?? 30,
    } : { left: draft.x - draft.width / 2, top: -draft.y - draft.height / 2, width: draft.width, height: draft.height };
    return textPlacement && onFinishTextPlacement
      ? <div className="native-text-draft" style={style}>
        <NativeTextEditor initial="" typography={{ ...DEFAULT_NATIVE_TYPOGRAPHY, sizing: draft.sizing }}
          width={style.width} height={auto ? undefined : style.height}
          onMeasure={size => setDraftSize(previous => previous?.width === size.width && previous.height === size.height ? previous : size)}
          onFinish={(content, size) => { setDraftSize(undefined); onFinishTextPlacement(content, size); }} />
      </div>
      : <div className="shape-draw-box" aria-hidden="true" style={style} />;
  }

  const renderNode = (layer: LayerBase): React.ReactNode => {
    if (!layer.visible) return null;
    const resolvedProps = resolveShapeLayerProps(states, stateIndex, layer);
    const stateText = layer.kind === 'text' ? resolveStateText(layer, states, stateIndex) : undefined;
    const props = textEditLayerId === layer.id && editingSize?.layerId === layer.id
      ? { ...resolvedProps, width: editingSize.width, height: editingSize.height } : resolvedProps;
    const isSelected = interactive && selectedIds.includes(layer.id);
    const showHandles = showHandlesForId === layer.id;
    const isEntered = interactive && enteredGroupId === layer.id;
    const layerOpacity = clamp(props.opacity ?? 1, 0, 1);

    if (layer.kind === 'group') {
      const children = getGroupChildren(layers, layer.id).filter(c => c.visible);
      return (
        <div
          key={layer.id}
          data-layer-id={layer.id}
          data-layer-kind="group"
          className={
            'canvas-layer is-group' +
            (isSelected ? ' is-selected' : '') +
            (isEntered ? ' is-entered-group' : '')
          }
          style={{
            width: `${props.width}px`,
            height: `${props.height}px`,
            marginLeft: `${-props.width / 2}px`,
            marginTop: `${-props.height / 2}px`,
            transform: transformStyle(props),
            opacity: layerOpacity,
            visibility: layerOpacity === 0 ? 'hidden' : undefined,
          }}
          onPointerDown={
            interactive && onPointerDownLayer
              ? e => onPointerDownLayer(layer.id, e)
              : undefined
          }
          onClick={interactive && onClickLayer ? e => onClickLayer(layer.id, e) : undefined}
        >
          {reflectArtwork(states, layer.id, props, <>
          {children.map(renderNode)}
          {renderTextDraft(layer.id)}

          {showHandles && (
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
          </>)}
        </div>
      );
    }

    const shapeType = resolveShapeType(layer);
    const fillPaint = resolveLayerFillPaint(props);
    const strokePaint = resolveLayerStrokePaint(props);
    const fillCss = vectorPaintToCss(fillPaint);
    const strokeCss = vectorPaintToCss(strokePaint);
    const svgAppearance = layer.kind === 'icon' ? resolveSvgAppearance(layer, states, stateIndex) : null;
    const artwork = svgAppearance?.mode === 'override' ? artworkPaintFrames(layer, states) : null;

    return (
      <div
        key={layer.id}
        data-layer-id={layer.id}
        data-layer-kind={layer.kind}
        data-preserved-svg={layer.graphic?.preservedReason ? true : undefined}
        className={
          'canvas-layer' +
          (layer.kind === 'icon' ? ' is-icon' : ' is-shape') +
          (isSelected ? ' is-selected' : '')
        }
        style={{
          width: `${props.width}px`,
          height: `${props.height}px`,
          marginLeft: `${-props.width / 2}px`,
          marginTop: `${-props.height / 2}px`,
          transform: transformStyle(props),
          opacity: layerOpacity,
        }}
        onPointerDown={
          interactive && onPointerDownLayer
            ? e => onPointerDownLayer(layer.id, e)
            : undefined
        }
        onClick={interactive && onClickLayer ? e => onClickLayer(layer.id, e) : undefined}
      >
        {reflectArtwork(states, layer.id, props, <>
        {layer.kind === 'text' && stateText ? (
          textEditLayerId === layer.id && onFinishTextEdit
            ? <NativeRichTextEditor key={layer.id} layer={{ ...stateText, runs: layer.runs }}
              stateRuns={states[stateIndex]?.isBase ? undefined : states[stateIndex]?.layers[layer.id]?.textRuns} paint={resolveTextFill(props)}
              width={props.width} height={props.height} onDraft={draft => onRichTextDraft?.(layer.id, draft)}
              onHistory={onRichTextHistory}
              onMeasure={size => setEditingSize(previous => previous?.layerId === layer.id && previous.width === size.width && previous.height === size.height
                ? previous : { ...size, layerId: layer.id })}
              onFinish={draft => onFinishTextEdit(layer.id, draft.text, draft.runs, draft.edits)} />
            : <NativeText text={layer.text} font={stateText.font} typography={stateText.typography} runs={stateText.runs} paint={resolveTextFill(props)} />
        ) : (layer.kind === 'shape' || layer.kind === 'path') ? (() => {
          const frames = nativePaintFrames(states, layer);
          const patterned = hasStrokePattern(states, layer.id);
          const shapeSurface = (layer.kind === 'shape' && isBoxShape(shapeType) && !frames && !needsVectorStrokeJoin(states, layer) && !hasArtworkReflection(states, layer.id)) ? (
            <div
              className="shape-surface"
              style={{
                backgroundColor: fillPaint.kind === 'none' ? 'transparent' : fillCss,
                borderRadius: `${resolveEffectiveCornerRadius(shapeType, props)}px`,
                border:
                  props.strokeWidth > 0 && strokePaint.kind !== 'none'
                    ? `${props.strokeWidth}px solid ${strokeCss}`
                    : 'none',
              }}
            />
          ) : (() => {
            const geom = buildLayerVectorGeometry(layer, props);
            const trimmed = layer.kind === 'path' && hasStrokeTrim(states, layer.id);
            const geometry = layer.kind === 'path' ? props.pathGeometry ?? layer.geometry : null;
            const tracks = frames?.[stateIndex] ?? frames?.[0];
            const id = tracks ? nativePaintId(instance, layer.id) : undefined;
            const paths = <>
                <path
                  id={id ? id + '-path' : undefined}
                  d={geom.d}
                  fill={id ? undefined : geom.isOpen ? 'none' : fillCss}
                  stroke={id ? undefined :
                    !trimmed && (geom.minimumStroke || props.strokeWidth > 0) && strokePaint.kind !== 'none'
                      ? strokeCss
                      : 'none'
                  }
                  strokeWidth={
                    strokePaint.kind === 'none' ? 0 : Math.max(geom.minimumStroke, props.strokeWidth)
                  }
                  style={patterned && !trimmed ? resolveStrokePattern(props) : undefined}
                  fillRule={geom.fillRule}
                  strokeLinecap={props.strokeLinecap ?? 'round'}
                  strokeLinejoin={props.strokeLinejoin ?? 'round'}
                />
                {!trimmed && geom.openD && <path id={id ? id + '-open' : undefined} d={geom.openD} fill="none" stroke={id ? undefined : strokePaint.kind === 'none' ? 'none' : strokeCss}
                  style={patterned ? resolveStrokePattern(props) : undefined}
                  strokeWidth={props.strokeWidth} strokeLinecap={props.strokeLinecap ?? 'round'} strokeLinejoin={props.strokeLinejoin ?? 'round'} />}
                {trimmed && <TrimmedVectorStroke geometry={geometry!} props={props} paintId={id} patterned={patterned} />}
              </>;
            return (
              <svg className={'shape-surface shape-vector-surface' + (geom.isOpen || layer.kind === 'path' ? ' is-open-path' : '')}
                viewBox={geom.viewBox} preserveAspectRatio={geom.preserveAspectRatio}
                style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }} aria-hidden="true">
                {id && tracks ? <>
                  <defs>{paths}</defs>
                  <NativePaintLayers id={id} tracks={tracks} fill={!geom.isOpen}
                    strokes={nativeStrokeIds(id, trimmed && geometry ? compileStrokeContours(geometry).length : null, geom.openD, patterned)} />
                </> : paths}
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
        })() : layer.graphic && svgAppearance ? (
          <svg
            className="icon-surface"
            viewBox={layer.graphic.viewBox}
            preserveAspectRatio={layer.graphic.preserveAspectRatio}
            aria-hidden="true"
          >
            {layer.graphic.nodes?.length
              ? artwork?.plan.targets.size ? <>
                {renderGraphicNodes(layer.graphic.nodes, `${instance}-${layer.id}-`, { nodeFilter: 'defs-only', keepDefinitionGroups: true })}
                <SvgArtworkOverride nodes={layer.graphic.nodes} prefix={`${instance}-${layer.id}-`}
                  id={nativePaintId(instance, layer.id) + '-artwork'} plan={artwork.plan}
                  frames={artwork.frames[stateIndex]} />
              </> : renderGraphicNodes(
                  layer.graphic.nodes,
                  `${instance}-${layer.id}-`,
                  { appearance: svgAppearance, modeOverride: artwork ? 'preserve' : undefined },
                )
              : layer.graphic.paths.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill={svgAppearance.fillCss}
                    stroke={
                      svgAppearance.svgStrokeWidth > 0 && svgAppearance.strokePaint.kind !== 'none'
                        ? svgAppearance.strokeCss
                        : 'none'
                    }
                    strokeWidth={svgAppearance.svgStrokeWidth}
                    strokeLinejoin={svgAppearance.strokeLinejoin}
                    strokeLinecap={svgAppearance.strokeLinecap}
                  />
                ))}
          </svg>
        ) : null}

        {showHandles && (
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
        </>)}
      </div>
    );
  };

  return (
    <div
      className={'composition-root' + (interactive ? ' is-design' : '')}
      style={{
        transform: transformStyle(root),
      }}
      onPointerDown={interactive ? onPointerDownRoot : undefined}
    >
      {interactive && rootSelected && rootVisibleIds.length > 0 && (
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

      {rootLayers.map(renderNode)}
      {renderTextDraft()}

      {interactive && multiBox && (
        <div
          className="multi-selection-box"
          aria-hidden="true"
          style={{
            width: `${multiBox.width + 6}px`,
            height: `${multiBox.height + 6}px`,
            marginLeft: `${-(multiBox.width + 6) / 2}px`,
            marginTop: `${-(multiBox.height + 6) / 2}px`,
            transform: `translate(${multiBox.centerX}px, ${-multiBox.centerY}px)`,
          }}
        />
      )}

      {interactive && rootSelected && rootVisibleIds.length > 0 && (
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
  boardBackground,
  gradientChannel,
  onCommitGradient,
  layers,
  states,
  stateIndex,
  previewStateIndex,
  preview,
  selection,
  enteredGroupId,
  viewport,
  activeTool,
  penDraftRef,
  penContinuation,
  nextVectorId,
  onCreateVectorPath,
  textEditLayerId,
  onBeginTextEdit,
  onFinishTextEdit,
  onRichTextDraft,
  onRichTextHistory,
  onFinishTextPlacement,
  pointEdit,
  onStartPointEdit,
  onSelectVectorAnchors,
  onDeleteVectorAnchors,
  onCommitVectorGeometry,
  pendingShapeType,
  spacePanning,
  canvasOverlay,
  artboardMeasureRef,
  selectedInPreview,
  motionEngine,
  activeTransition,
  previewHandlers,
  enteringLayerIds,
  onLayerEnterComplete,
  onSelect,
  onEnterGroup,
  onChangeViewport,
  onFitArtwork,
  onZoomToSelection,
  onSelectState,
  onEditStatePrototype,
  onAddState,
  onDeleteState,
  onBeginGesture,
  onEndGesture,
  onMoveRoot,
  onTransformLayer,
  onBatchMoveLayers,
  onAltDuplicate,
  onRecordDuplicationDisplacement,
  onCreateDrawnShape,
}: CanvasStageProps) {
  const artboardRef = useRef<HTMLDivElement>(null);
  const textExitPointer = useRef(false);
  const [textDraftPoint, setTextPlacement] = useState<(TextPlacement & { stateIndex: number }) | null>(null);
  const textPlacement = textDraftPoint?.stateIndex === stateIndex ? textDraftPoint : null;
  useEffect(() => {
    if (preview || activeTool !== 'text') setTextPlacement(null);
  }, [preview, activeTool]);
  useEffect(() => { setTextPlacement(null); }, [stateIndex]);
  const dragRef = useRef<DragSession | null>(null);
  const layerClicks = useRef<{ id: string; x: number; y: number; time: number } | null>(null);
  const isLayerDrag = useRef(false);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const endDragRafRef = useRef<number | null>(null);
  const gestureDidMutateRef = useRef(false);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [dragging, setDragging] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<BoundingBox2D | null>(null);
  const [drawBox, setDrawBox] = useState<BoundingBox2D | null>(null);
  const [textSketch, setTextSketch] = useState<TextPlacement | null>(null);
  useEffect(() => {
    if (dragRef.current?.kind === 'draw-text') dragRef.current = null;
    setTextSketch(null);
  }, [activeTool, stateIndex, enteredGroupId, preview]);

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
      setMarqueeBox(null);
      setDrawBox(null);
    }
    return cancelPendingEndDrag;
  }, [preview]);

  // Attach non-passive wheel listener so Ctrl/Cmd+Scroll zooms centered under cursor cleanly.
  useEffect(() => {
    const el = artboardRef.current;
    if (!el || preview) return;
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * 0.0018);
      onChangeViewport(prev =>
        zoomViewportAtClientPoint(prev, prev.zoom * factor, e.clientX, e.clientY, rect),
      );
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [preview, onChangeViewport]);

  useEffect(() => {
    if (!artboardMeasureRef) return;
    artboardMeasureRef.current = () => artboardRef.current?.getBoundingClientRect() ?? null;
    return () => {
      artboardMeasureRef.current = null;
    };
  }, [artboardMeasureRef]);

  function beginDragSession() {
    cancelPendingEndDrag();
    artboardRef.current?.classList.add('is-dragging');
    setDragging(true);
  }

  const layerMap = getLayerMap(layers);
  const activeState = states[stateIndex] ?? states[0];
  const liveState = states[previewStateIndex] ?? states[0];
  const rootProps = resolveRootProps(states, stateIndex);
  const penEnabled = !preview && activeTool === 'pen';
  useEffect(() => {
    layerClicks.current = null;
  }, [activeTool, preview, spacePanning, activeState.id]);
  const resumedLayer = penContinuation && layerMap.get(penContinuation.layerId);
  const resumedProps = resumedLayer?.kind === 'path' && resolveLayerProps(states, stateIndex, resumedLayer.id);
  const resumedGeometry = resumedProps && resumedLayer.kind === 'path' && (resumedProps.pathGeometry ?? resumedLayer.geometry);
  const penParentId = resumedLayer?.id ?? enteredGroupId;
  const pen = usePenDraft({
    enabled: penEnabled,
    parent: penParentId ? getLayerWorldSrt(layers, states, stateIndex, penParentId) : rootProps,
    context: (penParentId ?? '') + ':' + activeState.id,
    zoom: viewport.zoom,
    seed: resumedGeometry ? penContinuation ?? undefined : undefined,
    fitX: resumedProps && resumedGeometry ? resumedProps.width / resumedGeometry.width : 1,
    fitY: resumedProps && resumedGeometry ? resumedProps.height / resumedGeometry.height : 1,
    nextId: nextVectorId,
    commit: onCreateVectorPath,
  });
  penDraftRef.current = penEnabled ? { finish: () => pen.finish(), cancel: pen.cancel } : null;
  const editPath = !preview && pointEdit && activeTool === 'select' ? layerMap.get(pointEdit.layerId) : undefined;
  const statePath = editPath && activeState.layers[editPath.id]?.pathGeometry;
  const pathLayer = editPath?.kind === 'path'
    ? statePath ? { ...editPath, geometry: statePath } : editPath
    : undefined;
  const pathWorld = pathLayer ? getLayerWorldSrt(layers, states, stateIndex, pathLayer.id) : rootProps;
  const pathProps = pathLayer && resolveLayerProps(states, stateIndex, pathLayer.id);
  const fitX = pathLayer && pathProps ? pathProps.width / pathLayer.geometry.width : 1;
  const fitY = pathLayer && pathProps ? pathProps.height / pathLayer.geometry.height : 1;
  const editingPoints = Boolean(pathLayer && Math.abs(pathWorld.scale * fitX * fitY) > 1e-8);
  const pointEditor = useVectorPointEditor({
    layer: editingPoints ? pathLayer : undefined,
    anchorIds: pointEdit?.anchorIds ?? [],
    project: p => applySrtToPoint(pathWorld, { x: p.x * fitX, y: p.y * fitY }),
    local: p => {
      const local = screenDeltaToLocalDelta(p.x - pathWorld.x, -(p.y - pathWorld.y), pathWorld.rotation, pathWorld.scale, 1, pathWorld);
      return { x: local.dx / fitX, y: local.dy / fitY };
    },
    zoom: viewport.zoom,
    context: activeState.id,
    nextId: nextVectorId,
    select: onSelectVectorAnchors,
    remove: onDeleteVectorAnchors,
    commit: (geometry, label) => { if (pathLayer) onCommitVectorGeometry(pathLayer.id, geometry, label); },
  });
  const displayLayers = editingPoints && !statePath && pointEditor.geometry !== pathLayer?.geometry
    ? layers.map(layer => layer.id === pathLayer?.id && layer.kind === 'path' && pointEditor.geometry
      ? { ...layer, geometry: pointEditor.geometry } : layer)
    : layers;
  const pointDisplayStates = editingPoints && statePath && pathLayer && pointEditor.geometry && pointEditor.geometry !== statePath
    ? states.map(state => state.id === activeState.id
      ? { ...state, layers: { ...state.layers, [pathLayer.id]: { ...state.layers[pathLayer.id], pathGeometry: pointEditor.geometry } } }
      : state)
    : states;
  const selectedIds = getSelectedLayerIds(selection);
  const primarySelectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const selectedLayerProps = primarySelectedId
    ? resolveLayerProps(states, stateIndex, primarySelectedId)
    : null;

  const [gradientDraft, setGradientDraft] = useState<{ key: string; definition: NativeGradient } | null>(null);
  const gradientLayer = gradientChannel && !preview && !editingPoints && !spacePanning && activeTool === 'select' && primarySelectedId
    ? layerMap.get(primarySelectedId) : undefined;
  const svgGradientOverlay = gradientLayer && gradientLayer.kind === 'icon' ? artworkGradientOverlay(gradientLayer, states, stateIndex) : null;
  const gradientProps = gradientLayer && (gradientLayer.kind === 'shape' || gradientLayer.kind === 'path')
    ? resolveShapeLayerProps(states, stateIndex, gradientLayer) : svgGradientOverlay?.props;
  const gradientPaint = gradientProps && (gradientChannel === 'fill' ? resolveLayerFillPaint(gradientProps) : resolveLayerStrokePaint(gradientProps));
  const gradientWorld = gradientLayer && getLayerWorldSrt(layers, states, stateIndex, gradientLayer.id);
  const gradientWorldFrame = gradientWorld && svgGradientOverlay ? {
    ...gradientWorld,
    ...applySrtToPoint(gradientWorld, { x: svgGradientOverlay.offsetX, y: svgGradientOverlay.offsetY }),
  } : gradientWorld;
  const gradientDefinition = gradientPaint?.kind === 'gradient' ? gradientPaint.definition : undefined;
  const gradientBounds = gradientLayer?.kind === 'path' ? gradientProps?.pathGeometry ?? gradientLayer.geometry : undefined;
  const gradientKey = gradientDefinition && gradientLayer ? JSON.stringify([activeState.id, gradientLayer.id, gradientChannel, gradientDefinition]) : null;
  useEffect(() => {
    setGradientDraft(null);
  }, [gradientKey]);
  const gradientDraftValue = gradientKey && gradientDraft?.key === gradientKey ? gradientDraft.definition : undefined;
  const paintProp = gradientChannel === 'fill' ? 'fillPaint' : 'strokePaint';
  const displayStates = gradientDraftValue && gradientPaint?.kind === 'gradient' && gradientLayer
    ? pointDisplayStates.map(state => state.id === activeState.id ? {
      ...state,
      layers: { ...state.layers, [gradientLayer.id]: {
        ...state.layers[gradientLayer.id], [paintProp]: { ...gradientPaint, definition: gradientDraftValue },
      } },
    } : state)
    : pointDisplayStates;

  const activeCoords = selectedLayerProps
    ? { x: selectedLayerProps.x, y: selectedLayerProps.y }
    : { x: rootProps.x, y: rootProps.y };
  const hasRootOffset = rootProps.x !== 0 || rootProps.y !== 0;

  function buildMoveSnapshots(targetIds: string[]): MoveLayerSnapshot[] {
    const rootSrt = {
      x: rootProps.x,
      y: rootProps.y,
      rotation: rootProps.rotation,
      scale: rootProps.scale || 1,
    };
    return targetIds.map(id => {
      const layer = layerMap.get(id);
      const lp = resolveLayerProps(states, stateIndex, id);
      const parentRel = getParentRootRelativeSrt(layers, states, stateIndex, layer?.parentId);
      const parentWorld = composeSrt(rootSrt, parentRel);
      return {
        id,
        startX: lp.x,
        startY: lp.y,
        parent: parentWorld,
      };
    });
  }

  function startPanSession(e: React.PointerEvent<HTMLElement>) {
    e.stopPropagation();
    artboardRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'pan-viewport',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
    };
    beginDragSession();
  }

  function handlePointerDownRoot(e: React.PointerEvent<HTMLDivElement>) {
    if (preview) return;
    layerClicks.current = null;
    if (activeTool === 'pan' || spacePanning || e.button === 1) {
      startPanSession(e);
      return;
    }
    if (penEnabled || editingPoints || activeTool === 'text') return;
    e.stopPropagation();
    onSelect({ type: 'root' });
    gestureDidMutateRef.current = false;
    onBeginGesture('Move root');
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'move-root',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: rootProps.x,
      startY: rootProps.y,
      zoom: viewport.zoom,
    };
    beginDragSession();
  }

  function handleClickLayer(hitLayerId: string, e: React.MouseEvent<HTMLDivElement>) {
    e.stopPropagation();
    if (preview || activeTool !== 'select' || spacePanning || editingPoints ||
      e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || isLayerDrag.current || e.detail === 0) {
      layerClicks.current = null;
      return;
    }
    const previous = layerClicks.current;
    const { clientX: x, clientY: y, timeStamp: time } = e;
    layerClicks.current = { id: hitLayerId, x, y, time };
    if (!previous || previous.id !== hitLayerId || time - previous.time > 500 ||
      Math.hypot(x - previous.x, y - previous.y) > 5) return;

    const { targetId } = resolveCanvasHitTarget(layers, hitLayerId, enteredGroupId, false);
    if (layerMap.get(targetId)?.kind === 'group' && targetId !== hitLayerId) {
      const child = resolveCanvasHitTarget(layers, hitLayerId, targetId, false);
      onEnterGroup(targetId);
      onSelect(singleLayerSelection(child.targetId));
    } else if (layerMap.get(targetId)?.kind === 'path') {
      layerClicks.current = null;
      onStartPointEdit(targetId);
    } else if (layerMap.get(targetId)?.kind === 'text') {
      layerClicks.current = null;
      onBeginTextEdit(targetId);
    }
  }

  function handlePointerDownLayer(hitLayerId: string, e: React.PointerEvent<HTMLDivElement>) {
    if (preview || !e.isPrimary || (e.button !== 0 && e.button !== 1)) return;
    isLayerDrag.current = false;
    if (activeTool === 'pan' || spacePanning || e.button === 1) {
      startPanSession(e);
      return;
    }
    if (penEnabled || editingPoints || activeTool === 'text' || (activeTool === 'shape' && pendingShapeType)) {
      // Allow drawing shapes cleanly even when cursor starts over existing layer artwork.
      return;
    }
    e.stopPropagation();

    const deepSelect = e.ctrlKey || e.metaKey;
    const resolved = resolveCanvasHitTarget(layers, hitLayerId, enteredGroupId, deepSelect);
    const targetId = resolved.targetId;
    if (resolved.nextEnteredGroupId !== enteredGroupId) {
      onEnterGroup(resolved.nextEnteredGroupId);
    }

    if (e.shiftKey) {
      const nextSelection = toggleLayerInSelection(selection, targetId);
      onSelect(nextSelection);
      if (!isLayerSelected(nextSelection, targetId)) return;
      const nextTopmost = getTopmostSelectedIds(layers, getSelectedLayerIds(nextSelection));
      gestureDidMutateRef.current = false;
      onBeginGesture('Move layers');
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: 'move-layers',
        targetIds: nextTopmost,
        snapshots: buildMoveSnapshots(nextTopmost),
        startClientX: e.clientX,
        startClientY: e.clientY,
        zoom: viewport.zoom,
        pendingAltClone: e.altKey,
        altCloned: false,
        moved: false,
      };
      beginDragSession();
      return;
    }

    const alreadySelected = isLayerSelected(selection, targetId);
    const activeIds = alreadySelected ? selectedIds : [targetId];
    if (!alreadySelected) {
      onSelect(singleLayerSelection(targetId));
    }
    const topmost = getTopmostSelectedIds(layers, activeIds);
    const moveIds = topmost.length > 0 ? topmost : [targetId];
    gestureDidMutateRef.current = false;
    onBeginGesture('Move selection');
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'move-layers',
      targetIds: moveIds,
      snapshots: buildMoveSnapshots(moveIds),
      startClientX: e.clientX,
      startClientY: e.clientY,
      zoom: viewport.zoom,
      pendingAltClone: e.altKey,
      altCloned: false,
      moved: false,
    };
    beginDragSession();
  }

  function handlePointerDownHandle(
    layerId: string,
    corner: HandleCorner,
    e: React.PointerEvent<HTMLSpanElement>,
  ) {
    if (preview) return;
    if (activeTool === 'pan' || spacePanning || e.button === 1) {
      startPanSession(e);
      return;
    }
    if (penEnabled || editingPoints) return;
    e.stopPropagation();
    const layer = layerMap.get(layerId);
    onSelect(singleLayerSelection(layerId));
    const layerProps = resolveLayerProps(states, stateIndex, layerId);
    const worldSrt = getLayerWorldSrt(layers, states, stateIndex, layerId);
    gestureDidMutateRef.current = false;
    onBeginGesture('Resize layer');
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'resize-layer',
      layerId,
      isGroup: layer?.kind === 'group',
      isText: layer?.kind === 'text',
      textSizing: layer?.kind === 'text' ? layer.typography?.sizing : undefined,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWidth: layerProps.width,
      startHeight: layerProps.height,
      startScale: layerProps.scale || 1,
      startX: layerProps.x,
      startY: layerProps.y,
      world: worldSrt,
      local: { ...layerProps, x: 0, y: 0 },
      zoom: viewport.zoom,
    };
    beginDragSession();
  }

  function handleArtboardPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    layerClicks.current = null;
    if (preview) return;
    const artEl = artboardRef.current;
    if (!artEl) return;
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('.canvas-hud, .editor-floating-toolbar-anchor, button, a, input, textarea')
    ) {
      return;
    }

    if (activeTool === 'pan' || spacePanning || e.button === 1) {
      startPanSession(e);
      return;
    }

    const rect = artEl.getBoundingClientRect();
    const canvasPt = clientToCanvasCartesian(e.clientX, e.clientY, rect, viewport);
    if (activeTool === 'text' && e.isPrimary && e.button === 0) {
      e.preventDefault();
      if (!textPlacement) {
        const parentId = enteredGroupId ?? undefined;
        const parent = parentId ? getLayerWorldSrt(layers, states, stateIndex, parentId) : rootProps;
        const local = relativeSrt(parent, { ...canvasPt, rotation: 0, scale: 1 });
        if (local.degenerate) return;
        artEl.setPointerCapture(e.pointerId);
        dragRef.current = { kind: 'draw-text', pointerId: e.pointerId, startLocal: local.srt,
          startClientX: e.clientX, startClientY: e.clientY, parentId, parent, stateId: activeState.id };
      }
      return;
    }
    if (penEnabled) {
      pen.down(e, canvasPt);
      return;
    }
    if (editingPoints) {
      pointEditor.down(e, canvasPt);
      return;
    }

    if (activeTool === 'shape' && pendingShapeType) {
      e.stopPropagation();
      artEl.setPointerCapture(e.pointerId);
      setDrawBox({
        minX: canvasPt.x,
        maxX: canvasPt.x,
        minY: canvasPt.y,
        maxY: canvasPt.y,
        width: 0,
        height: 0,
        centerX: canvasPt.x,
        centerY: canvasPt.y,
      });
      dragRef.current = {
        kind: 'draw-shape',
        shapeType: pendingShapeType,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startCanvas: canvasPt,
        zoom: viewport.zoom,
      };
      beginDragSession();
      return;
    }

    const hitIsBackground =
      e.target === e.currentTarget ||
      (e.target as HTMLElement).dataset.canvasBg === 'true';
    if (!hitIsBackground) return;

    artEl.setPointerCapture(e.pointerId);
    setMarqueeBox(null);
    dragRef.current = {
      kind: 'marquee',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCanvas: canvasPt,
      additive: e.shiftKey,
      initialIds: e.shiftKey ? selectedIds : [],
    };
    beginDragSession();
  }

  function textFrameAt(session: Extract<DragSession, { kind: 'draw-text' }>, e: React.PointerEvent<HTMLDivElement>): TextPlacement {
    const { startLocal, parentId } = session;
    const end = clientToCanvasCartesian(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), viewport);
    const local = relativeSrt(session.parent, { ...end, rotation: 0, scale: 1 }).srt;
    const width = Math.max(16, Math.round(Math.abs(local.x - startLocal.x)));
    const height = Math.max(16, Math.round(Math.abs(local.y - startLocal.y)));
    return { x: cleanNumber(Math.min(startLocal.x, local.x) + width / 2),
      y: cleanNumber(Math.max(startLocal.y, local.y) - height / 2),
      width, height, parentId, sizing: 'fixed' };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const session = dragRef.current;
    const click = layerClicks.current;
    if (click && (Math.hypot(e.clientX - click.x, e.clientY - click.y) > 5 ||
      (!session && e.target instanceof Element && e.target.closest('[data-layer-id]')?.getAttribute('data-layer-id') !== click.id))) {
      layerClicks.current = null;
    }
    if (!session && penEnabled && !spacePanning) {
      pen.move(e, clientToCanvasCartesian(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), viewport));
    }
    if (!session && editingPoints && !spacePanning) {
      pointEditor.move(e, clientToCanvasCartesian(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), viewport));
    }
    if (!session || preview) return;
    const dxScreen = e.clientX - session.startClientX;
    const dyScreen = e.clientY - session.startClientY;

    if (session.kind === 'draw-text') {
      if (session.pointerId === e.pointerId && Math.hypot(dxScreen, dyScreen) >= 4) setTextSketch(textFrameAt(session, e));
      return;
    }

    if (session.kind === 'pan-viewport') {
      onChangeViewport(prev => ({
        ...prev,
        panX: Math.round(session.startPanX + dxScreen),
        panY: Math.round(session.startPanY + dyScreen),
      }));
      return;
    }

    if (session.kind === 'move-root') {
      const z = Math.max(0.1, session.zoom);
      let rawX = session.startX + dxScreen / z;
      let rawY = session.startY - dyScreen / z;
      if (e.shiftKey) {
        if (Math.abs(dxScreen) >= Math.abs(dyScreen)) rawY = session.startY;
        else rawX = session.startX;
      }
      gestureDidMutateRef.current = true;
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

    if (session.kind === 'move-layers') {
      const dist = Math.hypot(dxScreen, dyScreen);
      if (dist >= 1) {
        session.moved = true;
        isLayerDrag.current = true;
        layerClicks.current = null;
      }

      if (session.pendingAltClone && !session.altCloned && dist >= 2) {
        const clonedIds = onAltDuplicate(session.targetIds);
        session.altCloned = true;
        if (clonedIds.length > 0) {
          session.targetIds = clonedIds;
          session.snapshots = session.snapshots.map((snap, idx) => ({
            ...snap,
            id: clonedIds[idx] ?? snap.id,
          }));
        }
      }

      if (session.snapshots.length === 0) return;

      if (session.snapshots.length === 1) {
        const snap = session.snapshots[0];
        const { dx: localDx, dy: localDy } = screenDeltaToLocalDelta(
          dxScreen,
          dyScreen,
          snap.parent.rotation,
          snap.parent.scale,
          session.zoom,
          snap.parent,
        );
        let rawX = snap.startX + localDx;
        let rawY = snap.startY + localDy;
        if (e.shiftKey) {
          if (Math.abs(localDx) >= Math.abs(localDy)) rawY = snap.startY;
          else rawX = snap.startX;
        }
        gestureDidMutateRef.current = true;
        if (e.altKey) {
          setSnapGuides({ x: null, y: null });
          const nextX = Math.round(rawX);
          const nextY = Math.round(rawY);
          snap.lastDx = nextX - snap.startX;
          snap.lastDy = nextY - snap.startY;
          onTransformLayer(snap.id, { x: nextX, y: nextY });
        } else {
          const siblingXs = [0];
          const siblingYs = [0];
          const movedLayer = layerMap.get(snap.id);
          for (const l of layers) {
            if (l.id !== snap.id && l.visible && l.parentId === movedLayer?.parentId) {
              const sp = resolveLayerProps(states, stateIndex, l.id);
              siblingXs.push(sp.x);
              siblingYs.push(sp.y);
            }
          }
          const sx = snapCoordinate(rawX, siblingXs);
          const sy = snapCoordinate(rawY, siblingYs);
          setSnapGuides({ x: sx.snappedTo, y: sy.snappedTo });
          snap.lastDx = sx.value - snap.startX;
          snap.lastDy = sy.value - snap.startY;
          onTransformLayer(snap.id, { x: sx.value, y: sy.value });
        }
        return;
      }

      gestureDidMutateRef.current = true;
      setSnapGuides({ x: null, y: null });
      const updates: Array<{ id: string; patch: Partial<LayerProps> }> = [];
      for (const snap of session.snapshots) {
        const { dx: localDx, dy: localDy } = screenDeltaToLocalDelta(
          dxScreen,
          dyScreen,
          snap.parent.rotation,
          snap.parent.scale,
          session.zoom,
          snap.parent,
        );
        let dX = localDx;
        let dY = localDy;
        if (e.shiftKey) {
          if (Math.abs(localDx) >= Math.abs(localDy)) dY = 0;
          else dX = 0;
        }
        const roundedDx = Math.round(dX);
        const roundedDy = Math.round(dY);
        snap.lastDx = roundedDx;
        snap.lastDy = roundedDy;
        updates.push({
          id: snap.id,
          patch: { x: Math.round(snap.startX + roundedDx), y: Math.round(snap.startY + roundedDy) },
        });
      }
      onBatchMoveLayers(updates);
      return;
    }

    if (session.kind === 'resize-layer') {
      const { dx: ldx, dy } = screenDeltaToLocalDelta(dxScreen, dyScreen,
        session.world.rotation, session.world.scale, session.zoom, session.world);
      const ldy = -dy;

      const signX = session.corner === 'ne' || session.corner === 'se' ? 1 : -1;
      const signY = session.corner === 'sw' || session.corner === 'se' ? 1 : -1;

      if (session.textSizing === 'auto-width' || session.textSizing === 'auto-height') {
        // Auto frames resize along the local X axis. Reflow determines height.
        if (Math.abs(ldx) < 1 && !gestureDidMutateRef.current) return;
        gestureDidMutateRef.current = true;
        const width = Math.max(16, Math.round(session.startWidth + signX * ldx * (e.altKey ? 2 : 1)));
        const shift = applySrtToPoint(session.local, { x: signX * (width - session.startWidth) / 2, y: 0 });
        onTransformLayer(session.layerId, { width,
          x: e.altKey ? session.startX : cleanNumber(session.startX + shift.x),
          y: e.altKey ? session.startY : cleanNumber(session.startY + shift.y),
        }, width === session.startWidth ? session.textSizing : 'auto-height');
        return;
      }

      gestureDidMutateRef.current = true;

      if (session.isGroup) {
        const rawSpan =
          Math.abs(ldx) >= Math.abs(ldy)
            ? session.startWidth + signX * ldx * (e.altKey ? 2 : 1)
            : session.startHeight + signY * ldy * (e.altKey ? 2 : 1);
        const ratio = Math.max(0.1, rawSpan / Math.max(16, Math.abs(ldx) >= Math.abs(ldy) ? session.startWidth : session.startHeight));
        const nextScale = cleanNumber(clamp(session.startScale * ratio, 0.1, 8), 1000);
        if (e.altKey) {
          onTransformLayer(session.layerId, { scale: nextScale });
        } else {
          const factorDelta = (nextScale - session.startScale) / Math.max(0.05, session.startScale);
          const localShiftX = (signX * session.startWidth * factorDelta * session.startScale) / 2;
          const localShiftY = (signY * session.startHeight * factorDelta * session.startScale) / 2;
          const shift = applySrtToPoint({ ...session.local, scale: 1 }, { x: localShiftX, y: -localShiftY });
          onTransformLayer(session.layerId, {
            scale: nextScale,
            x: Math.round(session.startX + shift.x),
            y: Math.round(session.startY + shift.y),
          });
        }
        return;
      }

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
        const localShiftX = (signX * dw) / 2;
        const localShiftY = (signY * dh) / 2;
        const shift = applySrtToPoint({ ...session.local, scale: session.isText ? session.startScale : 1 },
          { x: localShiftX, y: -localShiftY });
        onTransformLayer(session.layerId, {
          width: nextW,
          height: nextH,
          x: Math.round(session.startX + shift.x),
          y: Math.round(session.startY + shift.y),
        });
      }
      return;
    }

    if (session.kind === 'marquee') {
      const artEl = artboardRef.current;
      if (!artEl) return;
      const dist = Math.hypot(dxScreen, dyScreen);
      if (dist < 3) return;
      const curr = clientToCanvasCartesian(e.clientX, e.clientY, artEl.getBoundingClientRect(), viewport);
      const minX = Math.min(session.startCanvas.x, curr.x);
      const maxX = Math.max(session.startCanvas.x, curr.x);
      const minY = Math.min(session.startCanvas.y, curr.y);
      const maxY = Math.max(session.startCanvas.y, curr.y);
      const box: BoundingBox2D = {
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
      };
      setMarqueeBox(box);
      const hits = findLayersIntersectingMarquee(layers, states, stateIndex, box, enteredGroupId);
      const nextIds = session.additive
        ? Array.from(new Set([...session.initialIds, ...hits]))
        : hits;
      onSelect(
        nextIds.length > 0
          ? { type: 'layers', ids: nextIds, anchorId: nextIds[0] }
          : { type: 'none' },
      );
      return;
    }

    if (session.kind === 'draw-shape') {
      const artEl = artboardRef.current;
      if (!artEl) return;
      const curr = clientToCanvasCartesian(e.clientX, e.clientY, artEl.getBoundingClientRect(), viewport);
      const minX = Math.min(session.startCanvas.x, curr.x);
      const maxX = Math.max(session.startCanvas.x, curr.x);
      const minY = Math.min(session.startCanvas.y, curr.y);
      const maxY = Math.max(session.startCanvas.y, curr.y);
      setDrawBox({
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
      });
    }
  }

  function endDrag(e?: React.PointerEvent<HTMLDivElement>) {
    if (e?.type === 'pointercancel') layerClicks.current = null;
    if (e && penEnabled) pen.end(e);
    if (e && editingPoints) pointEditor.end(e);
    const session = dragRef.current;
    if (!session) return;
    if (session.kind === 'draw-text') {
      if (e && session.pointerId !== e.pointerId) return;
      dragRef.current = null;
      setTextSketch(null);
      if (e?.type === 'pointerup' && activeTool === 'text' && session.stateId === activeState.id) {
        const { startLocal, parentId } = session;
        const isDrag = Math.hypot(e.clientX - session.startClientX, e.clientY - session.startClientY) >= 4;
        setTextPlacement({ ...(isDrag ? textFrameAt(session, e) : {
          x: startLocal.x, y: startLocal.y,
          width: 1, height: 1, parentId, sizing: 'auto-width' as const,
        }), stateIndex });
      }
      return;
    }
    dragRef.current = null;
    setSnapGuides({ x: null, y: null });

    if (session.kind === 'move-layers') {
      if (session.altCloned && session.snapshots[0]) {
        onRecordDuplicationDisplacement(
          session.snapshots[0].lastDx ?? 0,
          session.snapshots[0].lastDy ?? 0,
        );
      }
      onEndGesture(gestureDidMutateRef.current);
      gestureDidMutateRef.current = false;
    } else if (session.kind === 'move-root' || session.kind === 'resize-layer') {
      onEndGesture(gestureDidMutateRef.current);
      gestureDidMutateRef.current = false;
    } else if (session.kind === 'marquee') {
      const dist = e
        ? Math.hypot(e.clientX - session.startClientX, e.clientY - session.startClientY)
        : 0;
      if (dist < 3 && !session.additive) {
        onEnterGroup(null);
        onSelect({ type: 'none' });
      }
      setMarqueeBox(null);
    } else if (session.kind === 'draw-shape') {
      const artEl = artboardRef.current;
      const rootSrt = {
        x: rootProps.x,
        y: rootProps.y,
        rotation: rootProps.rotation,
        scale: rootProps.scale || 1,
      };
      if (artEl && e) {
        const endCanvas = clientToCanvasCartesian(
          e.clientX,
          e.clientY,
          artEl.getBoundingClientRect(),
          viewport,
        );
        const w = Math.abs(endCanvas.x - session.startCanvas.x);
        const h = Math.abs(endCanvas.y - session.startCanvas.y);
        const centerCanvas =
          w >= 6 || h >= 6
            ? {
                x: (session.startCanvas.x + endCanvas.x) / 2,
                y: (session.startCanvas.y + endCanvas.y) / 2,
              }
            : endCanvas;
        const rel = relativeSrt(rootSrt, { ...centerCanvas, rotation: 0, scale: 1 }).srt;
        onCreateDrawnShape(session.shapeType, {
          x: Math.round(rel.x),
          y: Math.round(rel.y),
          ...(w >= 6 || h >= 6
            ? {
                width: Math.max(16, Math.round(w / Math.max(0.1, rootSrt.scale))),
                height: Math.max(16, Math.round(h / Math.max(0.1, rootSrt.scale))),
              }
            : {}),
        });
      }
      setDrawBox(null);
    }

    cancelPendingEndDrag();
    endDragRafRef.current = requestAnimationFrame(() => {
      endDragRafRef.current = null;
      artboardRef.current?.classList.remove('is-dragging');
      setDragging(false);
    });
  }

  const canvasCursor = preview ? undefined
    : dragRef.current?.kind === 'pan-viewport' ? 'panning'
    : spacePanning ? 'pan'
    : penEnabled && pen.closing ? 'pen-close'
    : pointEditor.cursor ? pointEditor.cursor
    : activeTool;
  const zoomPct = Math.round(viewport.zoom * 100);
  const contrast = useMemo(() => resolveBoardContrast(boardBackground), [boardBackground]);
  const cursor = useMemo(() => boardCursor(canvasCursor, contrast.ink, contrast.edge), [canvasCursor, contrast]);

  return (
    <div
      className="workspace"
      style={{
        '--composition-root-transition': componentTransitions.root,
        '--composition-layer-transition': componentTransitions.layer,
        '--composition-shape-transition': componentTransitions.shape,
        '--composition-path-transition': componentTransitions.path,
      } as React.CSSProperties}
    >
      <div className="canvas-stage-shell">
        <div
          ref={artboardRef}
          className={'artboard' + (preview ? ' is-preview' : dragging ? ' is-dragging' : '')}
          data-canvas-cursor={canvasCursor}
          style={{
            '--board-background': boardBackground,
            '--board-ink': contrast.ink,
            '--board-edge': contrast.edge,
            '--board-label': contrast.ink,
            cursor,
            backgroundPosition: `calc(50% + ${viewport.panX}px) calc(50% + ${viewport.panY}px)`,
            backgroundSize: `${Math.max(8, 16 * viewport.zoom)}px ${Math.max(8, 16 * viewport.zoom)}px`,
          } as React.CSSProperties}
          onPointerDownCapture={event => {
            textExitPointer.current = false;
            const editor = event.currentTarget.querySelector<HTMLTextAreaElement>('.native-text-input');
            if (editor && event.target instanceof Node && !editor.contains(event.target)) {
              textExitPointer.current = true;
              event.preventDefault();
              event.stopPropagation();
              editor.blur();
            }
          }}
          onClickCapture={event => {
            if (!textExitPointer.current) return;
            textExitPointer.current = false;
            event.stopPropagation();
            event.preventDefault();
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={event => {
            if (dragRef.current?.kind === 'draw-text') endDrag(event);
          }}
          onPointerDown={handleArtboardPointerDown}
          onPointerLeave={() => {
            layerClicks.current = null;
            pen.leave();
            pointEditor.leave();
          }}
        >
        {/* Cartesian coordinate axes centered at (0, 0) in viewport space */}
        <div className="cartesian-overlay" data-canvas-bg="true" aria-hidden="true">
          <span
            className="axis-line axis-x"
            style={!preview ? { top: `calc(50% + ${viewport.panY}px)` } : undefined}
          />
          <span
            className="axis-line axis-y"
            style={!preview ? { left: `calc(50% + ${viewport.panX}px)` } : undefined}
          />
          <span
            className="origin-dot"
            style={
              !preview
                ? {
                    left: `calc(50% + ${viewport.panX}px)`,
                    top: `calc(50% + ${viewport.panY}px)`,
                  }
                : undefined
            }
          />
          <span className="axis-tag axis-tag-pos-y">+Y</span>
          <span className="axis-tag axis-tag-neg-y">-Y</span>
          <span className="axis-tag axis-tag-neg-x">-X</span>
          <span className="axis-tag axis-tag-pos-x">+X</span>
          <span
            className="origin-label"
            style={
              !preview
                ? {
                    left: `calc(50% + ${viewport.panX + 7}px)`,
                    top: `calc(50% + ${viewport.panY + 5}px)`,
                  }
                : undefined
            }
          >
            (0, 0)
          </span>
        </div>

        {/* Snap guide highlights */}
        {!preview && snapGuides.x !== null && (
          <span
            className="snap-guide snap-guide-x"
            aria-hidden="true"
            style={{
              left: `calc(50% + ${viewport.panX + (rootProps.x + snapGuides.x * (rootProps.scale || 1)) * viewport.zoom}px)`,
            }}
          />
        )}
        {!preview && snapGuides.y !== null && (
          <span
            className="snap-guide snap-guide-y"
            aria-hidden="true"
            style={{
              top: `calc(50% + ${viewport.panY + (-rootProps.y - snapGuides.y * (rootProps.scale || 1)) * viewport.zoom}px)`,
            }}
          />
        )}

        <div className="canvas-hud" onPointerDown={e => e.stopPropagation()}>
          <span className="canvas-label">
            {preview
              ? `Live preview · ${liveState.name}`
              : enteredGroupId && layerMap.get(enteredGroupId)
                ? `${activeState.name} · Editing ${layerMap.get(enteredGroupId)!.name}`
                : activeState.name}
          </span>
          {!preview && (
            <div className="canvas-hud-right">
              <span className="coord-pill" aria-live="polite">
                {selectedIds.length > 1
                  ? `${selectedIds.length} selected`
                  : selectedLayerProps && hasRootOffset
                    ? `X: ${activeCoords.x} · Y: ${activeCoords.y} (Root ${rootProps.x}, ${rootProps.y})`
                    : selection.type === 'none'
                      ? 'X: — · Y: —'
                      : `X: ${activeCoords.x} · Y: ${activeCoords.y}`}
              </span>
              <div className="zoom-hud-group" role="group" aria-label="Canvas zoom controls">
                <button
                  type="button"
                  className="zoom-hud-btn"
                  aria-label="Zoom out"
                  title="Zoom out (Ctrl+-)"
                  onClick={() =>
                    onChangeViewport(prev => zoomViewportAtCenter(prev, prev.zoom / 1.25))
                  }
                >
                  <Icon name="remove" size="compact" />
                </button>
                <button
                  type="button"
                  className="zoom-hud-pct"
                  aria-label={`Zoom level ${zoomPct}%`}
                  title="Reset zoom & pan to 100% (Ctrl+0)"
                  onClick={() => onChangeViewport(INITIAL_VIEWPORT)}
                >
                  {zoomPct}%
                </button>
                <button
                  type="button"
                  className="zoom-hud-btn"
                  aria-label="Zoom in"
                  title="Zoom in (Ctrl+=)"
                  onClick={() =>
                    onChangeViewport(prev => zoomViewportAtCenter(prev, prev.zoom * 1.25))
                  }
                >
                  <Icon name="add" size="compact" />
                </button>
                <button
                  type="button"
                  className="zoom-hud-action"
                  aria-label="Fit artwork"
                  title="Fit artwork (Shift+1)"
                  onClick={onFitArtwork}
                >
                  <Icon name="fitScreen" size={13} />
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    className="zoom-hud-action"
                    aria-label="Zoom to selection"
                    title="Zoom to selection (Shift+2)"
                    onClick={onZoomToSelection}
                  >
                    <Icon name="fitSelection" size="compact" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {preview ? (
          <button
            type="button"
            className={'preview-hit' + (motionEngine !== 'css' ? ' is-js-engine' : '')}
            data-preview-engine={motionEngine}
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
          <div
            className="canvas-viewport"
            data-canvas-bg="true"
            style={{
              transform: `translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`,
            }}
          >
            <ComponentComposition
              layers={displayLayers}
              states={displayStates}
              stateIndex={stateIndex}
              interactive
              selectedIds={editingPoints || penContinuation ? [] : selectedIds}
              rootSelected={selection.type === 'root'}
              enteredGroupId={enteredGroupId}
              enteringLayerIds={enteringLayerIds}
              onLayerEnterComplete={onLayerEnterComplete}
              onPointerDownRoot={handlePointerDownRoot}
              onPointerDownLayer={handlePointerDownLayer}
              onClickLayer={handleClickLayer}
              textEditLayerId={textEditLayerId}
              onFinishTextEdit={onFinishTextEdit}
              onRichTextDraft={onRichTextDraft}
              onRichTextHistory={onRichTextHistory}
              textPlacement={textPlacement}
              textSketch={textSketch}
              onFinishTextPlacement={(content, size) => {
                if (!textPlacement) return;
                setTextPlacement(null);
                if (textPlacement.sizing !== 'auto-width') onFinishTextPlacement(textPlacement, content);
                else if (size) onFinishTextPlacement({ ...textPlacement, ...size,
                  x: cleanNumber(textPlacement.x + size.width / 2),
                  y: cleanNumber(textPlacement.y - size.height / 2) }, content);
              }}
              onPointerDownHandle={handlePointerDownHandle}
            />
            {gradientKey && gradientDefinition && gradientProps && gradientWorld &&
              Math.abs(gradientWorld.scale) > 1e-6 && gradientLayer && gradientPaint?.kind === 'gradient' &&
              <GradientOverlay key={gradientKey} gradient={gradientDefinition} draft={gradientDraftValue}
                world={gradientWorldFrame || gradientWorld} zoom={viewport.zoom} width={svgGradientOverlay?.width ?? gradientProps.width} height={svgGradientOverlay?.height ?? gradientProps.height}
                unitsWidth={svgGradientOverlay?.unitsWidth ?? gradientBounds?.width ?? Math.max(8, gradientProps.width)}
                unitsHeight={svgGradientOverlay?.unitsHeight ?? gradientBounds?.height ?? Math.max(8, gradientProps.height)}
                onDraft={definition => setGradientDraft(definition ? { key: gradientKey, definition } : null)}
                onCommit={definition => onCommitGradient(gradientLayer.id, { [paintProp]: { ...gradientPaint, definition } })} />}
            {pen.worldDraft && <VectorOverlay paths={[pen.worldDraft]} zoom={viewport.zoom} tail={pen.tail} closing={pen.closing} draft />}
            {editingPoints && <VectorOverlay paths={pointEditor.paths} zoom={viewport.zoom}
              selectedIds={pointEdit?.anchorIds} insertion={pointEditor.insertion} />}

            {marqueeBox && (
              <div
                className="marquee-selection-box"
                aria-hidden="true"
                style={{
                  width: `${marqueeBox.width}px`,
                  height: `${marqueeBox.height}px`,
                  marginLeft: `${marqueeBox.minX}px`,
                  marginTop: `${-marqueeBox.maxY}px`,
                }}
              />
            )}

            {drawBox && (
              <div
                className="shape-draw-box"
                aria-hidden="true"
                style={{
                  width: `${Math.max(2, drawBox.width)}px`,
                  height: `${Math.max(2, drawBox.height)}px`,
                  marginLeft: `${drawBox.minX}px`,
                  marginTop: `${-drawBox.maxY}px`,
                }}
              />
            )}
          </div>
        )}
        </div>
        {!preview && canvasOverlay}
      </div>

      <div className="state-strip" role="group" aria-label="Component states">
        {states.map((item, i) => {
          const triggerCount = resolveStateInteractions(item, states).filter(r => r.trigger !== 'none').length;
          const isActive = preview ? i === previewStateIndex : i === stateIndex;
          return (
            <div
              key={item.id}
              className={'state-pill-wrap' + (isActive ? ' is-selected' : '')}
            >
              <button
                type="button"
                className="state-option"
                aria-pressed={isActive}
                title={item.isBase ? `${item.name} · Base state` : item.name}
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
                <span className="state-option-label">{item.name}</span>
              </button>

              {!preview && (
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
              {!item.isBase && states.length > 1 && !preview && (
                <button
                  type="button"
                  className="state-delete-btn"
                  aria-label={`Delete ${item.name} state`}
                  title={`Delete ${item.name}`}
                  onClick={() => onDeleteState(item.id)}
                >
                  <Icon name="close" size={11} />
                </button>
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
            <Icon name="add" size={18} />
          </span>
          <span>Add state</span>
        </button>
      </div>
    </div>
  );
}
