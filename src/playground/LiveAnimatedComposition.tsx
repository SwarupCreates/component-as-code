import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { AnimatePresence, m, useReducedMotion, type Transition } from 'motion/react';
import { animate, cubicBezier, spring, type JSAnimation } from 'animejs';
import { graphicStroke, transformStyle } from './composition';
import {
  isSpringEasing,
  resolveBezierTuple,
  resolveSpringConfig,
  transitionToCssTiming,
} from './motionMath';
import { renderGraphicNodes } from './renderGraphicNodes';
import {
  buildShapeSvgPath,
  isBoxShape,
  resolveEffectiveCornerRadius,
  resolveShapeLayerProps,
  resolveShapeType,
  samePathTopology,
} from './shapes';
import type { ActiveTransition } from './useStateMachine';
import {
  colorWithOpacity,
  resolveLayerProps,
  resolveRootProps,
  type ComponentState,
  type LayerBase,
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

function StaticLayerArtwork({
  layer,
  instance,
  fillColor,
  strokeColor,
  svgStrokeWidth,
  animateSvgPaths,
  motionTransition,
}: {
  layer: LayerBase;
  instance: string;
  fillColor: string;
  strokeColor: string;
  svgStrokeWidth: number;
  animateSvgPaths: boolean;
  motionTransition?: Transition;
}) {
  if (!layer.graphic) return null;
  if (layer.graphic.nodes?.length) {
    return (
      <svg
        className="icon-surface"
        viewBox={layer.graphic.viewBox}
        preserveAspectRatio={layer.graphic.preserveAspectRatio}
        aria-hidden="true"
      >
        {renderGraphicNodes(
          layer.graphic.nodes,
          `${instance}-${layer.id}-`,
          layer.graphic.preserveColors
            ? undefined
            : {
                fill: fillColor,
                stroke: svgStrokeWidth > 0 ? strokeColor : 'none',
                strokeWidth: svgStrokeWidth,
              },
        )}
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
              fill: fillColor,
              stroke: svgStrokeWidth > 0 ? strokeColor : 'none',
              strokeWidth: svgStrokeWidth,
            }}
            transition={motionTransition}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : (
          <path
            key={i}
            d={d}
            fill={fillColor}
            stroke={svgStrokeWidth > 0 ? strokeColor : 'none'}
            strokeWidth={svgStrokeWidth}
            strokeLinejoin="round"
            strokeLinecap="round"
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
  const visibleLayers = layers.filter(l => l.visible);
  const { config, delayMs, directionSign } = activeTransition;
  const tx = toMotionTransition(config, delayMs, reduceMotion);
  const isSmart = config.animation === 'smart-animate' || config.animation === 'instant';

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
      {visibleLayers.map(layer => {
        const props = resolveShapeLayerProps(states, stateIndex, layer);
        const shapeType = resolveShapeType(layer);
        const fillColor = colorWithOpacity(props.fill, props.fillOpacity);
        const strokeColor = colorWithOpacity(props.stroke, props.strokeOpacity);
        const svgStrokeWidth =
          layer.kind === 'icon' && layer.graphic && props.strokeWidth > 0
            ? graphicStroke(layer.graphic.viewBox, props.width, props.height, props.strokeWidth)
            : 0;

        return (
          <m.div
            key={layer.id}
            className={'canvas-layer' + (layer.kind === 'shape' ? ' is-shape' : ' is-icon')}
            initial={false}
            animate={{
              x: props.x,
              y: -props.y,
              rotate: props.rotation,
              scale: props.scale,
              width: props.width,
              height: props.height,
              marginLeft: -props.width / 2,
              marginTop: -props.height / 2,
            }}
            transformTemplate={formatMotionTransform}
            transition={isSmart ? tx : { duration: 0 }}
          >
            {layer.kind === 'shape' ? (
              isBoxShape(shapeType) ? (
                <m.div
                  className="shape-surface"
                  initial={false}
                  animate={{
                    backgroundColor: fillColor,
                    borderColor: strokeColor,
                    borderWidth: props.strokeWidth,
                    borderRadius: resolveEffectiveCornerRadius(shapeType, props),
                  }}
                  style={{ borderStyle: 'solid' }}
                  transition={isSmart ? tx : { duration: 0 }}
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
                    <m.path
                      initial={false}
                      animate={{
                        d: geom.d,
                        fill: geom.isOpen ? 'none' : fillColor,
                        stroke: geom.isOpen || props.strokeWidth > 0 ? strokeColor : 'none',
                        strokeWidth: geom.isOpen ? Math.max(1, props.strokeWidth) : props.strokeWidth,
                      }}
                      fillRule={geom.fillRule}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      transition={isSmart ? tx : { duration: 0 }}
                    />
                  </svg>
                );
              })()
            ) : (
              <StaticLayerArtwork
                layer={layer}
                instance={instance}
                fillColor={fillColor}
                strokeColor={strokeColor}
                svgStrokeWidth={svgStrokeWidth}
                animateSvgPaths={isSmart}
                motionTransition={tx}
              />
            )}
          </m.div>
        );
      })}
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
  const visibleLayers = layers.filter(l => l.visible);
  const sceneRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const shapeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const vectorSvgRefs = useRef<Record<string, SVGSVGElement | null>>({});
  const vectorPathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const mountedRef = useRef(false);

  useLayoutEffect(() => {
    const config = activeTransition.config;
    const immediate = reduceMotion || config.animation === 'instant';
    const isSmart = config.animation === 'smart-animate' || config.animation === 'instant';
    const anims: JSAnimation[] = [];

    if (!mountedRef.current) {
      mountedRef.current = true;
      if (rootRef.current) {
        rootRef.current.style.transform = transformStyle(root);
      }
      for (const layer of visibleLayers) {
        const p = resolveShapeLayerProps(states, stateIndex, layer);
        const shapeType = resolveShapeType(layer);
        const lEl = layerRefs.current[layer.id];
        if (lEl) {
          lEl.style.transform = transformStyle(p);
          lEl.style.width = `${p.width}px`;
          lEl.style.height = `${p.height}px`;
          lEl.style.marginLeft = `${-p.width / 2}px`;
          lEl.style.marginTop = `${-p.height / 2}px`;
        }
        const sEl = shapeRefs.current[layer.id];
        if (sEl) {
          sEl.style.backgroundColor = colorWithOpacity(p.fill, p.fillOpacity);
          sEl.style.borderColor = colorWithOpacity(p.stroke, p.strokeOpacity);
          sEl.style.borderWidth = `${p.strokeWidth}px`;
          sEl.style.borderRadius = `${resolveEffectiveCornerRadius(shapeType, p)}px`;
        }
        const svgEl = vectorSvgRefs.current[layer.id];
        const pathEl = vectorPathRefs.current[layer.id];
        if (layer.kind === 'shape' && !isBoxShape(shapeType) && svgEl && pathEl) {
          const geom = buildShapeSvgPath(shapeType, p);
          svgEl.setAttribute('viewBox', geom.viewBox);
          pathEl.setAttribute('d', geom.d);
          pathEl.setAttribute('fill', geom.isOpen ? 'none' : colorWithOpacity(p.fill, p.fillOpacity));
          pathEl.setAttribute(
            'stroke',
            geom.isOpen || p.strokeWidth > 0 ? colorWithOpacity(p.stroke, p.strokeOpacity) : 'none',
          );
          pathEl.setAttribute(
            'stroke-width',
            String(geom.isOpen ? Math.max(1, p.strokeWidth) : p.strokeWidth),
          );
        }
      }
      return;
    }

    const ease = isSpringEasing(config.easing)
      ? spring(resolveSpringConfig(config))
      : cubicBezier(...resolveBezierTuple(config));
    const duration = immediate ? 0 : isSpringEasing(config.easing) ? undefined : Math.max(10, config.durationMs);
    const delay = immediate ? 0 : activeTransition.delayMs;

    if (!isSmart && sceneRef.current && !immediate) {
      const { dx, dy } = directionOffset(config, activeTransition.directionSign);
      const isDissolve = config.animation === 'dissolve';
      anims.push(
        animate(sceneRef.current, {
          opacity: isDissolve ? [0, 1] : [config.animation.includes('slide') ? 0.25 : 1, 1],
          translateX: isDissolve ? [0, 0] : [dx, 0],
          translateY: isDissolve ? [0, 0] : [dy, 0],
          ease,
          ...(duration !== undefined ? { duration } : {}),
          delay,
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
          ease,
          ...(duration !== undefined ? { duration } : {}),
          delay,
        }),
      );
    }

    for (const layer of visibleLayers) {
      const p = resolveShapeLayerProps(states, stateIndex, layer);
      const shapeType = resolveShapeType(layer);
      const lEl = layerRefs.current[layer.id];
      if (lEl) {
        anims.push(
          animate(lEl, {
            translateX: p.x,
            translateY: -p.y,
            rotate: p.rotation,
            scale: p.scale,
            width: p.width,
            height: p.height,
            marginLeft: -p.width / 2,
            marginTop: -p.height / 2,
            ease,
            ...(duration !== undefined ? { duration } : {}),
            delay,
          }),
        );
      }
      const sEl = shapeRefs.current[layer.id];
      if (sEl) {
        anims.push(
          animate(sEl, {
            backgroundColor: colorWithOpacity(p.fill, p.fillOpacity),
            borderColor: colorWithOpacity(p.stroke, p.strokeOpacity),
            borderWidth: p.strokeWidth,
            borderRadius: resolveEffectiveCornerRadius(shapeType, p),
            ease,
            ...(duration !== undefined ? { duration } : {}),
            delay,
          }),
        );
      }
      const svgEl = vectorSvgRefs.current[layer.id];
      const pathEl = vectorPathRefs.current[layer.id];
      if (layer.kind === 'shape' && !isBoxShape(shapeType) && svgEl && pathEl) {
        const geom = buildShapeSvgPath(shapeType, p);
        svgEl.setAttribute('viewBox', geom.viewBox);
        const prevD = pathEl.getAttribute('d') ?? '';
        const canMorph = samePathTopology(prevD, geom.d);
        if (!canMorph) {
          pathEl.setAttribute('d', geom.d);
        }
        anims.push(
          animate(pathEl, {
            fill: geom.isOpen ? 'none' : colorWithOpacity(p.fill, p.fillOpacity),
            stroke:
              geom.isOpen || p.strokeWidth > 0 ? colorWithOpacity(p.stroke, p.strokeOpacity) : 'none',
            strokeWidth: geom.isOpen ? Math.max(1, p.strokeWidth) : p.strokeWidth,
            ...(canMorph ? { d: geom.d } : {}),
            ease,
            ...(duration !== undefined ? { duration } : {}),
            delay,
          }),
        );
      }
    }

    return () => {
      for (const a of anims) a.pause();
    };
  }, [stateIndex, activeTransition.key, reduceMotion]);

  return (
    <div ref={sceneRef} className="composition-scene-frame">
      <div ref={rootRef} className="composition-root">
        {visibleLayers.map(layer => {
          const props = resolveShapeLayerProps(states, stateIndex, layer);
          const shapeType = resolveShapeType(layer);
          const fillColor = colorWithOpacity(props.fill, props.fillOpacity);
          const strokeColor = colorWithOpacity(props.stroke, props.strokeOpacity);
          const svgStrokeWidth =
            layer.kind === 'icon' && layer.graphic && props.strokeWidth > 0
              ? graphicStroke(layer.graphic.viewBox, props.width, props.height, props.strokeWidth)
              : 0;

          return (
            <div
              key={layer.id}
              ref={el => {
                layerRefs.current[layer.id] = el;
              }}
              className={'canvas-layer' + (layer.kind === 'shape' ? ' is-shape' : ' is-icon')}
            >
              {layer.kind === 'shape' ? (
                isBoxShape(shapeType) ? (
                  <div
                    ref={el => {
                      shapeRefs.current[layer.id] = el;
                    }}
                    className="shape-surface"
                    style={{ borderStyle: 'solid' }}
                  />
                ) : (() => {
                  const geom = buildShapeSvgPath(shapeType, props);
                  return (
                    <svg
                      ref={el => {
                        vectorSvgRefs.current[layer.id] = el;
                      }}
                      className={
                        'shape-surface shape-vector-surface' +
                        (geom.isOpen ? ' is-open-path' : '')
                      }
                      viewBox={geom.viewBox}
                      style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
                      aria-hidden="true"
                    >
                      <path
                        ref={el => {
                          vectorPathRefs.current[layer.id] = el;
                        }}
                        d={geom.d}
                        fillRule={geom.fillRule}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  );
                })()
              ) : (
                <StaticLayerArtwork
                  layer={layer}
                  instance={instance}
                  fillColor={fillColor}
                  strokeColor={strokeColor}
                  svgStrokeWidth={svgStrokeWidth}
                  animateSvgPaths={false}
                />
              )}
            </div>
          );
        })}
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
  const visibleLayers = layers.filter(l => l.visible);
  const { config, delayMs } = activeTransition;
  const cssTiming = transitionToCssTiming(config);
  const duration = reduceMotion || config.animation === 'instant' ? 0 : cssTiming.durationMs;
  const delay = reduceMotion || config.animation === 'instant' ? 0 : delayMs;
  const timingFn = cssTiming.timingFunction;

  const rootTransition = duration === 0 ? 'none' : `transform ${duration}ms ${timingFn} ${delay}ms`;
  const layerTransition =
    duration === 0
      ? 'none'
      : `transform ${duration}ms ${timingFn} ${delay}ms, width ${duration}ms ${timingFn} ${delay}ms, height ${duration}ms ${timingFn} ${delay}ms, margin ${duration}ms ${timingFn} ${delay}ms`;
  const shapeTransition =
    duration === 0
      ? 'none'
      : `background-color ${duration}ms ${timingFn} ${delay}ms, border-color ${duration}ms ${timingFn} ${delay}ms, border-width ${duration}ms ${timingFn} ${delay}ms, border-radius ${duration}ms ${timingFn} ${delay}ms`;
  const vectorPathTransition =
    duration === 0
      ? 'none'
      : `fill ${duration}ms ${timingFn} ${delay}ms, stroke ${duration}ms ${timingFn} ${delay}ms, stroke-width ${duration}ms ${timingFn} ${delay}ms`;

  return (
    <div
      className="composition-root"
      style={{
        transform: transformStyle(root),
        transition: rootTransition,
      }}
    >
      {visibleLayers.map(layer => {
        const props = resolveShapeLayerProps(states, stateIndex, layer);
        const shapeType = resolveShapeType(layer);
        const fillColor = colorWithOpacity(props.fill, props.fillOpacity);
        const strokeColor = colorWithOpacity(props.stroke, props.strokeOpacity);
        const svgStrokeWidth =
          layer.kind === 'icon' && layer.graphic && props.strokeWidth > 0
            ? graphicStroke(layer.graphic.viewBox, props.width, props.height, props.strokeWidth)
            : 0;

        return (
          <div
            key={layer.id}
            className={'canvas-layer' + (layer.kind === 'shape' ? ' is-shape' : ' is-icon')}
            style={{
              width: `${props.width}px`,
              height: `${props.height}px`,
              marginLeft: `${-props.width / 2}px`,
              marginTop: `${-props.height / 2}px`,
              transform: transformStyle(props),
              transition: layerTransition,
            }}
          >
            {layer.kind === 'shape' ? (
              isBoxShape(shapeType) ? (
                <div
                  className="shape-surface"
                  style={{
                    backgroundColor: fillColor,
                    borderRadius: `${resolveEffectiveCornerRadius(shapeType, props)}px`,
                    border:
                      props.strokeWidth > 0
                        ? `${props.strokeWidth}px solid ${strokeColor}`
                        : 'none',
                    transition: shapeTransition,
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
                      style={{ transition: vectorPathTransition }}
                    />
                  </svg>
                );
              })()
            ) : (
              <StaticLayerArtwork
                layer={layer}
                instance={instance}
                fillColor={fillColor}
                strokeColor={strokeColor}
                svgStrokeWidth={svgStrokeWidth}
                animateSvgPaths={false}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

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
  const prefersReduced = useReducedMotion() ?? false;

  if (motionEngine === 'framer-motion') {
    return (
      <FramerAnimatedComposition
        layers={layers}
        states={states}
        stateIndex={stateIndex}
        activeTransition={activeTransition}
        reduceMotion={prefersReduced}
      />
    );
  }
  if (motionEngine === 'animejs') {
    return (
      <AnimeAnimatedComposition
        layers={layers}
        states={states}
        stateIndex={stateIndex}
        activeTransition={activeTransition}
        reduceMotion={prefersReduced}
      />
    );
  }
  return (
    <CssAnimatedComposition
      layers={layers}
      states={states}
      stateIndex={stateIndex}
      activeTransition={activeTransition}
      reduceMotion={prefersReduced}
    />
  );
}
