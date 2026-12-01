import {
  getBaseState,
  type BezierTuple,
  type ComponentState,
  type EasingPreset,
  type InteractionAction,
  type InteractionTrigger,
  type SpringConfig,
  type StateInteraction,
  type TransitionAnimation,
  type TransitionConfig,
  type TransitionDirection,
} from './types';

export const BEZIER_PRESETS: Record<
  Exclude<EasingPreset, 'gentle' | 'quick' | 'bouncy' | 'slow' | 'custom-spring'>,
  BezierTuple
> = {
  linear: [0, 0, 1, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-and-out': [0.42, 0, 0.58, 1],
  'ease-in-back': [0.6, -0.28, 0.735, 0.045],
  'ease-out-back': [0.175, 0.885, 0.32, 1.275],
  'ease-in-and-out-back': [0.68, -0.55, 0.265, 1.55],
  'custom-bezier': [0, 0, 0.58, 1],
};

export const SPRING_PRESETS: Record<
  Extract<EasingPreset, 'gentle' | 'quick' | 'bouncy' | 'slow' | 'custom-spring'>,
  SpringConfig
> = {
  gentle: { stiffness: 100, damping: 15, mass: 1 },
  quick: { stiffness: 300, damping: 20, mass: 1 },
  bouncy: { stiffness: 600, damping: 15, mass: 1 },
  slow: { stiffness: 80, damping: 20, mass: 1 },
  'custom-spring': { stiffness: 100, damping: 15, mass: 1 },
};

export const TRIGGER_OPTIONS: Array<{ value: InteractionTrigger; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'on-click', label: 'On click' },
  { value: 'on-drag', label: 'On drag' },
  { value: 'while-hovering', label: 'While hovering' },
  { value: 'while-pressing', label: 'While pressing' },
  { value: 'key-gamepad', label: 'Key / Gamepad' },
  { value: 'mouse-enter', label: 'Mouse enter' },
  { value: 'mouse-leave', label: 'Mouse leave' },
  { value: 'mouse-down', label: 'Mouse down' },
  { value: 'mouse-up', label: 'Mouse up' },
  { value: 'after-delay', label: 'After delay' },
];

export const ACTION_OPTIONS: Array<{ value: InteractionAction; label: string }> = [
  { value: 'change-to', label: 'Change to' },
  { value: 'back', label: 'Back' },
  { value: 'play-pause', label: 'Play / Pause animation' },
  { value: 'open-link', label: 'Open link' },
  { value: 'none', label: 'None' },
];

export const ANIMATION_OPTIONS: Array<{ value: TransitionAnimation; label: string }> = [
  { value: 'instant', label: 'Instant' },
  { value: 'dissolve', label: 'Dissolve' },
  { value: 'smart-animate', label: 'Smart animate' },
  { value: 'move-in', label: 'Move in' },
  { value: 'move-out', label: 'Move out' },
  { value: 'push', label: 'Push' },
  { value: 'slide-in', label: 'Slide in' },
  { value: 'slide-out', label: 'Slide out' },
];

export const BEZIER_EASING_OPTIONS: Array<{ value: EasingPreset; label: string }> = [
  { value: 'linear', label: 'Linear' },
  { value: 'ease-in', label: 'Ease in' },
  { value: 'ease-out', label: 'Ease out' },
  { value: 'ease-in-and-out', label: 'Ease in and out' },
  { value: 'ease-in-back', label: 'Ease in back' },
  { value: 'ease-out-back', label: 'Ease out back' },
  { value: 'ease-in-and-out-back', label: 'Ease in and out back' },
  { value: 'custom-bezier', label: 'Custom bezier' },
];

export const SPRING_EASING_OPTIONS: Array<{ value: EasingPreset; label: string }> = [
  { value: 'gentle', label: 'Gentle' },
  { value: 'quick', label: 'Quick' },
  { value: 'bouncy', label: 'Bouncy' },
  { value: 'slow', label: 'Slow' },
  { value: 'custom-spring', label: 'Custom spring' },
];

export const DIRECTION_OPTIONS: Array<{ value: TransitionDirection; label: string }> = [
  { value: 'left', label: 'From left' },
  { value: 'right', label: 'From right' },
  { value: 'top', label: 'From top' },
  { value: 'bottom', label: 'From bottom' },
];

