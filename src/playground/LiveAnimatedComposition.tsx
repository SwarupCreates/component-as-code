import { GlyphStroke, glyphPen } from './GlyphStroke';
import { paintSiblings, reflectArtwork } from './reflectArtwork';
import { NativeText } from './NativeText';
import { loadAuthoredFace } from './authoredFontFace';
import { hasStateText, textTransitionProperties, resolveStateText, stateTextTracks } from './stateTypography';
import { hasIntrinsicTextFrame, resolveTextFill } from './nativeTextModel';
import { CornerSvg } from './CornerSvg';
import React, { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { useLayoutMotion } from '../motion';
import { AnimatePresence, m, type Transition } from 'motion/react';
import type { AnimationParams, JSAnimation } from 'animejs';
import { resolveLayerTimings } from './layerTiming';
import { compileStrokeContours, hasStrokeTrim, hasStrokePattern, resolveStrokePattern, patternTransitionProperties, trimTransitionProperties } from './strokeTrim';
import { hasStatePathGeometry, pathTopology } from './vectorPath';
import { NativePaintLayers } from './NativePaintLayers';
import { artworkPaintFrames } from './artworkPaint';
import { SvgArtworkOverride } from './SvgArtworkOverride';
import { nativePaintFrames, nativePaintId, nativeStrokeIds } from './nativePaint';
import { TrimmedVectorStroke } from './TrimmedVectorStroke';
import { transformStyle, hasArtworkReflection } from './composition';
import { flattenVisibleInTreeOrder, getGroupChildren, getRootLayers } from './hierarchy';
import {
  isSpringEasing,
  resolveBezierTuple,
  resolveSpringConfig,
  transitionToCssTiming,
} from './motionMath';
import { renderGraphicNodes, type AnimeSvgShapeTarget } from './renderGraphicNodes';
import { resolveSvgAppearance, type ResolvedSvgAppearance } from './svgPaint';
import {
  buildLayerVectorGeometry,
  isBoxShape,
  needsVectorStrokeJoin,
  resolveEffectiveCornerRadius,
  resolveRenderedLayerProps,
  resolveShapeType,
  samePathTopology,
} from './shapes';
import type { ActiveTransition } from './useStateMachine';
import {
  clamp,
  resolveLayerFillPaint,
  resolveLayerStrokePaint,
  resolveRootProps,
  vectorPaintToCss,
  type ComponentState,
  type LayerBase,
  type NativeTextLayer,
  type MotionEngine,
  type TransitionConfig,
} from './types';

function formatMotionTransform({
  x,
  y,
  rotate,
  scale,
}: {
  x?: string | number;
  y?: string | number;
  rotate?: string | number;
  scale?: string | number;
}) {
  const tx = typeof x === 'number' ? `${x}px` : x ?? '0px';
  const ty = typeof y === 'number' ? `${y}px` : y ?? '0px';
  const rot = typeof rotate === 'number' ? `${rotate}deg` : rotate ?? '0deg';
  const sc = scale ?? 1;
  return `translate(${tx}, ${ty}) rotate(${rot}) scale(${sc})`;
}

function directionOffset(config: TransitionConfig, sign: 1 | -1): { dx: number; dy: number } {
  const dist = 72 * sign;
  switch (config.direction ?? 'right') {
    case 'left':
      return { dx: -dist, dy: 0 };
    case 'right':
      return { dx: dist, dy: 0 };
    case 'top':
      return { dx: 0, dy: -dist };
    case 'bottom':
      return { dx: 0, dy: dist };
  }
}

function toMotionTransition(config: TransitionConfig, delayMs: number, reduceMotion: boolean): Transition {
  if (reduceMotion || config.animation === 'instant') {
    return { duration: 0, delay: 0 };
  }
  const delay = Math.max(0, delayMs) / 1000;
  if (isSpringEasing(config.easing)) {
    const spring = resolveSpringConfig(config);
    return {
      type: 'spring',
      stiffness: spring.stiffness,
      damping: spring.damping,
      mass: spring.mass,
      delay,
    };
  }
  return {
    type: 'tween',
    ease: resolveBezierTuple(config),
    duration: Math.max(0.01, config.durationMs / 1000),
    delay,
  };
}

function cssTimingSuffix(config: TransitionConfig, delayMs: number, reduceMotion: boolean) {
  if (reduceMotion || config.animation === 'instant') return null;
  const css = transitionToCssTiming(config);
  return css.durationMs > 0 || delayMs > 0 ? css.durationMs + 'ms ' + css.timingFunction + ' ' + delayMs + 'ms' : null;
}

function cssPropertiesTransition(properties: string[], timing: string | null) {
  return timing ? properties.map(property => property + ' ' + timing).join(', ') : 'none';
}

function AnimatedStateText({ layer, states, stateIndex, paint, timing }: {
  layer: NativeTextLayer; states: ComponentState[]; stateIndex: number;
  paint: ReturnType<typeof resolveTextFill>; timing: string | null;
}) {
  const resolved = resolveStateText(layer, states, stateIndex);
  useEffect(() => {
    for (const state of states) {
      const props = state.layers[layer.id];
      if (props?.textFont) void loadAuthoredFace(props.textFont);
      for (const run of props?.textRuns ?? []) if (run.style.font) void loadAuthoredFace(run.style.font);
    }
  }, [states, layer.id]);
  const authored = hasStateText(layer, states);
  const transition = authored ? cssPropertiesTransition(textTransitionProperties, timing) : undefined;
  const content = <NativeText key={JSON.stringify([resolved.font?.family, resolved.font?.style, resolved.font?.localAsset?.id])}
    text={resolved.text} font={resolved.font} typography={resolved.typography}
    runs={stateTextTracks(layer, resolved, states, paint)} paint={paint} animation={layer.animation}
    triggerKey={stateIndex} transition={transition} />;
  if (!states.some(state => state.layers[layer.id]?.strokeWidth)) return content;
  return <GlyphStroke {...glyphPen(resolveRenderedLayerProps(states, stateIndex, layer))} timing={timing}>{content}</GlyphStroke>;
}


function StaticLayerArtwork({
  layer,
  instance,
  appearance,
  states,
  stateIndex,
  artworkTiming,
  artworkTween,
  animateSvgPaths,
  motionTransition,
  cssTransition,
  cssOpacityTransition,
  onAnimePreserveGroupRef,
  onAnimeOverrideGroupRef,
  onAnimeShapeTarget,
  onAnimeFallbackPath,
}: {
  layer: LayerBase;
  instance: string;
  appearance: ResolvedSvgAppearance;
  states: ComponentState[];
  stateIndex: number;
  artworkTiming?: string;
  artworkTween?: React.ComponentProps<typeof SvgArtworkOverride>['tween'];
  animateSvgPaths: boolean;
  motionTransition?: Transition;
  cssTransition?: string;
  cssOpacityTransition?: string;
  onAnimePreserveGroupRef?: (el: SVGGElement | null) => void;
  onAnimeOverrideGroupRef?: (el: SVGGElement | null) => void;
  onAnimeShapeTarget?: (target: AnimeSvgShapeTarget) => void;
  onAnimeFallbackPath?: (idx: number, el: SVGPathElement | null) => void;
}) {
  if (!layer.graphic) return null;
  const prefix = `${instance}-${layer.id}-`;
  const strokeAttr =
    appearance.svgStrokeWidth > 0 && appearance.strokePaint.kind !== 'none'
      ? appearance.strokeCss
      : 'none';

  if (layer.graphic.nodes?.length) {
    const artwork = artworkPaintFrames(layer, states);
    const preserveUnsupported = Boolean(artwork && !artwork.plan.targets.size);
    const override = artwork && !preserveUnsupported ? <SvgArtworkOverride nodes={layer.graphic.nodes} prefix={prefix}
      id={nativePaintId(instance, layer.id) + '-artwork'} plan={artwork.plan} frames={artwork.frames[stateIndex]}
      timing={artworkTiming} motion={animateSvgPaths && motionTransition ? m : undefined}
      motionTiming={motionTransition} tween={artworkTween} /> : null;
    if (appearance.hasMixedModesAcrossStates && !preserveUnsupported) {
      const preserveOp = appearance.mode === 'preserve' ? 1 : 0;
      const overrideOp = appearance.mode === 'override' ? 1 : 0;

      if (animateSvgPaths && motionTransition) {
        return (
          <svg
            className="icon-surface"
            viewBox={layer.graphic.viewBox}
            preserveAspectRatio={layer.graphic.preserveAspectRatio}
            aria-hidden="true"
          >
            {renderGraphicNodes(layer.graphic.nodes, prefix, {
              appearance,
              modeOverride: 'preserve',
              nodeFilter: 'defs-only',
              keepDefinitionGroups: Boolean(override),
            })}
            <m.g
              initial={false}
              animate={{ opacity: preserveOp }}
              transition={motionTransition}
              style={{ pointerEvents: preserveOp ? 'auto' : 'none' }}
            >
              {renderGraphicNodes(layer.graphic.nodes, prefix, {
                appearance,
                modeOverride: 'preserve',
                nodeFilter: 'visual-only',
                animateShapes: true,
                motionTransition,
              })}
            </m.g>
            <m.g
              initial={false}
              animate={{ opacity: overrideOp }}
              transition={motionTransition}
              style={{ pointerEvents: overrideOp ? 'auto' : 'none' }}
            >
              {override ?? renderGraphicNodes(layer.graphic.nodes, prefix, {
                appearance,
                modeOverride: 'override',
                nodeFilter: 'visual-only',
                animateShapes: true,
                motionTransition,
              })}
            </m.g>
          </svg>
        );
      }

      if (onAnimePreserveGroupRef || onAnimeOverrideGroupRef) {
        return (
          <svg
            className="icon-surface"
            viewBox={layer.graphic.viewBox}
            preserveAspectRatio={layer.graphic.preserveAspectRatio}
            aria-hidden="true"
          >
            {renderGraphicNodes(layer.graphic.nodes, prefix, {
              appearance,
              modeOverride: 'preserve',
              nodeFilter: 'defs-only',
              keepDefinitionGroups: Boolean(override),
              onAnimeTarget: onAnimeShapeTarget,
            })}
            <g ref={onAnimePreserveGroupRef}>
              {renderGraphicNodes(layer.graphic.nodes, prefix, {
                appearance,
                modeOverride: 'preserve',
                nodeFilter: 'visual-only',
                onAnimeTarget: onAnimeShapeTarget,
              })}
            </g>
            <g ref={onAnimeOverrideGroupRef}>
              {override ?? renderGraphicNodes(layer.graphic.nodes, prefix, {
                appearance,
                modeOverride: 'override',
                nodeFilter: 'visual-only',
                onAnimeTarget: onAnimeShapeTarget,
              })}
            </g>
          </svg>
        );
      }

      return (
        <svg
          className="icon-surface"
          viewBox={layer.graphic.viewBox}
          preserveAspectRatio={layer.graphic.preserveAspectRatio}
          aria-hidden="true"
        >
          {renderGraphicNodes(layer.graphic.nodes, prefix, {
            appearance,
            modeOverride: 'preserve',
            nodeFilter: 'defs-only',
            keepDefinitionGroups: Boolean(override),
          })}
          <g
            style={{
              opacity: preserveOp,
              transition: cssOpacityTransition,
              pointerEvents: preserveOp ? 'auto' : 'none',
            }}
          >
            {renderGraphicNodes(layer.graphic.nodes, prefix, {
              appearance,
              modeOverride: 'preserve',
              nodeFilter: 'visual-only',
              cssShapeTransition: cssTransition,
            })}
          </g>
          <g
            style={{
              opacity: overrideOp,
              transition: cssOpacityTransition,
              pointerEvents: overrideOp ? 'auto' : 'none',
            }}
          >
            {override ?? renderGraphicNodes(layer.graphic.nodes, prefix, {
              appearance,
              modeOverride: 'override',
              nodeFilter: 'visual-only',
              cssShapeTransition: cssTransition,
            })}
          </g>
        </svg>
      );
    }

    return (
      <svg
        className="icon-surface"
        viewBox={layer.graphic.viewBox}
        preserveAspectRatio={layer.graphic.preserveAspectRatio}
        aria-hidden="true"
      >
        {override ? <>
          {renderGraphicNodes(layer.graphic.nodes, prefix, { nodeFilter: 'defs-only', keepDefinitionGroups: true })}
          {override}
        </> : renderGraphicNodes(layer.graphic.nodes, prefix, {
          appearance,
          modeOverride: preserveUnsupported ? 'preserve' : undefined,
          animateShapes: animateSvgPaths,
          motionTransition,
          cssShapeTransition: cssTransition,
          onAnimeTarget: onAnimeShapeTarget,
        })}
      </svg>
    );
  }

  return (
    <svg
      className="icon-surface"
      viewBox={layer.graphic.viewBox}
      preserveAspectRatio={layer.graphic.preserveAspectRatio}
      aria-hidden="true"
    >
      {layer.graphic.paths.map((d, i) =>
        animateSvgPaths && motionTransition ? (
          <m.path
            key={i}
            d={d}
            initial={false}
            animate={{
              fill: appearance.fillCss,
              stroke: strokeAttr,
              strokeWidth: appearance.svgStrokeWidth,
            }}
            transition={motionTransition}
            strokeLinejoin={appearance.strokeLinejoin}
            strokeLinecap={appearance.strokeLinecap}
          />
        ) : (
          <path
            key={i}
            ref={onAnimeFallbackPath ? el => onAnimeFallbackPath(i, el) : undefined}
            d={d}
            fill={onAnimeFallbackPath ? undefined : appearance.fillCss}
            stroke={onAnimeFallbackPath ? undefined : strokeAttr}
            strokeWidth={onAnimeFallbackPath ? undefined : appearance.svgStrokeWidth}
            strokeLinejoin={appearance.strokeLinejoin}
            strokeLinecap={appearance.strokeLinecap}
            style={cssTransition ? { transition: cssTransition } : undefined}
          />
        ),
      )}
    </svg>
  );
}

function FramerAnimatedComposition({
  layers,
  states,
  stateIndex,
  activeTransition,
  reduceMotion,
}: {
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  activeTransition: ActiveTransition;
  reduceMotion: boolean;
}) {
  const root = resolveRootProps(states, stateIndex);
  const activeState = states[stateIndex] ?? states[0];
  const instance = useId();
  const rootLayers = getRootLayers(layers).filter(l => l.visible);
  const { config, delayMs, directionSign } = activeTransition;
  const tx = toMotionTransition(config, delayMs, reduceMotion);
  const isSmart = config.animation === 'smart-animate' || config.animation === 'instant';

  const timings = resolveLayerTimings(layers, config, directionSign, delayMs);
  const renderMotionLayer = (layer: LayerBase): React.ReactNode => {
    const resolved = timings.get(layer.id);
    const layerTx = resolved
      ? toMotionTransition(resolved.motion.config, resolved.motion.delayMs, reduceMotion)
      : isSmart ? tx : { duration: 0 };
    const frameTx = resolved
      ? { default: layerTx, opacity: toMotionTransition(resolved.opacity.config, resolved.opacity.delayMs, reduceMotion) }
      : layerTx;
    const effectTiming = cssTimingSuffix(resolved?.motion.config ?? config, resolved?.motion.delayMs ?? delayMs, reduceMotion || !isSmart);
    const props = resolveRenderedLayerProps(states, stateIndex, layer);
    const layerOpacity = clamp(props.opacity ?? 1, 0, 1);

    if (layer.kind === 'group') {
      const children = getGroupChildren(layers, layer.id).filter(c => c.visible);
      return (
        <m.div
          key={layer.id}
          className="canvas-layer is-group"
          initial={false}
          animate={{
            x: props.x,
            y: -props.y,
            rotate: props.rotation,
            scale: props.scale,
            opacity: layerOpacity,
            width: props.width,
            height: props.height,
            marginLeft: -props.width / 2,
            marginTop: -props.height / 2,
          }}
          transformTemplate={formatMotionTransform}
          transition={frameTx}
        >
          {reflectArtwork(states, layers, layer, props, paintSiblings(states,layers,children,renderMotionLayer), effectTiming)}
        </m.div>
      );
    }

    const shapeType = resolveShapeType(layer);
    const fillPaint = resolveLayerFillPaint(props);
    const strokePaint = resolveLayerStrokePaint(props);
    const fillCss = vectorPaintToCss(fillPaint);
    const strokeCss = vectorPaintToCss(strokePaint);
    const frames = nativePaintFrames(states, layer);
    const patterned = hasStrokePattern(states, layer.id);
    const svgAppearance = layer.kind === 'icon' ? resolveSvgAppearance(layer, states, stateIndex) : null;

    return (
      <m.div
        key={layer.id}
        className={'canvas-layer' + (layer.kind === 'icon' ? ' is-icon' : ' is-shape')}
        initial={false}
        animate={{
          x: props.x,
          y: -props.y,
          rotate: props.rotation,
          scale: props.scale,
          opacity: layerOpacity,
          width: props.width,
          height: props.height,
          marginLeft: -props.width / 2,
          marginTop: -props.height / 2,
        }}
        transformTemplate={formatMotionTransform}
        transition={frameTx}
      >
        {reflectArtwork(states, layers, layer, props, <>
        {layer.kind === 'text' ? <AnimatedStateText layer={layer} states={states} stateIndex={stateIndex} paint={resolveTextFill(props)}
          timing={cssTimingSuffix(resolved?.motion.config ?? config, resolved?.motion.delayMs ?? delayMs, reduceMotion || !isSmart)} /> : (layer.kind === 'shape' || layer.kind === 'path') ? (
          (layer.kind === 'shape' && isBoxShape(shapeType) && !frames && !needsVectorStrokeJoin(states, layer) && !hasArtworkReflection(states, layer.id)) ? (
            <m.div
              className="shape-surface"
              initial={false}
              animate={{
                backgroundColor: fillPaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : fillCss,
                borderColor: strokePaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : strokeCss,
                borderWidth: strokePaint.kind === 'none' ? 0 : props.strokeWidth,
                borderRadius: resolveEffectiveCornerRadius(shapeType, props),
              }}
              style={{ borderStyle: 'solid' }}
              transition={layerTx}
            />
          ) : (() => {
            const geometry = layer.kind === 'path' ? props.pathGeometry ?? layer.geometry : null;
            const morphable = geometry && hasStatePathGeometry(states, layer.id);
            const geom = buildLayerVectorGeometry(layer, props, Boolean(morphable));
            const trimmed = layer.kind === 'path' && hasStrokeTrim(states, layer.id);
            const patternTiming = cssTimingSuffix(resolved?.motion.config ?? config, resolved?.motion.delayMs ?? delayMs, reduceMotion || !isSmart);
            const transition = cssPropertiesTransition(trimTransitionProperties, patternTiming);
            const tracks = frames?.[stateIndex] ?? frames?.[0];
            const id = tracks ? nativePaintId(instance, layer.id) : undefined;
            const pattern = patterned && !trimmed ? resolveStrokePattern(props) : undefined;
            const paths = <>
                <m.path
                  id={id ? id + '-path' : undefined}
                  initial={false}
                  animate={{
                    d: geom.d,
                    fill: id ? undefined : geom.isOpen ? 'none' : fillCss,
                    stroke: id ? undefined :
                      !trimmed && (geom.minimumStroke || props.strokeWidth > 0) && strokePaint.kind !== 'none'
                        ? strokeCss
                        : 'none',
                    strokeWidth: strokePaint.kind === 'none' ? 0 : Math.max(geom.minimumStroke, props.strokeWidth),
                  }}
                  className={pattern ? 'shape-pattern-stroke' : undefined}
                  style={pattern ? { ...pattern, transition: cssPropertiesTransition(['stroke-dasharray', 'stroke-dashoffset'], patternTiming) } : undefined}
                  fillRule={geom.fillRule}
                  strokeLinecap={props.strokeLinecap ?? 'round'}
                  strokeLinejoin={props.strokeLinejoin ?? 'round'}
                  transition={layerTx}
                />
                {!trimmed && geom.openD && <m.path id={id ? id + '-open' : undefined} d={geom.openD} fill="none" initial={false}
                  className={pattern ? 'shape-pattern-stroke' : undefined}
                  style={pattern ? { ...pattern, transition: cssPropertiesTransition(['stroke-dasharray', 'stroke-dashoffset'], patternTiming) } : undefined}
                  animate={{ d: geom.openD, stroke: id ? undefined : strokePaint.kind === 'none' ? 'none' : strokeCss, strokeWidth: props.strokeWidth }}
                  strokeLinecap={props.strokeLinecap ?? 'round'} strokeLinejoin={props.strokeLinejoin ?? 'round'}
                  transition={layerTx} />}
                {trimmed && <TrimmedVectorStroke paintId={id} geometry={geometry!} props={props} transition={transition} morph={morphable ? layerTx : undefined} patterned={patterned} patternTiming={patternTiming ?? undefined} />}
              </>;
            return (
              <svg
                key={morphable && !tracks ? pathTopology(geometry) : undefined}
                className={
                  'shape-surface shape-vector-surface' +
                  (geom.isOpen || layer.kind === 'path' ? ' is-open-path' : '')
                }
                viewBox={geom.viewBox}
                preserveAspectRatio={geom.preserveAspectRatio}
                style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
                aria-hidden="true"
              >
                {id && tracks ? <>
                  <defs key={morphable ? pathTopology(geometry) : undefined}>{paths}</defs>
                  <NativePaintLayers id={id} tracks={tracks} fill={!geom.isOpen}
                    strokes={nativeStrokeIds(id, trimmed && geometry ? compileStrokeContours(geometry).length : null, geom.openD, patterned)}
                    timing={cssTimingSuffix(resolved?.motion.config ?? config, resolved?.motion.delayMs ?? delayMs, reduceMotion || !isSmart) ?? undefined} motion={m} motionTiming={layerTx} />
                </> : paths}
              </svg>
            );
          })()
        ) : svgAppearance ? (
          <StaticLayerArtwork
            layer={layer}
            instance={instance}
            appearance={svgAppearance}
            states={states} stateIndex={stateIndex}
            artworkTiming={cssTimingSuffix(resolved?.motion.config ?? config, resolved?.motion.delayMs ?? delayMs, reduceMotion || !isSmart) ?? undefined}
            animateSvgPaths={isSmart}
            motionTransition={layerTx}
          />
        ) : null}
        </>, effectTiming)}
      </m.div>
    );
  };

  const coreRoot = (
    <m.div
      className="composition-root"
      initial={false}
      animate={{
        x: root.x,
        y: -root.y,
        rotate: root.rotation,
        scale: root.scale,
      }}
      transformTemplate={formatMotionTransform}
      transition={isSmart ? tx : { duration: 0 }}
    >
      {paintSiblings(states,layers,rootLayers,renderMotionLayer)}
    </m.div>
  );

  if (isSmart) {
    return coreRoot;
  }

  const { dx, dy } = directionOffset(config, directionSign);
  const isFade = config.animation === 'dissolve' || config.animation === 'slide-in' || config.animation === 'slide-out';
  const enterFrom =
    config.animation === 'dissolve'
      ? { opacity: 0, x: 0, y: 0 }
      : config.animation === 'move-out' || config.animation === 'slide-out'
        ? { opacity: isFade ? 0.35 : 1, x: 0, y: 0 }
        : { opacity: isFade ? 0 : 1, x: dx, y: dy };
  const exitTo =
    config.animation === 'dissolve'
      ? { opacity: 0, x: 0, y: 0 }
      : config.animation === 'move-in'
        ? { opacity: 1, x: 0, y: 0 }
        : config.animation === 'push' || config.animation === 'move-out' || config.animation === 'slide-out'
          ? { opacity: isFade ? 0 : 1, x: -dx, y: -dy }
          : { opacity: 0, x: 0, y: 0 };

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <m.div
        key={`${activeState.id}-${activeTransition.key}`}
        className="composition-scene-frame"
        initial={enterFrom}
        animate={{ opacity: 1, x: 0, y: 0 }}
        exit={exitTo}
        transition={tx}
      >
        {coreRoot}
      </m.div>
    </AnimatePresence>
  );
}

