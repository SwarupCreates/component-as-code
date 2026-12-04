import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties as cssProperties, type PointerEvent as reactPointerEvent } from 'react';

type RootFrame = { x: number; y: number; rotate: number; scale: number; transform: string; reflection?: string };
type GroupLayerFrame = RootFrame & { opacity: number; width: number; height: number; marginLeft: number; marginTop: number };
type VectorShapeLayerFrame = RootFrame & { opacity: number; width: number; height: number; marginLeft: number; marginTop: number; viewBox: string; d: string; fill: string; stroke: string; strokeWidth: number; strokeLinecap: 'butt' | 'round' | 'square'; strokeLinejoin: 'miter' | 'round' | 'bevel'; openD?: string; fillRule?: 'nonzero' | 'evenodd'; topology?: number; contours?: string[]; pattern?: { strokeDasharray: string; strokeDashoffset: number; strokeLinecap: 'butt' | 'round' | 'square' }; maskWidth?: number; maskHeight?: number; trim?: { stroke: string; start: number; end: number; offset: number; direction: string; length: number; position: number; dasharray: string; dashoffset: number; visibility: 'hidden' | 'inherit' } };
type TransitionSpec = {
  animation: string;
  direction?: 'left' | 'right' | 'top' | 'bottom';
  easing: string;
  bezier?: [number, number, number, number];
  spring?: { stiffness: number; damping: number; mass: number };
  durationMs: number;
  delayMs?: number;
  layerTiming?: { forward: Record<string, { motion: TransitionSpec; opacity: TransitionSpec }>; reverse: Record<string, { motion: TransitionSpec; opacity: TransitionSpec }> };
};
type InteractionSpec = {
  trigger: string;
  delayMs?: number;
  dragAxis?: 'any' | 'horizontal' | 'vertical';
  key?: string;
  gamepadButton?: number;
  action: 'none' | 'change-to' | 'back' | 'play-pause' | 'open-link';
  destinationStateId?: string;
  url?: string;
  transition: TransitionSpec;
};
type StateSpec = {
  id: string;
  name: string;
  interactions: InteractionSpec[];
};
export interface CACLogoAnimation1Props {
  className?: string;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  stateOverride?: string;
}

const motionQuery = '(prefers-reduced-motion: reduce)';
const prefersReducedMotion = () => window.matchMedia?.(motionQuery)?.matches ?? false;
function subscribeMotion(notify: () => void) {
  const media = window.matchMedia?.(motionQuery);
  media?.addEventListener('change', notify);
  return () => media?.removeEventListener('change', notify);
}

const formatTransform = ({ x, y, rotate, scale }: { x?: string | number; y?: string | number; rotate?: string | number; scale?: string | number }) => `translate(${typeof x === 'number' ? x + 'px' : x ?? '0px'}, ${typeof y === 'number' ? y + 'px' : y ?? '0px'}) rotate(${typeof rotate === 'number' ? rotate + 'deg' : rotate ?? '0deg'}) scale(${scale ?? 1})`;

function toMotionTransition(cfg: TransitionSpec, delayMs: number, reduce: boolean): Record<string, unknown> {
  if (reduce || cfg.animation === 'instant') return { duration: 0, delay: 0 };
  const delay = Math.max(0, delayMs) / 1000;
  if (cfg.spring) return { type: 'spring', stiffness: cfg.spring.stiffness, damping: cfg.spring.damping, mass: cfg.spring.mass, delay };
  return { type: 'tween', ease: cfg.bezier ?? [0, 0, 0.58, 1], duration: Math.max(0.01, cfg.durationMs / 1000), delay };
}

function solveSpring(s: { stiffness: number; damping: number; mass: number }, t: number): number {
  if (t <= 0) return 0;
  const m = Math.max(0.05, s.mass);
  const w0 = Math.sqrt(s.stiffness / m);
  const z = s.damping / (2 * Math.sqrt(s.stiffness * m));
  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t)); }
  if (Math.abs(z - 1) < 1e-4) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const sq = Math.sqrt(z * z - 1); const r1 = -w0 * (z - sq); const r2 = -w0 * (z + sq);
  return 1 + (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r1 - r2);
}

function toCssTransition(cfg: TransitionSpec, delayMs: number, reduce: boolean): { durationMs: number; delayMs: number; timing: string } {
  if (reduce || cfg.animation === 'instant') return { durationMs: 0, delayMs: 0, timing: 'linear' };
  if (cfg.spring) {
    const dur = Math.max(120, cfg.durationMs || 450); const pts: string[] = [];
    for (let i = 0; i <= 24; i++) pts.push(solveSpring(cfg.spring, ((i / 24) * dur) / 1000).toFixed(4));
    return { durationMs: dur, delayMs: Math.max(0, delayMs), timing: `linear(${pts.join(', ')})` };
  }
  const b = cfg.bezier ?? [0, 0, 0.58, 1];
  return { durationMs: Math.max(0, cfg.durationMs), delayMs: Math.max(0, delayMs), timing: `cubic-bezier(${b.join(', ')})` };
}