export function isDirectionalAnimation(animation: TransitionAnimation): boolean {
  return (
    animation === 'move-in' ||
    animation === 'move-out' ||
    animation === 'push' ||
    animation === 'slide-in' ||
    animation === 'slide-out'
  );
}

export function isSpringEasing(easing: EasingPreset): boolean {
  return (
    easing === 'gentle' ||
    easing === 'quick' ||
    easing === 'bouncy' ||
    easing === 'slow' ||
    easing === 'custom-spring'
  );
}

export function resolveBezierTuple(transition: TransitionConfig): BezierTuple {
  if (transition.easing === 'custom-bezier' && transition.bezier) {
    return transition.bezier;
  }
  if (!isSpringEasing(transition.easing)) {
    return BEZIER_PRESETS[transition.easing as keyof typeof BEZIER_PRESETS] ?? [0, 0, 0.58, 1];
  }
  return [0.22, 1, 0.36, 1];
}

export function resolveSpringConfig(transition: TransitionConfig): SpringConfig {
  const fallback =
    isSpringEasing(transition.easing)
      ? SPRING_PRESETS[transition.easing as keyof typeof SPRING_PRESETS]
      : SPRING_PRESETS.gentle;
  const raw = transition.easing === 'custom-spring' && transition.spring ? transition.spring : transition.spring ?? fallback;
  return {
    stiffness: Math.max(1, raw.stiffness),
    damping: Math.max(0.1, raw.damping),
    mass: Math.max(0.1, raw.mass),
  };
}

/**
 * Evaluates normalized spring response x(t) starting at 0 -> target 1 for 0 velocity.
 */
export function evaluateSpringAt(spring: SpringConfig, timeSec: number): number {
  const { stiffness, damping, mass } = spring;
  const w0 = Math.sqrt(stiffness / Math.max(0.05, mass));
  const zeta = damping / (2 * Math.sqrt(stiffness * Math.max(0.05, mass)));
  if (timeSec <= 0) return 0;

  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const envelope = Math.exp(-zeta * w0 * timeSec);
    return 1 - envelope * (Math.cos(wd * timeSec) + ((zeta * w0) / wd) * Math.sin(wd * timeSec));
  }
  if (Math.abs(zeta - 1) < 1e-4) {
    return 1 - Math.exp(-w0 * timeSec) * (1 + w0 * timeSec);
  }
  const sq = Math.sqrt(zeta * zeta - 1);
  const r1 = -w0 * (zeta - sq);
  const r2 = -w0 * (zeta + sq);
  return 1 + (r2 * Math.exp(r1 * timeSec) - r1 * Math.exp(r2 * timeSec)) / (r1 - r2);
}

/**
 * Estimates settled spring duration in milliseconds to 0.002 precision.
 */
export function estimateSpringDurationMs(spring: SpringConfig): number {
  const maxSec = 4;
  const step = 0.01;
  let lastMoving = 0.25;
  for (let t = 0.05; t <= maxSec; t += step) {
    const val = evaluateSpringAt(spring, t);
    const vel = Math.abs(evaluateSpringAt(spring, t + 0.005) - val) / 0.005;
    if (Math.abs(1 - val) > 0.004 || vel > 0.02) {
      lastMoving = t;
    }
  }
  return Math.min(4000, Math.max(160, Math.round((lastMoving + 0.05) * 1000)));
}

/**
 * Samples cubic-bezier(x1, y1, x2, y2) into [x, y] pairs for SVG plotting.
 */
export function sampleCubicBezier(bezier: BezierTuple, steps = 40): Array<{ x: number; y: number }> {
  const [x1, y1, x2, y2] = bezier;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = 3 * inv * inv * t * x1 + 3 * inv * t * t * x2 + t * t * t;
    const y = 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t;
    points.push({ x, y });
  }
  return points;
}

export function createDefaultTransition(overrides: Partial<TransitionConfig> = {}): TransitionConfig {
  return {
    animation: 'smart-animate',
    direction: 'right',
    easing: 'quick',
    bezier: [0, 0, 0.58, 1],
    spring: { ...SPRING_PRESETS.quick },
    durationMs: 300,
    delayMs: 0,
    ...overrides,
  };
}