function AnimeAnimatedComposition({
  api,
  layers,
  states,
  stateIndex,
  activeTransition,
  reduceMotion,
}: {
  api: typeof import('animejs');
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  activeTransition: ActiveTransition;
  reduceMotion: boolean;
}) {
  const { animate, cubicBezier, spring } = api;
  function animeTiming(config: TransitionConfig, delayMs: number, immediate: boolean) {
    const ease = !immediate && isSpringEasing(config.easing) ? spring(resolveSpringConfig(config)) : cubicBezier(...resolveBezierTuple(config));
    return {
      ease,
      duration: immediate ? 0 : typeof ease === 'function' ? Math.max(10, config.durationMs) : ease.duration,
      delay: immediate ? 0 : delayMs,
    };
  }
  const root = resolveRootProps(states, stateIndex);
  const instance = useId();
  const visibleLayers = flattenVisibleInTreeOrder(layers);
  const rootLayers = getRootLayers(layers).filter(l => l.visible);
  const sceneRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const shapeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const vectorSvgRefs = useRef<Record<string, SVGSVGElement | null>>({});
  const vectorPathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const svgPreserveGroupRefs = useRef<Record<string, SVGGElement | null>>({});
  const svgOverrideGroupRefs = useRef<Record<string, SVGGElement | null>>({});
  const svgNodeTargetsRef = useRef<Record<string, AnimeSvgShapeTarget[]>>({});
  const svgFallbackPathsRef = useRef<Record<string, (SVGPathElement | null)[]>>({});
  const mountedRef = useRef(false);

  for (const layer of visibleLayers) {
    if (layer.kind === 'icon') {
      svgNodeTargetsRef.current[layer.id] = [];
    }
  }

  const { config: transitionConfig, directionSign, delayMs: transitionDelay } = activeTransition;
  const timings = resolveLayerTimings(layers, transitionConfig, directionSign, transitionDelay);

  useLayoutEffect(() => {
    const config = activeTransition.config;
    const immediate = reduceMotion || config.animation === 'instant';
    const isSmart = config.animation === 'smart-animate' || config.animation === 'instant';
    const anims: JSAnimation[] = [];

    const applyOrAnimateSvgTarget = (
      target: AnimeSvgShapeTarget,
      timing: AnimationParams | null,
    ) => {
      const { el } = target;
      const animProps: Record<string, string | number> = {};
      if (target.fill !== undefined) {
        const curFill = el.getAttribute('fill') ?? '';
        if (timing && target.fill !== 'none' && curFill !== 'none' && curFill !== '') {
          animProps.fill = target.fill;
        } else {
          el.setAttribute('fill', target.fill);
        }
      }
      if (target.stroke !== undefined) {
        const curStroke = el.getAttribute('stroke') ?? '';
        if (timing && target.stroke !== 'none' && curStroke !== 'none' && curStroke !== '') {
          animProps.stroke = target.stroke;
        } else {
          el.setAttribute('stroke', target.stroke);
        }
      }
      if (target.strokeWidth !== undefined) {
        if (timing) animProps.strokeWidth = target.strokeWidth;
        else el.setAttribute('stroke-width', String(target.strokeWidth));
      }
      if (target.stopColor !== undefined) {
        if (timing) animProps.stopColor = target.stopColor;
        else el.setAttribute('stop-color', target.stopColor);
      }
      if (target.stopOpacity !== undefined) {
        if (timing) animProps.stopOpacity = target.stopOpacity;
        else el.setAttribute('stop-opacity', String(target.stopOpacity));
      }
      if (timing && Object.keys(animProps).length > 0) {
        anims.push(animate(el, { ...animProps, ...timing }));
      }
    };

    if (!mountedRef.current) {
      mountedRef.current = true;
      if (rootRef.current) {
        rootRef.current.style.transform = transformStyle(root);
      }
      for (const layer of visibleLayers) {
        const p = resolveRenderedLayerProps(states, stateIndex, layer);
        const shapeType = resolveShapeType(layer);
        const fillPaint = resolveLayerFillPaint(p);
        const strokePaint = resolveLayerStrokePaint(p);
        const fillCss = vectorPaintToCss(fillPaint);
        const strokeCss = vectorPaintToCss(strokePaint);
        const lEl = layerRefs.current[layer.id];
        if (lEl) {
          lEl.style.transform = transformStyle(p);
          lEl.style.opacity = String(clamp(p.opacity ?? 1, 0, 1));
          if (!hasIntrinsicTextFrame(layer)) {
            lEl.style.width = `${p.width}px`;
            lEl.style.height = `${p.height}px`;
            lEl.style.marginLeft = `${-p.width / 2}px`;
            lEl.style.marginTop = `${-p.height / 2}px`;
          }
        }
        const sEl = shapeRefs.current[layer.id];
        if (sEl) {
          sEl.style.backgroundColor = fillPaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : fillCss;
          sEl.style.borderColor = strokePaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : strokeCss;
          sEl.style.borderWidth = `${strokePaint.kind === 'none' ? 0 : p.strokeWidth}px`;
          sEl.style.borderRadius = `${resolveEffectiveCornerRadius(shapeType, p)}px`;
        }
        const svgEl = vectorSvgRefs.current[layer.id];
        const pathEl = vectorPathRefs.current[layer.id];
        if (svgEl && pathEl) {
          const geometry = layer.kind === 'path' ? p.pathGeometry ?? layer.geometry : null;
          const morphable = geometry && hasStatePathGeometry(states, layer.id);
          const geom = buildLayerVectorGeometry(layer, p, Boolean(morphable));
          const trimmed = layer.kind === 'path' && hasStrokeTrim(states, layer.id);
          const paintTracks = nativePaintFrames(states, layer);
          svgEl.setAttribute('viewBox', geom.viewBox);
          pathEl.setAttribute('d', geom.d);
          if (!paintTracks) {
            pathEl.setAttribute('fill', geom.isOpen ? 'none' : fillCss);
            pathEl.setAttribute('stroke', !trimmed && (geom.minimumStroke || p.strokeWidth > 0) && strokePaint.kind !== 'none' ? strokeCss : 'none');
          }
          pathEl.setAttribute(
            'stroke-width',
            String(strokePaint.kind === 'none' ? 0 : Math.max(geom.minimumStroke, p.strokeWidth)),
          );
          pathEl.setAttribute('stroke-linecap', p.strokeLinecap ?? 'round');
          pathEl.setAttribute('stroke-linejoin', p.strokeLinejoin ?? 'round');
          if (trimmed && morphable) {
            const contours = compileStrokeContours(geometry, true);
            svgEl.querySelectorAll('.shape-trim-stroke, .shape-decorative-stroke').forEach((element, index) => {
              const contourIndex = hasStrokePattern(states, layer.id) ? Math.floor(index / 2) : index;
              if (contours[contourIndex]) element.setAttribute('d', contours[contourIndex].d);
            });
          }
          const open = pathEl.nextElementSibling;
          if (!trimmed && open && geom.openD) {
            open.setAttribute('d', geom.openD);
            for (const attr of paintTracks ? ['stroke-width', 'stroke-linecap', 'stroke-linejoin'] : ['stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin']) {
              open.setAttribute(attr, pathEl.getAttribute(attr) ?? '');
            }
          }
        }
        if (layer.kind === 'icon' && layer.graphic) {
          const app = resolveSvgAppearance(layer, states, stateIndex);
          const pg = svgPreserveGroupRefs.current[layer.id];
          const og = svgOverrideGroupRefs.current[layer.id];
          if (pg) pg.style.opacity = String(app.mode === 'preserve' ? 1 : 0);
          if (og) og.style.opacity = String(app.mode === 'override' ? 1 : 0);
          for (const target of svgNodeTargetsRef.current[layer.id] ?? []) {
            applyOrAnimateSvgTarget(target, null);
          }
          const fStroke =
            app.svgStrokeWidth > 0 && app.strokePaint.kind !== 'none' ? app.strokeCss : 'none';
          for (const fp of svgFallbackPathsRef.current[layer.id] ?? []) {
            if (!fp) continue;
            fp.setAttribute('fill', app.fillCss);
            fp.setAttribute('stroke', fStroke);
            fp.setAttribute('stroke-width', String(app.svgStrokeWidth));
            fp.setAttribute('stroke-linecap', app.strokeLinecap);
            fp.setAttribute('stroke-linejoin', app.strokeLinejoin);
          }
        }
      }
      return;
    }

    const timingOpts = animeTiming(config, activeTransition.delayMs, immediate);

    if (!isSmart && sceneRef.current && !immediate) {
      const { dx, dy } = directionOffset(config, activeTransition.directionSign);
      const isDissolve = config.animation === 'dissolve';
      anims.push(
        animate(sceneRef.current, {
          opacity: isDissolve ? [0, 1] : [config.animation.includes('slide') ? 0.25 : 1, 1],
          translateX: isDissolve ? [0, 0] : [dx, 0],
          translateY: isDissolve ? [0, 0] : [dy, 0],
          ...timingOpts,
        }),
      );
    }

    if (rootRef.current) {
      anims.push(
        animate(rootRef.current, {
          translateX: root.x,
          translateY: -root.y,
          rotate: root.rotation,
          scale: root.scale,
          ...timingOpts,
        }),
      );
    }

    for (const layer of visibleLayers) {
      const resolved = timings.get(layer.id);
      const layerTimingOpts = resolved ? animeTiming(resolved.motion.config, resolved.motion.delayMs, immediate) : timingOpts;
      const opacity = resolved ? animeTiming(resolved.opacity.config, resolved.opacity.delayMs, immediate) : null;
      const p = resolveRenderedLayerProps(states, stateIndex, layer);
      const shapeType = resolveShapeType(layer);
      const fillPaint = resolveLayerFillPaint(p);
      const strokePaint = resolveLayerStrokePaint(p);
      const fillCss = vectorPaintToCss(fillPaint);
      const strokeCss = vectorPaintToCss(strokePaint);
      const lEl = layerRefs.current[layer.id];
      if (lEl) {
        anims.push(
          animate(lEl, {
            translateX: p.x,
            translateY: -p.y,
            rotate: p.rotation,
            scale: p.scale,
            opacity: opacity ? { to: clamp(p.opacity ?? 1, 0, 1), ...opacity } : clamp(p.opacity ?? 1, 0, 1),
            ...(hasIntrinsicTextFrame(layer) ? {} : {
              width: p.width, height: p.height, marginLeft: -p.width / 2, marginTop: -p.height / 2,
            }),
            ...layerTimingOpts,
          }),
        );
      }
      const sEl = shapeRefs.current[layer.id];
      if (sEl) {
        anims.push(
          animate(sEl, {
            backgroundColor: fillPaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : fillCss,
            borderColor: strokePaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : strokeCss,
            borderWidth: strokePaint.kind === 'none' ? 0 : p.strokeWidth,
            borderRadius: resolveEffectiveCornerRadius(shapeType, p),
            ...layerTimingOpts,
          }),
        );
      }
      const svgEl = vectorSvgRefs.current[layer.id];
      const pathEl = vectorPathRefs.current[layer.id];
      if (svgEl && pathEl) {
        const geometry = layer.kind === 'path' ? p.pathGeometry ?? layer.geometry : null;
        const morphable = geometry && hasStatePathGeometry(states, layer.id);
        const geom = buildLayerVectorGeometry(layer, p, Boolean(morphable));
        const trimmed = layer.kind === 'path' && hasStrokeTrim(states, layer.id);
        const paintTracks = nativePaintFrames(states, layer);
        svgEl.setAttribute('viewBox', geom.viewBox);
        const prevD = pathEl.getAttribute('d') ?? '';
        const canMorph = (layer.kind !== 'path' || morphable) && Boolean(prevD) && samePathTopology(prevD, geom.d);
        if (!canMorph) {
          pathEl.setAttribute('d', geom.d);
        }
        const nextFill = geom.isOpen ? 'none' : fillCss;
        const nextStroke =
          !trimmed && (geom.minimumStroke || p.strokeWidth > 0) && strokePaint.kind !== 'none' ? strokeCss : 'none';
        const nextStrokeWidth = strokePaint.kind === 'none' ? 0 : Math.max(geom.minimumStroke, p.strokeWidth);
        const curFill = pathEl.getAttribute('fill') ?? '';
        const curStroke = pathEl.getAttribute('stroke') ?? '';
        const pathAnim: Record<string, string | number> = { strokeWidth: nextStrokeWidth };
        if (!paintTracks) {
          if (nextFill !== 'none' && curFill !== 'none' && curFill !== '') pathAnim.fill = nextFill;
        else pathEl.setAttribute('fill', nextFill);
        if (nextStroke !== 'none' && curStroke !== 'none' && curStroke !== '') pathAnim.stroke = nextStroke;
        else pathEl.setAttribute('stroke', nextStroke);
        }
        if (canMorph && prevD !== geom.d) pathAnim.d = geom.d;
        pathEl.setAttribute('stroke-linecap', p.strokeLinecap ?? 'round');
        pathEl.setAttribute('stroke-linejoin', p.strokeLinejoin ?? 'round');
        anims.push(animate(pathEl, { ...pathAnim, ...layerTimingOpts, onComplete: () => pathEl.setAttribute('d', geom.d) }));
        if (trimmed && morphable) {
          const contours = compileStrokeContours(geometry, true);
          svgEl.querySelectorAll('.shape-trim-stroke, .shape-decorative-stroke').forEach((element, index) => {
              const contourIndex = hasStrokePattern(states, layer.id) ? Math.floor(index / 2) : index;
            const next = contours[contourIndex]?.d;
            if (!next) return;
            if (element.hasAttribute('d')) anims.push(animate(element, { d: next, ...layerTimingOpts }));
            else element.setAttribute('d', next);
          });
        }
        const open = pathEl.nextElementSibling;
        if (!trimmed && open && geom.openD) {
          open.setAttribute('stroke-linecap', p.strokeLinecap ?? 'round');
          open.setAttribute('stroke-linejoin', p.strokeLinejoin ?? 'round');
          const openAnim: Record<string, string | number> = { strokeWidth: nextStrokeWidth };
          if (canMorph && open.hasAttribute('d')) openAnim.d = geom.openD;
          else open.setAttribute('d', geom.openD);
          if (!paintTracks && pathAnim.stroke === undefined) open.setAttribute('stroke', nextStroke);
          else if (pathAnim.stroke !== undefined) openAnim.stroke = pathAnim.stroke;
          anims.push(animate(open, { ...openAnim, ...layerTimingOpts }));
        }
      }
      if (layer.kind === 'icon' && layer.graphic) {
        const app = resolveSvgAppearance(layer, states, stateIndex);
        const pg = svgPreserveGroupRefs.current[layer.id];
        const og = svgOverrideGroupRefs.current[layer.id];
        if (pg) {
          anims.push(animate(pg, { opacity: app.mode === 'preserve' ? 1 : 0, ...layerTimingOpts }));
        }
        if (og) {
          anims.push(animate(og, { opacity: app.mode === 'override' ? 1 : 0, ...layerTimingOpts }));
        }
        for (const target of svgNodeTargetsRef.current[layer.id] ?? []) {
          applyOrAnimateSvgTarget(target, layerTimingOpts);
        }
        const fStroke =
          app.svgStrokeWidth > 0 && app.strokePaint.kind !== 'none' ? app.strokeCss : 'none';
        for (const fp of svgFallbackPathsRef.current[layer.id] ?? []) {
          if (!fp) continue;
          const prevFill = fp.getAttribute('fill') ?? '';
          const prevStroke = fp.getAttribute('stroke') ?? '';
          const pAnim: Record<string, string | number> = { strokeWidth: app.svgStrokeWidth };
          if (app.fillCss !== 'none' && prevFill !== 'none' && prevFill !== '') pAnim.fill = app.fillCss;
          else fp.setAttribute('fill', app.fillCss);
          if (fStroke !== 'none' && prevStroke !== 'none' && prevStroke !== '') pAnim.stroke = fStroke;
          else fp.setAttribute('stroke', fStroke);
          fp.setAttribute('stroke-linecap', app.strokeLinecap);
          fp.setAttribute('stroke-linejoin', app.strokeLinejoin);
          anims.push(animate(fp, { ...pAnim, ...layerTimingOpts }));
        }
      }
    }

    return () => {
      for (const a of anims) a.cancel();
    };
  }, [stateIndex, activeTransition.key, reduceMotion]);

  const renderAnimeLayer = (layer: LayerBase): React.ReactNode => {
    const resolved = timings.get(layer.id)?.motion;
    const effectTiming = cssTimingSuffix(resolved?.config ?? transitionConfig, resolved?.delayMs ?? transitionDelay, reduceMotion || transitionConfig.animation !== 'smart-animate');
    const props = resolveRenderedLayerProps(states, stateIndex, layer);
    if (layer.kind === 'group') {
      const children = getGroupChildren(layers, layer.id).filter(c => c.visible);
      return (
        <div
          key={layer.id}
          ref={el => {
            layerRefs.current[layer.id] = el;
          }}
          className="canvas-layer is-group"
        >
          {reflectArtwork(states, layers, layer, props, paintSiblings(states,layers,children,renderAnimeLayer), effectTiming)}
        </div>
      );
    }
    const shapeType = resolveShapeType(layer);
    const frames = nativePaintFrames(states, layer);
    const patterned = hasStrokePattern(states, layer.id);
    const svgAppearance =
      layer.kind === 'icon' ? resolveSvgAppearance(layer, states, stateIndex) : null;

    return (
      <div
        key={layer.id}
        ref={el => {
          layerRefs.current[layer.id] = el;
        }}
        className={'canvas-layer' + (layer.kind === 'icon' ? ' is-icon' : ' is-shape')}
        style={hasIntrinsicTextFrame(layer) ? { width: props.width, height: props.height,
          marginLeft: -props.width / 2, marginTop: -props.height / 2 } : undefined}
      >
        {reflectArtwork(states, layers, layer, props, <>
        {layer.kind === 'text' ? <AnimatedStateText layer={layer} states={states} stateIndex={stateIndex} paint={resolveTextFill(props)}
          timing={cssTimingSuffix(resolved?.config ?? transitionConfig, resolved?.delayMs ?? transitionDelay, reduceMotion || transitionConfig.animation !== 'smart-animate')} /> : (layer.kind === 'shape' || layer.kind === 'path') ? (
          (layer.kind === 'shape' && isBoxShape(shapeType) && !frames && !needsVectorStrokeJoin(states, layer) && !hasArtworkReflection(states, layer.id)) ? (
            <div
              ref={el => {
                shapeRefs.current[layer.id] = el;
              }}
              className="shape-surface"
              style={{ borderStyle: 'solid' }}
            />
          ) : (() => {
            const geometry = layer.kind === 'path' ? props.pathGeometry ?? layer.geometry : null;
            const morphable = geometry && hasStatePathGeometry(states, layer.id);
            const geom = buildLayerVectorGeometry(layer, props, Boolean(morphable));
            const trimmed = layer.kind === 'path' && hasStrokeTrim(states, layer.id);
            const patternTiming = cssTimingSuffix(resolved?.config ?? transitionConfig, resolved?.delayMs ?? transitionDelay, reduceMotion);
            const transition = cssPropertiesTransition(trimTransitionProperties, patternTiming);
            const tracks = frames?.[stateIndex] ?? frames?.[0];
            const id = tracks ? nativePaintId(instance, layer.id) : undefined;
            const pattern = patterned && !trimmed ? resolveStrokePattern(props) : undefined;
            const paths = <>
                <path
                  id={id ? id + '-path' : undefined}
                  ref={el => {
                    vectorPathRefs.current[layer.id] = el;
                  }}
                  d={morphable || props.cornerRadii ? undefined : geom.d}
                  className={pattern ? 'shape-pattern-stroke' : undefined}
                  style={pattern ? { ...pattern, transition: cssPropertiesTransition(['stroke-dasharray', 'stroke-dashoffset'], patternTiming) } : undefined}
                  fillRule={geom.fillRule}
                  strokeLinecap={props.strokeLinecap ?? 'round'}
                  strokeLinejoin={props.strokeLinejoin ?? 'round'}
                />
                {!trimmed && geom.openD && <path id={id ? id + '-open' : undefined} d={morphable ? undefined : geom.openD} fill="none"
                  className={pattern ? 'shape-pattern-stroke' : undefined}
                  style={pattern ? { ...pattern, transition: cssPropertiesTransition(['stroke-dasharray', 'stroke-dashoffset'], patternTiming) } : undefined} />}
                {trimmed && <TrimmedVectorStroke paintId={id} geometry={geometry!} props={props} transition={transition} animeDriven={Boolean(morphable)} patterned={patterned} patternTiming={patternTiming ?? undefined} />}
              </>;
            return (
              <svg
                key={morphable && !tracks ? pathTopology(geometry) : undefined}
                ref={el => {
                  vectorSvgRefs.current[layer.id] = el;
                }}
                className={
                  'shape-surface shape-vector-surface' +
                  (geom.isOpen || layer.kind === 'path' ? ' is-open-path' : '')
                }
                viewBox={geom.viewBox}
                preserveAspectRatio={geom.preserveAspectRatio}
                style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
                aria-hidden="true"
              >
                {id && tracks ? <>
                  <defs key={morphable ? pathTopology(geometry) : undefined}>{paths}</defs>
                  <NativePaintLayers id={id} tracks={tracks} fill={!geom.isOpen}
                    strokes={nativeStrokeIds(id, trimmed && geometry ? compileStrokeContours(geometry).length : null, geom.openD, patterned)}
                    timing={cssTimingSuffix(resolved?.config ?? transitionConfig, resolved?.delayMs ?? transitionDelay, reduceMotion) ?? undefined} tween={(node, coords) => animate(node, { ...coords, ...animeTiming(resolved?.config ?? transitionConfig, resolved?.delayMs ?? transitionDelay, reduceMotion || transitionConfig.animation === 'instant') })} />
                </> : paths}
              </svg>
            );
          })()
        ) : svgAppearance ? (
          <StaticLayerArtwork
            layer={layer}
            instance={instance}
            appearance={svgAppearance}
            states={states} stateIndex={stateIndex}
            artworkTiming={cssTimingSuffix(resolved?.config ?? transitionConfig, resolved?.delayMs ?? transitionDelay, reduceMotion) ?? undefined}
            artworkTween={(node, coords) => animate(node, { ...coords, ...animeTiming(resolved?.config ?? transitionConfig, resolved?.delayMs ?? transitionDelay, reduceMotion || transitionConfig.animation === 'instant') })}
            animateSvgPaths={false}
            onAnimePreserveGroupRef={el => {
              svgPreserveGroupRefs.current[layer.id] = el;
            }}
            onAnimeOverrideGroupRef={el => {
              svgOverrideGroupRefs.current[layer.id] = el;
            }}
            onAnimeShapeTarget={target => {
              svgNodeTargetsRef.current[layer.id].push(target);
            }}
            onAnimeFallbackPath={(idx, el) => {
              if (!svgFallbackPathsRef.current[layer.id]) {
                svgFallbackPathsRef.current[layer.id] = [];
              }
              svgFallbackPathsRef.current[layer.id][idx] = el;
            }}
          />
        ) : null}
        </>, effectTiming)}
      </div>
    );
  };

  return (
    <div ref={sceneRef} className="composition-scene-frame">
      <div ref={rootRef} className="composition-root">
        {paintSiblings(states,layers,rootLayers,renderAnimeLayer)}
      </div>
    </div>
  );
}

