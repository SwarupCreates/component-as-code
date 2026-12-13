import playbackSource from './playback.ts?raw';
import { projectInteractions } from './interactionGraph';
import {
  isDirectionalAnimation,
  isSpringEasing,
  resolveBezierTuple,
  resolveSpringConfig,
  resolveStateInteractions,
} from './motionMath';
import { resolveLayerTimings } from './layerTiming';
import type { ComponentProject, LayerBase, MotionEngine, StateInteraction, TransitionConfig } from './types';

function compactTransition(t: TransitionConfig, includeDelay = true) {
  const spring = isSpringEasing(t.easing);
  return {
    animation: t.animation,
    ...(isDirectionalAnimation(t.animation) ? { direction: t.direction ?? 'right' } : {}),
    easing: t.easing,
    ...(spring
      ? { spring: resolveSpringConfig(t) }
      : { bezier: resolveBezierTuple(t) }),
    durationMs: t.durationMs,
    ...(includeDelay && typeof t.delayMs === 'number' && t.delayMs > 0
      ? { delayMs: Math.max(0, t.delayMs) }
      : {}),
  };
}

function compactInteraction(i: StateInteraction, layers: LayerBase[]) {
  const timing = (direction: 1 | -1) => Object.fromEntries(
    Array.from(resolveLayerTimings(layers, i.transition, direction), ([id, channels]) => [
      id,
      {
        motion: compactTransition({ ...channels.motion.config, delayMs: channels.motion.delayMs }),
        opacity: compactTransition({ ...channels.opacity.config, delayMs: channels.opacity.delayMs }),
      },
    ]),
  );
  return {
    id: i.id,
    trigger: i.trigger,
    ...(i.trigger === 'after-delay' ? { delayMs: i.delayMs ?? 800 } : {}),
    ...(i.trigger === 'on-drag' && i.dragAxis && i.dragAxis !== 'any'
      ? { dragAxis: i.dragAxis }
      : {}),
    ...(i.trigger === 'key-gamepad' && i.key ? { key: i.key } : {}),
    ...(i.trigger === 'key-gamepad' && typeof i.gamepadButton === 'number'
      ? { gamepadButton: i.gamepadButton }
      : {}),
    action: i.action,
    ...(i.action === 'change-to' && i.destinationStateId
      ? { destinationStateId: i.destinationStateId }
      : {}),
    ...(i.action === 'open-link' && i.url ? { url: i.url } : {}),
    transition: {
      ...compactTransition(i.transition, i.trigger !== 'after-delay'),
      ...(i.transition.layerTiming && i.transition.animation === 'smart-animate'
        ? { layerTiming: { forward: timing(1), reverse: timing(-1) } }
        : {}),
    },
  };
}

export function serializeStatesMetadata(project: ComponentProject): string {
  const payload = projectInteractions(project).map(st => ({
    id: st.id,
    name: st.name,
    interactions: resolveStateInteractions(st, project.states)
      .filter(i => i.trigger !== 'none')
      .map(rule => compactInteraction(rule, project.layers)),
  }));
  return JSON.stringify(payload, null, 2);
}