export function transitionToCssTiming(transition: TransitionConfig): {
  durationMs: number;
  timingFunction: string;
} {
  if (transition.animation === 'instant') {
    return { durationMs: 0, timingFunction: 'linear' };
  }
  if (isSpringEasing(transition.easing)) {
    const spring = resolveSpringConfig(transition);
    const dur = Math.max(120, transition.durationMs || estimateSpringDurationMs(spring));
    // CSS linear() sampling preserves overshoot curves cleanly in CSS-only export mode.
    const samples = 24;
    const totalSec = dur / 1000;
    const points: string[] = [];
    for (let i = 0; i <= samples; i++) {
      points.push(evaluateSpringAt(spring, (i / samples) * totalSec).toFixed(4));
    }
    return {
      durationMs: dur,
      timingFunction: `linear(${points.join(', ')})`,
    };
  }
  const [x1, y1, x2, y2] = resolveBezierTuple(transition);
  return {
    durationMs: Math.max(0, transition.durationMs),
    timingFunction: `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`,
  };
}

function clampDelayMs(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : fallback;
}

export function resolveInteractionDelayMs(
  rule: Pick<StateInteraction, 'trigger' | 'delayMs' | 'transition'>,
): number {
  if (rule.trigger === 'after-delay') {
    return clampDelayMs(rule.delayMs, 800);
  }
  return clampDelayMs(rule.transition?.delayMs, 0);
}

export function resolveStateInteractions(state: ComponentState, states: ComponentState[]): StateInteraction[] {
  if (state.interactions !== undefined) return state.interactions;
  // Backwards-compatible defaults if an older snapshot lacks explicit interaction metadata.
  const base = getBaseState(states);
  const hover = states.find(s => s.name.trim().toLowerCase() === 'hover');
  const selected = states.find(s => s.name.trim().toLowerCase() === 'selected');
  const inferred: StateInteraction[] = [];
  if (state.id === base.id) {
    if (hover) {
      inferred.push({
        id: `${state.id}-auto-hover`,
        trigger: 'while-hovering',
        action: 'change-to',
        destinationStateId: hover.id,
        transition: createDefaultTransition({ easing: 'quick' }),
      });
    }
    if (selected) {
      inferred.push({
        id: `${state.id}-auto-click`,
        trigger: 'on-click',
        action: 'change-to',
        destinationStateId: selected.id,
        transition: createDefaultTransition({ easing: 'quick' }),
      });
    }
  } else if (hover && state.id === hover.id && selected) {
    inferred.push({
      id: `${state.id}-auto-click`,
      trigger: 'on-click',
      action: 'change-to',
      destinationStateId: selected.id,
      transition: createDefaultTransition({ easing: 'quick' }),
    });
  } else if (selected && state.id === selected.id) {
    inferred.push({
      id: `${state.id}-auto-click`,
      trigger: 'on-click',
      action: 'change-to',
      destinationStateId: base.id,
      transition: createDefaultTransition({ easing: 'quick' }),
    });
  }
  return inferred;
}

/**
 * Losslessly migrates deprecated state-level `entryDelayMs` / `exitDelayMs` onto per-interaction
 * delays (`transition.delayMs`, or `interaction.delayMs` for `after-delay`) and strips legacy keys.
 */