function CssAnimatedComposition({
  layers,
  states,
  stateIndex,
  activeTransition,
  reduceMotion,
}: {
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  activeTransition: ActiveTransition;
  reduceMotion: boolean;
}) {
  const root = resolveRootProps(states, stateIndex);
  const instance = useId();
  const rootLayers = getRootLayers(layers).filter(l => l.visible);
  const { config, delayMs } = activeTransition;
  const inherited = cssTimingSuffix(config, delayMs, reduceMotion);
  const rootTransition = cssPropertiesTransition(['transform'], inherited);
  const timings = resolveLayerTimings(layers, config, activeTransition.directionSign, delayMs);

  const renderCssLayer = (layer: LayerBase): React.ReactNode => {
    const resolved = timings.get(layer.id);
    const timing = resolved ? cssTimingSuffix(resolved.motion.config, resolved.motion.delayMs, reduceMotion) : inherited;
    const opacity = resolved ? cssTimingSuffix(resolved.opacity.config, resolved.opacity.delayMs, reduceMotion) : inherited;
    const cssOpacityTransition = cssPropertiesTransition(['opacity'], opacity);
    const layerTransition = [
      cssPropertiesTransition(['transform', 'width', 'height', 'margin'], timing),
      cssOpacityTransition,
    ].filter(part => part !== 'none').join(', ') || 'none';
    const shapeTransition = cssPropertiesTransition(['background-color', 'border-color', 'border-width', 'border-radius'], timing);
    const vectorPathTransition = cssPropertiesTransition(['fill', 'stroke', ...patternTransitionProperties], timing);
    const effectTiming = config.animation === 'smart-animate' ? timing : null;
    const props = resolveRenderedLayerProps(states, stateIndex, layer);
    if (layer.kind === 'group') {
      const children = getGroupChildren(layers, layer.id).filter(c => c.visible);
      return (
        <div
          key={layer.id}
          className="canvas-layer is-group"
          style={{
            width: `${props.width}px`,
            height: `${props.height}px`,
            marginLeft: `${-props.width / 2}px`,
            marginTop: `${-props.height / 2}px`,
            transform: transformStyle(props),
            opacity: clamp(props.opacity ?? 1, 0, 1),
            transition: layerTransition,
          }}
        >
          {reflectArtwork(states, layers, layer, props, paintSiblings(states,layers,children,renderCssLayer), effectTiming)}
        </div>
      );
    }

    const shapeType = resolveShapeType(layer);
    const fillPaint = resolveLayerFillPaint(props);
    const strokePaint = resolveLayerStrokePaint(props);
    const fillCss = vectorPaintToCss(fillPaint);
    const strokeCss = vectorPaintToCss(strokePaint);
    const frames = nativePaintFrames(states, layer);
    const patterned = hasStrokePattern(states, layer.id);
    const svgAppearance =
      layer.kind === 'icon' ? resolveSvgAppearance(layer, states, stateIndex) : null;

    return (
      <div
        key={layer.id}
        className={'canvas-layer' + (layer.kind === 'icon' ? ' is-icon' : ' is-shape')}
        style={{
          width: `${props.width}px`,
          height: `${props.height}px`,
          marginLeft: `${-props.width / 2}px`,
          marginTop: `${-props.height / 2}px`,
          transform: transformStyle(props),
          opacity: clamp(props.opacity ?? 1, 0, 1),
          transition: layerTransition,
        }}
      >
        {reflectArtwork(states, layers, layer, props, <>
        {layer.kind === 'text' ? <AnimatedStateText layer={layer} states={states} stateIndex={stateIndex} paint={resolveTextFill(props)}
          timing={config.animation === 'smart-animate' ? timing : null} /> : (layer.kind === 'shape' || layer.kind === 'path') ? (
          (layer.kind === 'shape' && isBoxShape(shapeType) && !frames && !needsVectorStrokeJoin(states, layer) && !hasArtworkReflection(states, layer.id)) ? (
            <div
              className="shape-surface"
              style={{
                backgroundColor: fillPaint.kind === 'none' ? 'transparent' : fillCss,
                borderRadius: `${resolveEffectiveCornerRadius(shapeType, props)}px`,
                border:
                  props.strokeWidth > 0 && strokePaint.kind !== 'none'
                    ? `${props.strokeWidth}px solid ${strokeCss}`
                    : 'none',
                transition: shapeTransition,
              }}
            />
          ) : (() => {
            const geom = buildLayerVectorGeometry(layer, props);
            const trimmed = layer.kind === 'path' && hasStrokeTrim(states, layer.id);
            const geometry = layer.kind === 'path' ? props.pathGeometry ?? layer.geometry : null;
            const tracks = frames?.[stateIndex] ?? frames?.[0];
            const id = tracks ? nativePaintId(instance, layer.id) : undefined;
            const pattern = patterned && !trimmed ? resolveStrokePattern(props) : undefined;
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
                  fillRule={geom.fillRule}
                  strokeLinecap={props.strokeLinecap ?? 'round'}
                  strokeLinejoin={props.strokeLinejoin ?? 'round'}
                  style={{ ...pattern, strokeWidth: id && !trimmed && props.strokeAlignment ? 'inherit' : undefined,
                    transition: id && props.strokeAlignment && !trimmed && timing
                      ? cssPropertiesTransition(['stroke-dasharray', 'stroke-dashoffset'], timing) : vectorPathTransition }}
                />
                {!trimmed && geom.openD && <path id={id ? id + '-open' : undefined} d={geom.openD} fill="none" stroke={id ? undefined : strokePaint.kind === 'none' ? 'none' : strokeCss}
                  strokeWidth={props.strokeWidth} strokeLinecap={props.strokeLinecap ?? 'round'} strokeLinejoin={props.strokeLinejoin ?? 'round'}
                  style={{ ...pattern, transition: vectorPathTransition }} />}
                {trimmed && <TrimmedVectorStroke paintId={id} geometry={props.pathGeometry ?? layer.geometry} props={props}
                  transition={cssPropertiesTransition(trimTransitionProperties, timing)} patterned={patterned} patternTiming={timing ?? undefined} />}
              </>;
            return (
              <CornerSvg outline={geom.d} timing={props.cornerRadii ? timing : null}
                className={
                  'shape-surface shape-vector-surface' +
                  (geom.isOpen || layer.kind === 'path' ? ' is-open-path' : '')
                }
                viewBox={geom.viewBox}
                preserveAspectRatio={geom.preserveAspectRatio}
                style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
                aria-hidden="true"
              >
                {id && tracks ? <>
                  <defs>{paths}</defs>
                  <NativePaintLayers id={id} tracks={tracks} fill={!geom.isOpen}
                    strokes={nativeStrokeIds(id, trimmed && geometry ? compileStrokeContours(geometry).length : null, geom.openD, patterned)}
                    cssWidth={!trimmed && props.strokeAlignment ? props.strokeWidth : undefined}
                    timing={timing ?? undefined} />
                </> : paths}
              </CornerSvg>
            );
          })()
        ) : svgAppearance ? (
          <StaticLayerArtwork
            layer={layer}
            instance={instance}
            appearance={svgAppearance}
            states={states} stateIndex={stateIndex} artworkTiming={timing ?? undefined}
            animateSvgPaths={false}
            cssTransition={vectorPathTransition}
            cssOpacityTransition={cssPropertiesTransition(['opacity'], timing)}
          />
        ) : null}
        </>, effectTiming)}
      </div>
    );
  };

  return (
    <div
      className="composition-root"
      style={{
        transform: transformStyle(root),
        transition: rootTransition,
      }}
    >
      {paintSiblings(states,layers,rootLayers,renderCssLayer)}
    </div>
  );
}

type DriverProps = Omit<Parameters<typeof AnimeAnimatedComposition>[0], 'api'>;
const AnimeDriver = lazy(async () => {
  const api = await import('animejs');
  return { default: (props: DriverProps) => <AnimeAnimatedComposition {...props} api={api} /> };
});
const previewDrivers = {
  'framer-motion': FramerAnimatedComposition,
  animejs: AnimeDriver,
  css: CssAnimatedComposition,
} satisfies Record<MotionEngine, React.ComponentType<DriverProps>>;

export function LiveAnimatedComposition({
  layers,
  states,
  stateIndex,
  motionEngine,
  activeTransition,
}: {
  layers: LayerBase[];
  states: ComponentState[];
  stateIndex: number;
  motionEngine: MotionEngine;
  activeTransition: ActiveTransition;
}) {
  // Subscribe to live preference changes just as the generated component does.
  const prefersReduced = !useLayoutMotion();

  const Driver = previewDrivers[motionEngine];
  return <Suspense fallback={null}>
    <Driver layers={layers} states={states} stateIndex={stateIndex} activeTransition={activeTransition} reduceMotion={prefersReduced} />
  </Suspense>;
}
