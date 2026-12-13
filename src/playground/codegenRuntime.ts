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

export function buildStateMachineBody({
  statesJson,
  defaultId,
  selectedId,
  ts,
}: {
  statesJson: string;
  defaultId: string;
  selectedId?: string;
  ts: boolean;
}): string {
  const normKey = `const normalizeKey = (k${ts ? ': string' : ''}) => (k === ' ' ? 'Space' : k.length === 1 ? k.toLowerCase() : k);`;
  const dragMatch =
    `const matchDrag = (dx${ts ? ': number' : ''}, dy${ts ? ': number' : ''}, axis${ts ? ': string' : ''} = 'any') => ` +
    `(axis === 'horizontal' ? Math.abs(dx) >= 16 && Math.abs(dx) >= Math.abs(dy) * 0.7 : axis === 'vertical' ? Math.abs(dy) >= 16 && Math.abs(dy) >= Math.abs(dx) * 0.7 : Math.hypot(dx, dy) >= 16);`;

  return [
    `  const states${ts ? ': StateSpec[]' : ''} = ${statesJson};`,
    `  const [activeStateId, setActiveStateId] = useState(${JSON.stringify(defaultId)});`,
    `  const [paused, setPaused] = useState(false);`,
    `  const [txState, setTxState] = useState({`,
    `    config: (states.find(s => s.id === activeStateId)?.interactions[0]?.transition ?? { animation: 'smart-animate', easing: 'quick', spring: { stiffness: 300, damping: 20, mass: 1 }, durationMs: 300 })${ts ? ' as TransitionSpec' : ''},`,
    `    delayMs: 0,`,
    `    directionSign: 1${ts ? ' as 1 | -1' : ''},`,
    `    key: 0,`,
    `  });`,
    `  const historyRef = useRef${ts ? '<string[]>' : ''}([]);`,
    `  const tempRef = useRef${ts ? '<{ trigger: string; targetId: string; returnId: string; rule: InteractionSpec } | null>' : ''}(null);`,
    `  const pendingTimerRef = useRef${ts ? '<number | null>' : ''}(null);`,
    `  const pendingMetaRef = useRef${ts ? '<{ kind: "enter" | "transition"; trigger?: string; tempTrigger?: "while-hovering" | "while-pressing" } | null>' : ''}(null);`,
    `  const dragStartRef = useRef${ts ? '<{ x: number; y: number; fired: boolean } | null>' : ''}(null);`,
    `  const suppressClickRef = useRef(false);`,
    `  const pointerPressedRef = useRef(false);`,
    `  const txSeqRef = useRef(1);`,
    ``,
    `  const clearPending = () => {`,
    `    if (pendingTimerRef.current !== null) {`,
    `      window.clearTimeout(pendingTimerRef.current);`,
    `      pendingTimerRef.current = null;`,
    `    }`,
    `    pendingMetaRef.current = null;`,
    `  };`,
    ``,
    `  const overrideEntry = stateOverride ? states.find(s => s.name === stateOverride || s.id === stateOverride) : undefined;`,
    `  const hasOverride = Boolean(overrideEntry);`,
    selectedId
      ? `  const resolvedId = overrideEntry?.id ?? (controlledSelected !== undefined ? (controlledSelected ? ${JSON.stringify(selectedId)} : (activeStateId === ${JSON.stringify(selectedId)} ? ${JSON.stringify(defaultId)} : activeStateId)) : activeStateId);`
      : `  const resolvedId = overrideEntry?.id ?? activeStateId;`,
    `  const currentState = states.find(s => s.id === resolvedId) ?? states[0];`,
    `  const activeState = currentState.id;`,
    selectedId
      ? `  const isSelected = activeState === ${JSON.stringify(selectedId)};`
      : `  const isSelected = Boolean(controlledSelected);`,
    ``,
    `  const commitTransition = (nextId${ts ? ': string' : ''}, transition${ts ? ': TransitionSpec' : ''}, from${ts ? ': StateSpec' : ''}, opts${ts ? ': { revert?: boolean; temp?: "while-hovering" | "while-pressing"; rule?: InteractionSpec }' : ''} = {}) => {`,
    `    const target = states.find(s => s.id === nextId);`,
    `    if (!target || target.id === from.id) return;`,
    `    if (opts.temp && opts.rule) {`,
    `      tempRef.current = { trigger: opts.temp, targetId: target.id, returnId: from.id, rule: opts.rule };`,
    `    } else {`,
    `      tempRef.current = null;`,
    `      if (!opts.revert) historyRef.current = [...historyRef.current.slice(-19), from.id];`,
    `    }`,
    selectedId
      ? `    if (target.id === ${JSON.stringify(selectedId)}) onSelectedChange?.(true);\n    else if (from.id === ${JSON.stringify(selectedId)}) onSelectedChange?.(false);`
      : `    if (controlledSelected === undefined && from.id !== target.id) onSelectedChange?.(false);`,
    `    txSeqRef.current += 1;`,
    `    setTxState({ config: transition, delayMs: 0, directionSign: opts.revert ? -1 : 1, key: txSeqRef.current });`,
    `    setActiveStateId(target.id);`,
    `  };`,
    ``,
    `  const fireInteraction = (rule${ts ? ': InteractionSpec' : ''}, from${ts ? ': StateSpec' : ''}, temp${ts ? '?: "while-hovering" | "while-pressing"' : ''}) => {`,
    `    clearPending();`,
    `    const exec = () => {`,
    `      if (rule.action === 'none') return;`,
    `      if (rule.action === 'play-pause') { setPaused(p => !p); return; }`,
    `      if (rule.action === 'open-link') { if (rule.url && /^https?:\\/\\//i.test(rule.url)) window.open(rule.url, '_blank', 'noopener,noreferrer'); return; }`,
    `      if (rule.action === 'back') { const prev = historyRef.current.pop(); if (prev) commitTransition(prev, rule.transition, from, { revert: true }); return; }`,
    `      if (rule.action === 'change-to' && rule.destinationStateId) commitTransition(rule.destinationStateId, rule.transition, from, { temp, rule });`,
    `    };`,
    `    const waitMs = rule.trigger === 'after-delay' ? 0 : Math.max(0, rule.transition?.delayMs ?? 0);`,
    `    if (waitMs > 0) {`,
    `      pendingMetaRef.current = { kind: temp ? 'enter' : 'transition', trigger: rule.trigger, tempTrigger: temp };`,
    `      pendingTimerRef.current = window.setTimeout(() => { pendingTimerRef.current = null; pendingMetaRef.current = null; exec(); }, waitMs);`,
    `    } else { exec(); }`,
    `  };`,
    ``,
    `  const revertTemp = (kind${ts ? ': "while-hovering" | "while-pressing"' : ''}) => {`,
    `    const temp = tempRef.current;`,
    `    if (!temp || temp.trigger !== kind || currentState.id !== temp.targetId) return;`,
    `    clearPending();`,
    `    commitTransition(temp.returnId, temp.rule.transition, currentState, { revert: true });`,
    `  };`,
    ``,
    `  ${normKey}`,
    `  ${dragMatch}`,
    `  const rulesFor = (trig${ts ? ': string' : ''}) => currentState.interactions.filter(r => r.trigger === trig && r.action !== 'none');`,
    ``,
    `  useEffect(() => clearPending, []);`,
    ``,
    `  useEffect(() => {`,
    `    if (paused || hasOverride) return;`,
    `    const rule = rulesFor('after-delay')[0];`,
    `    if (!rule) return;`,
    `    const t = window.setTimeout(() => fireInteraction({ ...rule, transition: { ...rule.transition, delayMs: 0 } }, currentState), Math.max(0, rule.delayMs ?? 800));`,
    `    return () => window.clearTimeout(t);`,
    `  }, [activeState, paused, hasOverride]);`,
    ``,
    `  const keyPadRules = !hasOverride ? rulesFor('key-gamepad') : [];`,
    `  const hasKeyPad = keyPadRules.length > 0;`,
    `  useEffect(() => {`,
    `    if (!hasKeyPad) return;`,
    `    const onKey = (e${ts ? ': KeyboardEvent' : ''}) => {`,
    `      const m = keyPadRules.find(r => r.key && normalizeKey(r.key) === normalizeKey(e.key));`,
    `      if (m) { e.preventDefault(); fireInteraction(m, currentState); }`,
    `    };`,
    `    window.addEventListener('keydown', onKey);`,
    `    let raf = 0;`,
    `    const prev = new Map${ts ? '<number, boolean[]>' : ''}();`,
    `    const hasPad = keyPadRules.some(r => typeof r.gamepadButton === 'number');`,
    `    const poll = () => {`,
    `      for (const pad of navigator.getGamepads?.() ?? []) {`,
    `        if (!pad) continue;`,
    `        const last = prev.get(pad.index) ?? [];`,
    `        const curr = pad.buttons.map(b => b.pressed);`,
    `        for (const r of keyPadRules) { if (typeof r.gamepadButton === 'number' && curr[r.gamepadButton] && !last[r.gamepadButton]) fireInteraction(r, currentState); }`,
    `        prev.set(pad.index, curr);`,
    `      }`,
    `      raf = window.requestAnimationFrame(poll);`,
    `    };`,
    `    if (hasPad && typeof navigator.getGamepads === 'function') raf = window.requestAnimationFrame(poll);`,
    `    return () => { window.removeEventListener('keydown', onKey); if (raf) window.cancelAnimationFrame(raf); };`,
    `  }, [hasKeyPad, activeState]);`,
  ].join('\n');
}