export function migrateLegacyStateDelays(rawStates: ComponentState[]): ComponentState[] {
  const legacyTiming = new Map<string, { entry: number; exit: number }>();
  let hasAnyLegacyDelay = false;

  for (const st of rawStates) {
    const entry = clampDelayMs(st.entryDelayMs, 0);
    const exit = clampDelayMs(st.exitDelayMs, 0);
    if (entry > 0 || exit > 0) hasAnyLegacyDelay = true;
    legacyTiming.set(st.id, { entry, exit });
  }

  const baseInteractionsByState = new Map<string, StateInteraction[]>();
  const extraReverseRulesByState = new Map<string, StateInteraction[]>();

  for (const st of rawStates) {
    const sourceList =
      st.interactions === undefined
        ? resolveStateInteractions(st, rawStates)
        : Array.isArray(st.interactions)
          ? st.interactions
          : [];
    baseInteractionsByState.set(st.id, sourceList);
  }

  for (const st of rawStates) {
    const srcLegacy = legacyTiming.get(st.id) ?? { entry: 0, exit: 0 };
    const sourceRules = baseInteractionsByState.get(st.id) ?? [];

    const migratedRules = sourceRules.map(rule => {
      const normalizedTransition = createDefaultTransition({
        ...rule.transition,
        delayMs: clampDelayMs(rule.transition?.delayMs, 0),
      });

      if (!hasAnyLegacyDelay) {
        return rule.trigger === 'after-delay'
          ? {
              ...rule,
              delayMs: clampDelayMs(rule.delayMs, 800),
              transition: { ...normalizedTransition, delayMs: 0 },
            }
          : { ...rule, transition: normalizedTransition };
      }

      const destLegacy = rule.destinationStateId ? legacyTiming.get(rule.destinationStateId) : undefined;
      const destEntry = destLegacy?.entry ?? 0;
      const destExit = destLegacy?.exit ?? 0;

      if (rule.trigger === 'after-delay') {
        const extraFromTransition = clampDelayMs(rule.transition?.delayMs, 0);
        const stateWait =
          rule.action === 'change-to'
            ? srcLegacy.exit + destEntry
            : rule.action === 'back'
              ? srcLegacy.exit
              : 0;
        return {
          ...rule,
          delayMs: clampDelayMs(rule.delayMs, 800) + stateWait + extraFromTransition,
          transition: { ...normalizedTransition, delayMs: 0 },
        };
      }

      if (rule.action === 'change-to' && rule.destinationStateId) {
        const isTemp = rule.trigger === 'while-hovering' || rule.trigger === 'while-pressing';
        const forwardAdd = isTemp ? destEntry : srcLegacy.exit + destEntry;

        if (isTemp) {
          const reverseDelay = destExit + srcLegacy.entry;
          if (reverseDelay > 0) {
            const reverseTrigger: InteractionTrigger =
              rule.trigger === 'while-hovering' ? 'mouse-leave' : 'mouse-up';
            const destExisting = baseInteractionsByState.get(rule.destinationStateId) ?? [];
            const extraExisting = extraReverseRulesByState.get(rule.destinationStateId) ?? [];
            const alreadyHasReverse = [...destExisting, ...extraExisting].some(
              r => r.trigger === reverseTrigger && r.action !== 'none',
            );
            if (!alreadyHasReverse) {
              extraExisting.push({
                id: `${rule.id}-mig-${reverseTrigger}`,
                trigger: reverseTrigger,
                action: 'change-to',
                destinationStateId: st.id,
                transition: { ...normalizedTransition, delayMs: reverseDelay },
              });
              extraReverseRulesByState.set(rule.destinationStateId, extraExisting);
            }
          }
        }

        return {
          ...rule,
          transition: {
            ...normalizedTransition,
            delayMs: clampDelayMs(normalizedTransition.delayMs, 0) + forwardAdd,
          },
        };
      }

      if (rule.action === 'back') {
        return {
          ...rule,
          transition: {
            ...normalizedTransition,
            delayMs: clampDelayMs(normalizedTransition.delayMs, 0) + srcLegacy.exit,
          },
        };
      }

      return { ...rule, transition: normalizedTransition };
    });

    baseInteractionsByState.set(st.id, migratedRules);
  }

  return rawStates.map(st => {
    const { entryDelayMs: _entry, exitDelayMs: _exit, ...rest } = st;
    const baseRules = baseInteractionsByState.get(st.id) ?? [];
    const extraRules = extraReverseRulesByState.get(st.id) ?? [];
    return {
      ...rest,
      interactions: [...baseRules, ...extraRules],
    };
  });
}

export function transitionSummary(interaction: StateInteraction, states: ComponentState[]): string {
  const triggerLabel =
    TRIGGER_OPTIONS.find(t => t.value === interaction.trigger)?.label ?? interaction.trigger;
  const delayMs = resolveInteractionDelayMs(interaction);
  const delaySuffix =
    interaction.trigger !== 'after-delay' && delayMs > 0 ? ` · ${delayMs}ms` : '';
  if (interaction.action === 'change-to') {
    const target = states.find(s => s.id === interaction.destinationStateId)?.name ?? 'State';
    return `${triggerLabel} → ${target}${delaySuffix}`;
  }
  if (interaction.action === 'back') return `${triggerLabel} → Back${delaySuffix}`;
  if (interaction.action === 'play-pause') return `${triggerLabel} → Play/Pause`;
  if (interaction.action === 'open-link') return `${triggerLabel} → Link`;
  return triggerLabel;
}