function sceneVector(cfg: TransitionSpec, sign: 1 | -1) {
  const d = 72 * sign;
  switch (cfg.direction ?? 'right') {
    case 'left': return { dx: -d, dy: 0 };
    case 'right': return { dx: d, dy: 0 };
    case 'top': return { dx: 0, dy: -d };
    case 'bottom': return { dx: 0, dy: d };
  }
}

export function CACLogoAnimation1({
  className = '',
  selected: controlledSelected,
  onSelectedChange,
  stateOverride,
}: CACLogoAnimation1Props) {
  const instanceId = useId();
  const reduceMotion = useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);
  const states: StateSpec[] = [
  {
    "id": "state-default",
    "name": "Default",
    "interactions": [
      {
        "trigger": "mouse-enter",
        "action": "change-to",
        "destinationStateId": "state-mx93bltb-3",
        "transition": {
          "animation": "smart-animate",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93bltb-3",
    "name": "State 2",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 500,
        "action": "change-to",
        "destinationStateId": "state-mx93cnq4-5",
        "transition": {
          "animation": "smart-animate",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93cnq4-5",
    "name": "State 3",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 500,
        "action": "change-to",
        "destinationStateId": "state-mx93d523-6",
        "transition": {
          "animation": "smart-animate",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93d523-6",
    "name": "State 4",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 500,
        "action": "change-to",
        "destinationStateId": "state-mx93dv48-7",
        "transition": {
          "animation": "smart-animate",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93dv48-7",
    "name": "State 5",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 400,
        "action": "change-to",
        "destinationStateId": "state-mx93e6zb-8",
        "transition": {
          "animation": "instant",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93e6zb-8",
    "name": "State 6",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 300,
        "action": "change-to",
        "destinationStateId": "state-mx93gqfh-9",
        "transition": {
          "animation": "instant",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93gqfh-9",
    "name": "State 7",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 300,
        "action": "change-to",
        "destinationStateId": "state-mx93h6ej-10",
        "transition": {
          "animation": "instant",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93h6ej-10",
    "name": "State 8",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 300,
        "action": "change-to",
        "destinationStateId": "state-mx93i6of-11",
        "transition": {
          "animation": "instant",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  },
  {
    "id": "state-mx93i6of-11",
    "name": "State 9",
    "interactions": [
      {
        "trigger": "after-delay",
        "delayMs": 400,
        "action": "change-to",
        "destinationStateId": "state-default",
        "transition": {
          "animation": "smart-animate",
          "easing": "quick",
          "spring": {
            "stiffness": 300,
            "damping": 20,
            "mass": 1
          },
          "durationMs": 300
        }
      }
    ]
  }
];
  const [activeStateId, setActiveStateId] = useState("state-default");
  const [paused, setPaused] = useState(false);
  const [txState, setTxState] = useState({
    config: (states[0]?.interactions[0]?.transition ?? { animation: 'smart-animate', easing: 'quick', spring: { stiffness: 300, damping: 20, mass: 1 }, durationMs: 300 }) as TransitionSpec,
    delayMs: 0,
    directionSign: 1 as 1 | -1,
    key: 0,
  });
  const historyRef = useRef<string[]>([]);
  const tempRef = useRef<{ trigger: string; targetId: string; returnId: string; rule: InteractionSpec } | null>(null);
  const pendingTimerRef = useRef<number | null>(null);
  const pendingMetaRef = useRef<{ kind: "enter" | "transition"; trigger?: string; tempTrigger?: "while-hovering" | "while-pressing" } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; fired: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const pointerPressedRef = useRef(false);
  const txSeqRef = useRef(1);

  const clearPending = () => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    pendingMetaRef.current = null;
  };

  const overrideEntry = stateOverride ? states.find(s => s.name === stateOverride || s.id === stateOverride) : undefined;
  const hasOverride = Boolean(overrideEntry);
  const resolvedId = overrideEntry?.id ?? activeStateId;
  const currentState = states.find(s => s.id === resolvedId) ?? states[0];
  const activeState = currentState.id;
  const isSelected = Boolean(controlledSelected);

  const commitTransition = (nextId: string, transition: TransitionSpec, from: StateSpec, opts: { revert?: boolean; temp?: "while-hovering" | "while-pressing"; rule?: InteractionSpec } = {}) => {
    const target = states.find(s => s.id === nextId);
    if (!target || target.id === from.id) return;
    if (opts.temp && opts.rule) {
      tempRef.current = { trigger: opts.temp, targetId: target.id, returnId: from.id, rule: opts.rule };
    } else {
      tempRef.current = null;
      if (!opts.revert) historyRef.current = [...historyRef.current.slice(-19), from.id];
    }
    if (controlledSelected === undefined && from.id !== target.id) onSelectedChange?.(false);
    txSeqRef.current += 1;
    setTxState({ config: transition, delayMs: 0, directionSign: opts.revert ? -1 : 1, key: txSeqRef.current });
    setActiveStateId(target.id);
  };

  const fireInteraction = (rule: InteractionSpec, from: StateSpec, temp?: "while-hovering" | "while-pressing") => {
    clearPending();
    const exec = () => {
      if (rule.action === 'none') return;
      if (rule.action === 'play-pause') { setPaused(p => !p); return; }
      if (rule.action === 'open-link') { if (rule.url && /^https?:\/\//i.test(rule.url)) window.open(rule.url, '_blank', 'noopener,noreferrer'); return; }
      if (rule.action === 'back') { const prev = historyRef.current.pop(); if (prev) commitTransition(prev, rule.transition, from, { revert: true }); return; }
      if (rule.action === 'change-to' && rule.destinationStateId) commitTransition(rule.destinationStateId, rule.transition, from, { temp, rule });
    };
    const waitMs = rule.trigger === 'after-delay' ? 0 : Math.max(0, rule.transition?.delayMs ?? 0);
    if (waitMs > 0) {
      pendingMetaRef.current = { kind: temp ? 'enter' : 'transition', trigger: rule.trigger, tempTrigger: temp };
      pendingTimerRef.current = window.setTimeout(() => { pendingTimerRef.current = null; pendingMetaRef.current = null; exec(); }, waitMs);
    } else { exec(); }
  };

  const revertTemp = (kind: "while-hovering" | "while-pressing") => {
    const temp = tempRef.current;
    if (!temp || temp.trigger !== kind || currentState.id !== temp.targetId) return;
    clearPending();
    commitTransition(temp.returnId, temp.rule.transition, currentState, { revert: true });
  };

  const normalizeKey = (k: string) => (k === ' ' ? 'Space' : k.length === 1 ? k.toLowerCase() : k);
  const matchDrag = (dx: number, dy: number, axis: string = 'any') => (axis === 'horizontal' ? Math.abs(dx) >= 16 && Math.abs(dx) >= Math.abs(dy) * 0.7 : axis === 'vertical' ? Math.abs(dy) >= 16 && Math.abs(dy) >= Math.abs(dx) * 0.7 : Math.hypot(dx, dy) >= 16);
  const rulesFor = (trig: string) => currentState.interactions.filter(r => r.trigger === trig && r.action !== 'none');

  useEffect(() => clearPending, []);

  useEffect(() => {
    if (paused || hasOverride) return;
    const rule = rulesFor('after-delay')[0];
    if (!rule) return;
    const t = window.setTimeout(() => fireInteraction({ ...rule, transition: { ...rule.transition, delayMs: 0 } }, currentState), Math.max(0, rule.delayMs ?? 800));
    return () => window.clearTimeout(t);
  }, [activeState, paused, hasOverride]);

  const keyPadRules = !hasOverride ? rulesFor('key-gamepad') : [];
  const hasKeyPad = keyPadRules.length > 0;
  useEffect(() => {
    if (!hasKeyPad) return;
    const onKey = (e: KeyboardEvent) => {
      const m = keyPadRules.find(r => r.key && normalizeKey(r.key) === normalizeKey(e.key));
      if (m) { e.preventDefault(); fireInteraction(m, currentState); }
    };
    window.addEventListener('keydown', onKey);
    let raf = 0;
    const prev = new Map<number, boolean[]>();
    const hasPad = keyPadRules.some(r => typeof r.gamepadButton === 'number');
    const poll = () => {
      for (const pad of navigator.getGamepads?.() ?? []) {
        if (!pad) continue;
        const last = prev.get(pad.index) ?? [];
        const curr = pad.buttons.map(b => b.pressed);
        for (const r of keyPadRules) { if (typeof r.gamepadButton === 'number' && curr[r.gamepadButton] && !last[r.gamepadButton]) fireInteraction(r, currentState); }
        prev.set(pad.index, curr);
      }
      raf = window.requestAnimationFrame(poll);
    };
    if (hasPad && typeof navigator.getGamepads === 'function') raf = window.requestAnimationFrame(poll);
    return () => { window.removeEventListener('keydown', onKey); if (raf) window.cancelAnimationFrame(raf); };
  }, [hasKeyPad, activeState]);

  const rootStates: Record<string, RootFrame> = {
    "state-default": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93bltb-3": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93cnq4-5": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93d523-6": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93dv48-7": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93e6zb-8": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93gqfh-9": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93h6ej-10": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    },
    "state-mx93i6of-11": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      transform: "translate(0px, 0px) rotate(0deg) scale(1)",
    }
  };
  const rootCurrent = rootStates[activeState] ?? rootStates["state-default"];

  const layer1States: Record<string, GroupLayerFrame> = {
    "state-default": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93bltb-3": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93cnq4-5": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93d523-6": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93dv48-7": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93e6zb-8": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93gqfh-9": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93h6ej-10": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    },
    "state-mx93i6of-11": {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1.598,
      opacity: 1,
      width: 96,
      height: 66,
      marginLeft: -48,
      marginTop: -33,
      transform: "translate(0px, 0px) rotate(0deg) scale(1.598)",
    }
  };
  const layer1StatesCurrent = layer1States[activeState] ?? layer1States["state-default"];

  const layer2States: Record<string, GroupLayerFrame> = {
    "state-default": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93bltb-3": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93cnq4-5": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93d523-6": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93dv48-7": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93e6zb-8": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93gqfh-9": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93h6ej-10": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    },
    "state-mx93i6of-11": {
      x: -0.072,
      y: 0.014,
      rotate: 0,
      scale: 0.3265,
      opacity: 1,
      width: 277.565,
      height: 185.175,
      marginLeft: -138.7825,
      marginTop: -92.5875,
      transform: "translate(-0.072px, 0.014px) rotate(0deg) scale(0.3265)",
    }
  };
  const layer2StatesCurrent = layer2States[activeState] ?? layer2States["state-default"];

  const layer3States: Record<string, VectorShapeLayerFrame> = {
    "state-default": {
      x: -4.192900000000009,
      y: 0.00047999999999603915,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-4.192900000000009px, 0.00047999999999603915px) rotate(0deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93bltb-3": {
      x: -11,
      y: 9,
      rotate: 2,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-11px, 9px) rotate(2deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93cnq4-5": {
      x: -13,
      y: 7,
      rotate: -8,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-13px, 7px) rotate(-8deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93d523-6": {
      x: -8,
      y: 5,
      rotate: -5,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-8px, 5px) rotate(-5deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93dv48-7": {
      x: -4.192900000000009,
      y: 0,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-4.192900000000009px, 0px) rotate(0deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93e6zb-8": {
      x: -4.192900000000009,
      y: 0.00047999999999603915,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-4.192900000000009px, 0.00047999999999603915px) rotate(0deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93gqfh-9": {
      x: -4.192900000000009,
      y: 0.00047999999999603915,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-4.192900000000009px, 0.00047999999999603915px) rotate(0deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93h6ej-10": {
      x: -4.192900000000009,
      y: 0.00047999999999603915,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-4.192900000000009px, 0.00047999999999603915px) rotate(0deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93i6of-11": {
      x: -4.192900000000009,
      y: 0.00047999999999603915,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 121.6078,
      height: 185.17504,
      marginLeft: -60.8039,
      marginTop: -92.58752,
      transform: "translate(-4.192900000000009px, 0.00047999999999603915px) rotate(0deg) scale(1)",
      viewBox: "-60.8039 -92.58752 121.6078 185.17504",
      d: "M 13.96091342 -93.99829247 L -58.99443096 76.29271456 L 54.13248942 55.63058191 M 38.19713404 -2.065245 L 65.32948942 85.34772702",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    }
  };
  const layer3StatesCurrent = layer3States[activeState] ?? layer3States["state-default"];

  const layer4States: Record<string, VectorShapeLayerFrame> = {
    "state-default": {
      x: -91.5002829421514,
      y: -31.018588669491578,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-91.5002829421514px, -31.018588669491578px) rotate(0deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93bltb-3": {
      x: -91.5002829421514,
      y: -31.018588669491578,
      rotate: 7,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-91.5002829421514px, -31.018588669491578px) rotate(7deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93cnq4-5": {
      x: -91.5002829421514,
      y: -31.018588669491578,
      rotate: 7,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-91.5002829421514px, -31.018588669491578px) rotate(7deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93d523-6": {
      x: -95,
      y: -25,
      rotate: -1,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-95px, -25px) rotate(-1deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93dv48-7": {
      x: -95,
      y: -25,
      rotate: -1,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-95px, -25px) rotate(-1deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93e6zb-8": {
      x: -95,
      y: -25,
      rotate: -1,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-95px, -25px) rotate(-1deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93gqfh-9": {
      x: -95,
      y: -25,
      rotate: -1,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-95px, -25px) rotate(-1deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93h6ej-10": {
      x: -95,
      y: -25,
      rotate: -1,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-95px, -25px) rotate(-1deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93i6of-11": {
      x: -95,
      y: -25,
      rotate: -1,
      scale: 1,
      opacity: 1,
      width: 94.5645658843028,
      height: 123.13690266101685,
      marginLeft: -47.2822829421514,
      marginTop: -61.568451330508424,
      transform: "translate(-95px, -25px) rotate(-1deg) scale(1)",
      viewBox: "-47.28228294 -61.56845133 94.56456588 123.13690266",
      d: "M 47.28228294 -30.67711133 L 42.99688294 -61.56845133 L -46.98874706 -51.98151133 C -49.84542706 -15.05391133 -32.82691706 86.43158867 47.28228294 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    }
  };
  const layer4StatesCurrent = layer4States[activeState] ?? layer4States["state-default"];

  const layer5States: Record<string, VectorShapeLayerFrame> = {
    "state-default": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(0deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93bltb-3": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 12,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(12deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93cnq4-5": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 12,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(12deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93d523-6": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: -1,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(-1deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93dv48-7": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 4,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(4deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93e6zb-8": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 4,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(4deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93gqfh-9": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 4,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(4deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93h6ej-10": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 4,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(4deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93i6of-11": {
      x: 91.49970512986641,
      y: -31.018588669491578,
      rotate: 4,
      scale: 1,
      opacity: 1,
      width: 94.56458974026717,
      height: 123.13690266101685,
      marginLeft: -47.28229487013358,
      marginTop: -61.568451330508424,
      transform: "translate(91.49970512986641px, -31.018588669491578px) rotate(4deg) scale(1)",
      viewBox: "-47.28229487 -61.56845133 94.56458974 123.13690266",
      d: "M 47.28229487 -30.67711133 L 42.99729487 -61.56845133 L -46.98870513 -51.98151133 C -49.84570513 -15.05391133 -32.82670513 86.43158867 47.28229487 55.93158867",
      fill: "none",
      stroke: "rgba(0, 0, 0, 1)",
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    }
  };
  const layer5StatesCurrent = layer5States[activeState] ?? layer5States["state-default"];

  const layer6States: Record<string, VectorShapeLayerFrame> = {
    "state-default": {
      x: -74.7826,
      y: -31.66305,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-74.7826px, -31.66305px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93bltb-3": {
      x: -106,
      y: -44,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-106px, -44px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93cnq4-5": {
      x: -74,
      y: -7,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-74px, -7px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93d523-6": {
      x: -75,
      y: -46,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-75px, -46px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93dv48-7": {
      x: -76,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-76px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93e6zb-8": {
      x: -76,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-76px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":0.03,"offset":0,"direction":"forward","length":0.03,"position":0,"dasharray":"0.03px 0.971px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 0)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93gqfh-9": {
      x: -76,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-76px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93h6ej-10": {
      x: -76,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-76px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":0,"offset":0,"direction":"forward","length":0,"position":0,"dasharray":"0px 1.001px","dashoffset":0,"visibility":"hidden","stroke":"rgba(0, 0, 0, 0)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    },
    "state-mx93i6of-11": {
      x: -76,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.847899999999996,
      marginLeft: -0.5,
      marginTop: -17.923949999999998,
      transform: "translate(-76px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "bevel",
    }
  };
  const layer6StatesCurrent = layer6States[activeState] ?? layer6States["state-default"];

  const layer7States: Record<string, VectorShapeLayerFrame> = {
    "state-default": {
      x: 115.21699999999998,
      y: -31.793450000000007,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(115.21699999999998px, -31.793450000000007px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93bltb-3": {
      x: 82,
      y: -44,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(82px, -44px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93cnq4-5": {
      x: 98,
      y: -7,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(98px, -7px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93d523-6": {
      x: 116,
      y: -46,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(116px, -46px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93dv48-7": {
      x: 105,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(105px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93e6zb-8": {
      x: 105,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(105px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":0.07,"offset":0,"direction":"forward","length":0.07,"position":0,"dasharray":"0.07px 0.931px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 0)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93gqfh-9": {
      x: 105,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(105px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0,"direction":"forward","length":1,"position":0,"dasharray":"1.001px 0px","dashoffset":0,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93h6ej-10": {
      x: 105,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(105px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":0,"offset":0,"direction":"forward","length":0,"position":0,"dasharray":"0px 1.001px","dashoffset":0,"visibility":"hidden","stroke":"rgba(0, 0, 0, 0)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    "state-mx93i6of-11": {
      x: 105,
      y: -37,
      rotate: 0,
      scale: 1,
      opacity: 1,
      width: 1,
      height: 35.8479,
      marginLeft: -0.5,
      marginTop: -17.92395,
      transform: "translate(105px, -37px) rotate(0deg) scale(1)",
      viewBox: "-0.5 -17.92395 1 35.8479",
      d: "M 0 -17.92395 L 0 17.92395",
      fill: "none",
      stroke: "none",
      trim: {"start":0,"end":1,"offset":0.69,"direction":"forward","length":1,"position":0.69,"dasharray":"1.001px 0px","dashoffset":-0.69,"visibility":"inherit","stroke":"rgba(0, 0, 0, 1)"},
      strokeWidth: 16,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }
  };
  const layer7StatesCurrent = layer7States[activeState] ?? layer7States["state-default"];
  const layerCssTiming = (id: string) => {
    const config = txState.config;
    const layer = (txState.directionSign === -1 ? config.layerTiming?.reverse : config.layerTiming?.forward)?.[id]?.motion;
    const timing = toCssTransition(layer ?? config, layer?.delayMs ?? txState.delayMs, reduceMotion || config.animation !== 'smart-animate');
    if (timing.durationMs || timing.delayMs) return timing.durationMs + 'ms ' + timing.timing + ' ' + timing.delayMs + 'ms';
  };
  const trimCssTransition = (id: string) => {
    const value = layerCssTiming(id);
    return value ? ["stroke","stroke-width","stroke-dasharray","stroke-dashoffset","visibility"].map(property => property + ' ' + value).join(', ') : 'none';
  };

  const tx = toMotionTransition(txState.config, txState.delayMs, reduceMotion);
  const isSmart = txState.config.animation === 'smart-animate' || txState.config.animation === 'instant';
  const layerTx = isSmart ? tx : { duration: 0 };
  const layerMotion = (id: string, frame = false) => {
    const timing = (txState.directionSign === -1 ? txState.config.layerTiming?.reverse : txState.config.layerTiming?.forward)?.[id];
    if (!timing) return layerTx;
    const motion = toMotionTransition(timing.motion, timing.motion.delayMs ?? 0, reduceMotion);
    return frame ? { default: motion, opacity: toMotionTransition(timing.opacity, timing.opacity.delayMs ?? 0, reduceMotion) } : motion;
  };
  const { dx, dy } = sceneVector(txState.config, txState.directionSign);
  const isDissolve = txState.config.animation === 'dissolve';
  const isFade = isDissolve || txState.config.animation === 'slide-in' || txState.config.animation === 'slide-out';
  const enterFrom = isDissolve ? { opacity: 0, x: 0, y: 0 } : (txState.config.animation === 'move-out' || txState.config.animation === 'slide-out') ? { opacity: isFade ? 0.35 : 1, x: 0, y: 0 } : { opacity: isFade ? 0 : 1, x: dx, y: dy };
  const exitTo = isDissolve ? { opacity: 0, x: 0, y: 0 } : txState.config.animation === 'move-in' ? { opacity: 1, x: 0, y: 0 } : (txState.config.animation === 'push' || txState.config.animation === 'move-out' || txState.config.animation === 'slide-out') ? { opacity: isFade ? 0 : 1, x: -dx, y: -dy } : { opacity: 0, x: 0, y: 0 };

  const coreScene = (
    <motion.span
      initial={false}
      animate={{ x: rootCurrent.x, y: rootCurrent.y, rotate: rootCurrent.rotate, scale: rootCurrent.scale }}
      transformTemplate={formatTransform}
      transition={layerTx}
      style={{ position: 'relative', width: 0, height: 0, display: 'block' }}
    >
        {/* Logo */}
        <motion.div
          initial={false}
          animate={{
            x: layer1StatesCurrent.x,
            y: layer1StatesCurrent.y,
            rotate: layer1StatesCurrent.rotate,
            scale: layer1StatesCurrent.scale,
            opacity: layer1StatesCurrent.opacity,
            width: layer1StatesCurrent.width,
            height: layer1StatesCurrent.height,
            marginLeft: layer1StatesCurrent.marginLeft,
            marginTop: layer1StatesCurrent.marginTop,
          }}
          transformTemplate={formatTransform}
          transition={layerMotion("svg-mx939ijv-2", true)}
          style={{ position: 'absolute', left: '50%', top: '50%' }}
        >
          {/* logo */}
          <motion.div
            initial={false}
            animate={{
              x: layer2StatesCurrent.x,
              y: layer2StatesCurrent.y,
              rotate: layer2StatesCurrent.rotate,
              scale: layer2StatesCurrent.scale,
              opacity: layer2StatesCurrent.opacity,
              width: layer2StatesCurrent.width,
              height: layer2StatesCurrent.height,
              marginLeft: layer2StatesCurrent.marginLeft,
              marginTop: layer2StatesCurrent.marginTop,
            }}
            transformTemplate={formatTransform}
            transition={layerMotion("svg-mx939ijv-2-svg-2", true)}
            style={{ position: 'absolute', left: '50%', top: '50%' }}
          >
            {/* A */}
            <motion.div
              initial={false}
              animate={{
                x: layer3StatesCurrent.x,
                y: layer3StatesCurrent.y,
                rotate: layer3StatesCurrent.rotate,
                scale: layer3StatesCurrent.scale,
                opacity: layer3StatesCurrent.opacity,
                width: layer3StatesCurrent.width,
                height: layer3StatesCurrent.height,
                marginLeft: layer3StatesCurrent.marginLeft,
                marginTop: layer3StatesCurrent.marginTop,
              }}
              transformTemplate={formatTransform}
              transition={layerMotion("svg-mx939ijv-2-svg-3", true)}
              style={{ position: 'absolute', left: '50%', top: '50%' }}
            >
              <svg viewBox={layer3StatesCurrent.viewBox} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}>
                <motion.path
                  d={layer3StatesCurrent.d}
                  initial={false}
                  animate={{ d: layer3StatesCurrent.d, fill: layer3StatesCurrent.fill, stroke: layer3StatesCurrent.stroke, strokeWidth: layer3StatesCurrent.strokeWidth }}
                  transition={layerMotion("svg-mx939ijv-2-svg-3")}
                  fillRule={"nonzero"}
                  strokeLinecap={layer3StatesCurrent.strokeLinecap}
                  strokeLinejoin={layer3StatesCurrent.strokeLinejoin}
                />
              </svg>
            </motion.div>

            {/* C1 */}
            <motion.div
              initial={false}
              animate={{
                x: layer4StatesCurrent.x,
                y: layer4StatesCurrent.y,
                rotate: layer4StatesCurrent.rotate,
                scale: layer4StatesCurrent.scale,
                opacity: layer4StatesCurrent.opacity,
                width: layer4StatesCurrent.width,
                height: layer4StatesCurrent.height,
                marginLeft: layer4StatesCurrent.marginLeft,
                marginTop: layer4StatesCurrent.marginTop,
              }}
              transformTemplate={formatTransform}
              transition={layerMotion("svg-mx939ijv-2-svg-4", true)}
              style={{ position: 'absolute', left: '50%', top: '50%' }}
            >
              <svg viewBox={layer4StatesCurrent.viewBox} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}>
                <motion.path
                  d={layer4StatesCurrent.d}
                  initial={false}
                  animate={{ d: layer4StatesCurrent.d, fill: layer4StatesCurrent.fill, stroke: layer4StatesCurrent.stroke, strokeWidth: layer4StatesCurrent.strokeWidth }}
                  transition={layerMotion("svg-mx939ijv-2-svg-4")}
                  fillRule={"nonzero"}
                  strokeLinecap={layer4StatesCurrent.strokeLinecap}
                  strokeLinejoin={layer4StatesCurrent.strokeLinejoin}
                />
              </svg>
            </motion.div>

            {/* C2 */}
            <motion.div
              initial={false}
              animate={{
                x: layer5StatesCurrent.x,
                y: layer5StatesCurrent.y,
                rotate: layer5StatesCurrent.rotate,
                scale: layer5StatesCurrent.scale,
                opacity: layer5StatesCurrent.opacity,
                width: layer5StatesCurrent.width,
                height: layer5StatesCurrent.height,
                marginLeft: layer5StatesCurrent.marginLeft,
                marginTop: layer5StatesCurrent.marginTop,
              }}
              transformTemplate={formatTransform}
              transition={layerMotion("svg-mx939ijv-2-svg-5", true)}
              style={{ position: 'absolute', left: '50%', top: '50%' }}
            >
              <svg viewBox={layer5StatesCurrent.viewBox} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}>
                <motion.path
                  d={layer5StatesCurrent.d}
                  initial={false}
                  animate={{ d: layer5StatesCurrent.d, fill: layer5StatesCurrent.fill, stroke: layer5StatesCurrent.stroke, strokeWidth: layer5StatesCurrent.strokeWidth }}
                  transition={layerMotion("svg-mx939ijv-2-svg-5")}
                  fillRule={"nonzero"}
                  strokeLinecap={layer5StatesCurrent.strokeLinecap}
                  strokeLinejoin={layer5StatesCurrent.strokeLinejoin}
                />
              </svg>
            </motion.div>

            {/* eye1 */}
            <motion.div
              initial={false}
              animate={{
                x: layer6StatesCurrent.x,
                y: layer6StatesCurrent.y,
                rotate: layer6StatesCurrent.rotate,
                scale: layer6StatesCurrent.scale,
                opacity: layer6StatesCurrent.opacity,
                width: layer6StatesCurrent.width,
                height: layer6StatesCurrent.height,
                marginLeft: layer6StatesCurrent.marginLeft,
                marginTop: layer6StatesCurrent.marginTop,
              }}
              transformTemplate={formatTransform}
              transition={layerMotion("svg-mx939ijv-2-svg-6", true)}
              style={{ position: 'absolute', left: '50%', top: '50%' }}
            >
              <svg viewBox={layer6StatesCurrent.viewBox} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}>
                <motion.path
                  d={layer6StatesCurrent.d}
                  initial={false}
                  animate={{ d: layer6StatesCurrent.d, fill: layer6StatesCurrent.fill, stroke: layer6StatesCurrent.stroke, strokeWidth: layer6StatesCurrent.strokeWidth }}
                  transition={layerMotion("svg-mx939ijv-2-svg-6")}
                  fillRule={"nonzero"}
                  strokeLinecap={layer6StatesCurrent.strokeLinecap}
                  strokeLinejoin={layer6StatesCurrent.strokeLinejoin}
                />
                <path d={"M 0 -17.92395 L 0 17.92395"} className="shape-trim-stroke" pathLength={1} fill="none" strokeLinecap={layer6StatesCurrent.strokeLinecap} strokeLinejoin={layer6StatesCurrent.strokeLinejoin} style={{ stroke: layer6StatesCurrent.trim?.stroke, strokeWidth: layer6StatesCurrent.strokeWidth, strokeDasharray: layer6StatesCurrent.trim?.dasharray, strokeDashoffset: layer6StatesCurrent.trim?.dashoffset, visibility: layer6StatesCurrent.trim?.visibility, transition: trimCssTransition("svg-mx939ijv-2-svg-6") }} />
              </svg>
            </motion.div>

            {/* eye2 */}
            <motion.div
              initial={false}
              animate={{
                x: layer7StatesCurrent.x,
                y: layer7StatesCurrent.y,
                rotate: layer7StatesCurrent.rotate,
                scale: layer7StatesCurrent.scale,
                opacity: layer7StatesCurrent.opacity,
                width: layer7StatesCurrent.width,
                height: layer7StatesCurrent.height,
                marginLeft: layer7StatesCurrent.marginLeft,
                marginTop: layer7StatesCurrent.marginTop,
              }}
              transformTemplate={formatTransform}
              transition={layerMotion("svg-mx939ijv-2-svg-7", true)}
              style={{ position: 'absolute', left: '50%', top: '50%' }}
            >
              <svg viewBox={layer7StatesCurrent.viewBox} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}>
                <motion.path
                  d={layer7StatesCurrent.d}
                  initial={false}
                  animate={{ d: layer7StatesCurrent.d, fill: layer7StatesCurrent.fill, stroke: layer7StatesCurrent.stroke, strokeWidth: layer7StatesCurrent.strokeWidth }}
                  transition={layerMotion("svg-mx939ijv-2-svg-7")}
                  fillRule={"nonzero"}
                  strokeLinecap={layer7StatesCurrent.strokeLinecap}
                  strokeLinejoin={layer7StatesCurrent.strokeLinejoin}
                />
                <path d={"M 0 -17.92395 L 0 17.92395"} className="shape-trim-stroke" pathLength={1} fill="none" strokeLinecap={layer7StatesCurrent.strokeLinecap} strokeLinejoin={layer7StatesCurrent.strokeLinejoin} style={{ stroke: layer7StatesCurrent.trim?.stroke, strokeWidth: layer7StatesCurrent.strokeWidth, strokeDasharray: layer7StatesCurrent.trim?.dasharray, strokeDashoffset: layer7StatesCurrent.trim?.dashoffset, visibility: layer7StatesCurrent.trim?.visibility, transition: trimCssTransition("svg-mx939ijv-2-svg-7") }} />
              </svg>
            </motion.div>
          </motion.div>
        </motion.div>
    </motion.span>
  );

  const buttonStyle: cssProperties = {
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    width: 201,
    maxWidth: '100%',
    height: 192,
    border: 0,
    padding: 0,
    background: 'transparent',
    cursor: 'pointer',
    touchAction: 'none',
  };

  return (
    <button
      id={instanceId}
      type="button"
      className={className}
      aria-pressed={isSelected}
      aria-label={"CAC Logo Animation 1"}
      onPointerEnter={(e: reactPointerEvent<HTMLButtonElement>) => {
        if (hasOverride) return;
        if (pendingTimerRef.current !== null && pendingMetaRef.current?.trigger === 'mouse-leave') { clearPending(); return; }
        if (e.pointerType !== 'touch') { const r = rulesFor('while-hovering')[0]; if (r) { fireInteraction(r, currentState, 'while-hovering'); return; } }
        const enter = rulesFor('mouse-enter')[0]; if (enter) fireInteraction(enter, currentState);
      }}
      onPointerLeave={() => {
        if (hasOverride) return;
        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-hovering') { clearPending(); return; }
        const leave = rulesFor('mouse-leave')[0]; if (leave) { fireInteraction(leave, currentState); return; }
        if (tempRef.current?.trigger === 'while-hovering') revertTemp('while-hovering');
      }}
      onFocus={() => {
        if (hasOverride || pointerPressedRef.current) return;
        if (pendingTimerRef.current !== null && pendingMetaRef.current?.trigger === 'mouse-leave') { clearPending(); return; }
        const r = rulesFor('while-hovering')[0]; if (r) fireInteraction(r, currentState, 'while-hovering');
      }}
      onBlur={() => {
        if (hasOverride) return;
        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-hovering') { clearPending(); return; }
        if (tempRef.current?.trigger === 'while-hovering') {
          const leave = rulesFor('mouse-leave')[0];
          if (leave) { fireInteraction(leave, currentState); return; }
          revertTemp('while-hovering');
        }
      }}
      onPointerDown={(e: reactPointerEvent<HTMLButtonElement>) => {
        if (hasOverride) return;
        pointerPressedRef.current = true;
        dragStartRef.current = { x: e.clientX, y: e.clientY, fired: false };
        if (pendingTimerRef.current !== null && pendingMetaRef.current?.trigger === 'mouse-up') { clearPending(); return; }
        const p = rulesFor('while-pressing')[0]; if (p) { fireInteraction(p, currentState, 'while-pressing'); return; }
        const d = rulesFor('mouse-down')[0]; if (d) fireInteraction(d, currentState);
      }}
      onPointerMove={(e: reactPointerEvent<HTMLButtonElement>) => {
        if (hasOverride || !dragStartRef.current || dragStartRef.current.fired) return;
        const d = rulesFor('on-drag')[0];
        if (d && matchDrag(e.clientX - dragStartRef.current.x, e.clientY - dragStartRef.current.y, d.dragAxis)) {
          dragStartRef.current.fired = true; suppressClickRef.current = true; fireInteraction(d, currentState);
        }
      }}
      onPointerUp={() => {
        window.setTimeout(() => { pointerPressedRef.current = false; }, 0);
        if (hasOverride) return;
        dragStartRef.current = null;
        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-pressing') { clearPending(); return; }
        const u = rulesFor('mouse-up')[0]; if (u) { fireInteraction(u, currentState); return; }
        if (tempRef.current?.trigger === 'while-pressing') revertTemp('while-pressing');
      }}
      onPointerCancel={() => {
        pointerPressedRef.current = false; dragStartRef.current = null;
        if (hasOverride) return;
        if (pendingTimerRef.current !== null && pendingMetaRef.current?.kind === 'enter' && pendingMetaRef.current.tempTrigger === 'while-pressing') { clearPending(); return; }
        const u = rulesFor('mouse-up')[0]; if (u) { fireInteraction(u, currentState); return; }
        if (tempRef.current?.trigger === 'while-pressing') revertTemp('while-pressing');
      }}
      onClick={() => {
        if (hasOverride) return;
        if (suppressClickRef.current) { suppressClickRef.current = false; return; }
        const c = rulesFor('on-click')[0]; if (c) fireInteraction(c, currentState);
      }}
      style={buttonStyle}
    >
      {isSmart ? (
        coreScene
      ) : (
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={`${activeState}-${txState.key}`}
            initial={enterFrom}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={exitTo}
            transition={tx}
            style={{ position: 'relative', width: 0, height: 0, display: 'grid', placeItems: 'center' }}
          >
            {coreScene}
          </motion.span>
        </AnimatePresence>
      )}
    </button>
  );
}

export default CACLogoAnimation1;