export function buildMotionHelpers(engine: MotionEngine, ts: boolean, needsCssTiming = false): string {
  const lines: string[] = [];

  if (engine === 'framer-motion') {
    lines.push(
      `const formatTransform = ({ x, y, rotate, scale }${
        ts ? ': { x?: string | number; y?: string | number; rotate?: string | number; scale?: string | number }' : ''
      }) => \`translate(\${typeof x === 'number' ? x + 'px' : x ?? '0px'}, \${typeof y === 'number' ? y + 'px' : y ?? '0px'}) rotate(\${typeof rotate === 'number' ? rotate + 'deg' : rotate ?? '0deg'}) scale(\${scale ?? 1})\`;`,
      '',
      `function toMotionTransition(cfg${ts ? ': TransitionSpec' : ''}, delayMs${ts ? ': number' : ''}, reduce${ts ? ': boolean' : ''})${ts ? ': Record<string, unknown>' : ''} {`,
      `  if (reduce || cfg.animation === 'instant') return { duration: 0, delay: 0 };`,
      `  const delay = Math.max(0, delayMs) / 1000;`,
      `  if (cfg.spring) return { type: 'spring', stiffness: cfg.spring.stiffness, damping: cfg.spring.damping, mass: cfg.spring.mass, delay };`,
      `  return { type: 'tween', ease: cfg.bezier ?? [0, 0, 0.58, 1], duration: Math.max(0.01, cfg.durationMs / 1000), delay };`,
      `}`,
      '',
    );
  } else if (engine === 'animejs') {
    lines.push(
      `function toAnimeEase(cfg${ts ? ': TransitionSpec' : ''}) {`,
      `  if (cfg.spring) return spring(cfg.spring);`,
      `  const b = cfg.bezier ?? [0, 0, 0.58, 1];`,
      `  return cubicBezier(b[0], b[1], b[2], b[3]);`,
      `}`,
      '',
    );
  }

  if (engine === 'css' || needsCssTiming) {
    lines.push(
      `function solveSpring(s${ts ? ': { stiffness: number; damping: number; mass: number }' : ''}, t${ts ? ': number' : ''})${ts ? ': number' : ''} {`,
      `  if (t <= 0) return 0;`,
      `  const m = Math.max(0.05, s.mass);`,
      `  const w0 = Math.sqrt(s.stiffness / m);`,
      `  const z = s.damping / (2 * Math.sqrt(s.stiffness * m));`,
      `  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t)); }`,
      `  if (Math.abs(z - 1) < 1e-4) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);`,
      `  const sq = Math.sqrt(z * z - 1); const r1 = -w0 * (z - sq); const r2 = -w0 * (z + sq);`,
      `  return 1 + (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r1 - r2);`,
      `}`,
      '',
      `function toCssTransition(cfg${ts ? ': TransitionSpec' : ''}, delayMs${ts ? ': number' : ''}, reduce${ts ? ': boolean' : ''})${ts ? ': { durationMs: number; delayMs: number; timing: string }' : ''} {`,
      `  if (reduce || cfg.animation === 'instant') return { durationMs: 0, delayMs: 0, timing: 'linear' };`,
      `  if (cfg.spring) {`,
      `    const dur = Math.max(120, cfg.durationMs || 450); const pts${ts ? ': string[]' : ''} = [];`,
      `    for (let i = 0; i <= 24; i++) pts.push(solveSpring(cfg.spring, ((i / 24) * dur) / 1000).toFixed(4));`,
      `    return { durationMs: dur, delayMs: Math.max(0, delayMs), timing: \`linear(\${pts.join(', ')})\` };`,
      `  }`,
      `  const b = cfg.bezier ?? [0, 0, 0.58, 1];`,
      `  return { durationMs: Math.max(0, cfg.durationMs), delayMs: Math.max(0, delayMs), timing: \`cubic-bezier(\${b.join(', ')})\` };`,
      `}`,
      '',
    );
  }

  if (engine !== 'css') {
    lines.push(
      `function sceneVector(cfg${ts ? ': TransitionSpec' : ''}, sign${ts ? ': 1 | -1' : ''}) {`,
      `  const d = 72 * sign;`,
      `  switch (cfg.direction ?? 'right') {`,
      `    case 'left': return { dx: -d, dy: 0 };`,
      `    case 'right': return { dx: d, dy: 0 };`,
      `    case 'top': return { dx: 0, dy: -d };`,
      `    case 'bottom': return { dx: 0, dy: d };`,
      `  }`,
      `}`,
    );
  }

  return lines.join('\n');
}

export function buildStateMachineTypes(ts: boolean): string {
  if (!ts) return '';
  return [
    `type TransitionSpec = {`,
    `  animation: string;`,
    `  direction?: 'left' | 'right' | 'top' | 'bottom';`,
    `  easing: string;`,
    `  bezier?: [number, number, number, number];`,
    `  spring?: { stiffness: number; damping: number; mass: number };`,
    `  durationMs: number;`,
    `  delayMs?: number;`,
    `  layerTiming?: { forward: Record<string, { motion: TransitionSpec; opacity: TransitionSpec }>; reverse: Record<string, { motion: TransitionSpec; opacity: TransitionSpec }> };`,
    `};`,
    `type InteractionSpec = {`,
    `  id: string;`,
    `  trigger: string;`,
    `  delayMs?: number;`,
    `  dragAxis?: 'any' | 'horizontal' | 'vertical';`,
    `  key?: string;`,
    `  gamepadButton?: number;`,
    `  action: 'none' | 'change-to' | 'back' | 'play-pause' | 'open-link';`,
    `  destinationStateId?: string;`,
    `  url?: string;`,
    `  transition: TransitionSpec;`,
    `};`,
    `type StateSpec = {`,
    `  id: string;`,
    `  name: string;`,
    `  interactions: InteractionSpec[];`,
    `};`,
    '',
  ].join('\n');
}

export function buildPlaybackHook(ts: boolean) {
  return playbackSource.split('// BEGIN EXPORT')[1].split('// END EXPORT')[0]
    .replace('export function', 'function')
    .replace(/\/\*ts\*\/([\s\S]*?)\/\*end\*\//g, ts ? '$1' : '');
}

export function buildStateMachineBody({ statesJson, defaultId, ts }: {
  statesJson: string; defaultId: string; ts: boolean;
}) {
  return `  const states${ts ? ': StateSpec[]' : ''} = ${statesJson};
  const { current, txState, handlers, isSelected } = useGraphPlayback(states, ${JSON.stringify(defaultId)},
    { animation: 'smart-animate', easing: 'quick', spring: { stiffness: 300, damping: 20, mass: 1 }, durationMs: 300 },
    { enabled: true, stateOverride, controlledSelected, onSelectedChange });
  const activeState = current.id;`;
}