export function buildInteractionButtonProps(ts: boolean): string {
  const ptrArg = ts ? '(e: reactPointerEvent<HTMLButtonElement>)' : 'e';
  return [
    `      onPointerEnter={${ptrArg} => {`,
    `        if (hasOverride) return;`,
    `        if (pendingTimerRef.current !== null && pendingMetaRef.current?.trigger === 'mouse-leave') { clearPending(); return; }`,
    `        if (e.pointerType !== 'touch') { const r = rulesFor('while-hovering')[0]; if (r) { fireInteraction(r, currentState, 'while-hovering'); return; } }`,
    `        const enter = rulesFor('mouse-enter')[0]; if (enter) fireInteraction(enter, currentState);`,
    `      }}`,
    `      onPointerLeave={() => {`,
    `        if (hasOverride) return;`,
    `        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-hovering') { clearPending(); return; }`,
    `        const leave = rulesFor('mouse-leave')[0]; if (leave) { fireInteraction(leave, currentState); return; }`,
    `        if (tempRef.current?.trigger === 'while-hovering') revertTemp('while-hovering');`,
    `      }}`,
    `      onFocus={() => {`,
    `        if (hasOverride || pointerPressedRef.current) return;`,
    `        if (pendingTimerRef.current !== null && pendingMetaRef.current?.trigger === 'mouse-leave') { clearPending(); return; }`,
    `        const r = rulesFor('while-hovering')[0]; if (r) fireInteraction(r, currentState, 'while-hovering');`,
    `      }}`,
    `      onBlur={() => {`,
    `        if (hasOverride) return;`,
    `        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-hovering') { clearPending(); return; }`,
    `        if (tempRef.current?.trigger === 'while-hovering') {`,
    `          const leave = rulesFor('mouse-leave')[0];`,
    `          if (leave) { fireInteraction(leave, currentState); return; }`,
    `          revertTemp('while-hovering');`,
    `        }`,
    `      }}`,
    `      onPointerDown={${ptrArg} => {`,
    `        if (hasOverride) return;`,
    `        pointerPressedRef.current = true;`,
    `        dragStartRef.current = { x: e.clientX, y: e.clientY, fired: false };`,
    `        if (pendingTimerRef.current !== null && pendingMetaRef.current?.trigger === 'mouse-up') { clearPending(); return; }`,
    `        const p = rulesFor('while-pressing')[0]; if (p) { fireInteraction(p, currentState, 'while-pressing'); return; }`,
    `        const d = rulesFor('mouse-down')[0]; if (d) fireInteraction(d, currentState);`,
    `      }}`,
    `      onPointerMove={${ptrArg} => {`,
    `        if (hasOverride || !dragStartRef.current || dragStartRef.current.fired) return;`,
    `        const d = rulesFor('on-drag')[0];`,
    `        if (d && matchDrag(e.clientX - dragStartRef.current.x, e.clientY - dragStartRef.current.y, d.dragAxis)) {`,
    `          dragStartRef.current.fired = true; suppressClickRef.current = true; fireInteraction(d, currentState);`,
    `        }`,
    `      }}`,
    `      onPointerUp={() => {`,
    `        window.setTimeout(() => { pointerPressedRef.current = false; }, 0);`,
    `        if (hasOverride) return;`,
    `        dragStartRef.current = null;`,
    `        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-pressing') { clearPending(); return; }`,
    `        const u = rulesFor('mouse-up')[0]; if (u) { fireInteraction(u, currentState); return; }`,
    `        if (tempRef.current?.trigger === 'while-pressing') revertTemp('while-pressing');`,
    `      }}`,
    `      onPointerCancel={() => {`,
    `        pointerPressedRef.current = false; dragStartRef.current = null;`,
    `        if (hasOverride) return;`,
    `        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-pressing') { clearPending(); return; }`,
    `        const u = rulesFor('mouse-up')[0]; if (u) { fireInteraction(u, currentState); return; }`,
    `        if (tempRef.current?.trigger === 'while-pressing') revertTemp('while-pressing');`,
    `      }}`,
    `      onClick={() => {`,
    `        if (hasOverride) return;`,
    `        if (suppressClickRef.current) { suppressClickRef.current = false; return; }`,
    `        const c = rulesFor('on-click')[0]; if (c) fireInteraction(c, currentState);`,
    `      }}`,
  ].join('\n');
}
