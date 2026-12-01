import { useCallback, useEffect, useRef, useState } from 'react';
import { createDefaultTransition } from './motionMath';
import {
  getBaseState,
  type ComponentState,
  type DragAxis,
  type InteractionTrigger,
  type StateInteraction,
  type TransitionConfig,
} from './types';

export type ActiveTransition = {
  config: TransitionConfig;
  delayMs: number;
  directionSign: 1 | -1;
  previousStateId: string;
  key: number;
};

function normalizeKeyLabel(key: string): string {
  if (key === ' ') return 'Space';
  return key.length === 1 ? key.toLowerCase() : key;
}

function dragMatchesAxis(dx: number, dy: number, axis: DragAxis = 'any'): boolean {
  const threshold = 16;
  if (axis === 'horizontal') return Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy) * 0.7;
  if (axis === 'vertical') return Math.abs(dy) >= threshold && Math.abs(dy) >= Math.abs(dx) * 0.7;
  return Math.hypot(dx, dy) >= threshold;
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

export function useStateInteractionMachine(
  states: ComponentState[],
  options: {
    enabled: boolean;
    controlledSelected?: boolean;
    onSelectedChange?: (selected: boolean) => void;
    stateOverride?: string;
    onPlayStateChange?: (paused: boolean) => void;
  },
) {
  const base = getBaseState(states);
  const selectedState = states.find(s => s.name.trim().toLowerCase() === 'selected');

  const [activeStateId, setActiveStateId] = useState<string>(base.id);
  const [paused, setPaused] = useState(false);
  const [activeTransition, setActiveTransition] = useState<ActiveTransition>(() => ({
    config: createDefaultTransition({ easing: 'quick' }),
    delayMs: 0,
    directionSign: 1,
    previousStateId: base.id,
    key: 0,
  }));

  const historyRef = useRef<string[]>([]);
  const tempOriginRef = useRef<{
    trigger: 'while-hovering' | 'while-pressing';
    targetStateId: string;
    returnStateId: string;
    rule: StateInteraction;
  } | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const afterDelayTimerRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; fired: boolean } | null>(null);
  const suppressNextClickRef = useRef(false);
  const pointerPressedRef = useRef(false);
  const transitionSeqRef = useRef(1);

  const clearTimers = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (afterDelayTimerRef.current !== null) {
      window.clearTimeout(afterDelayTimerRef.current);
      afterDelayTimerRef.current = null;
    }
  }, []);

  // Keep activeStateId valid if states list changes or preview toggles off.
  useEffect(() => {
    if (!options.enabled) {
      clearTimers();
      historyRef.current = [];
      tempOriginRef.current = null;
      setPaused(false);
      setActiveStateId(base.id);
      return;
    }
    if (!states.some(s => s.id === activeStateId)) {
      setActiveStateId(base.id);
    }
  }, [options.enabled, states, activeStateId, base.id, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  // Controlled/override resolution cleanly layered on top of runtime state.
  const overrideState = options.stateOverride
    ? states.find(s => s.name === options.stateOverride || s.id === options.stateOverride)
    : undefined;
  const resolvedStateId = overrideState
    ? overrideState.id
    : options.controlledSelected !== undefined && selectedState
      ? options.controlledSelected
        ? selectedState.id
        : activeStateId === selectedState.id
          ? base.id
          : activeStateId
      : activeStateId;

  const resolvedState = states.find(s => s.id === resolvedStateId) ?? base;
  const resolvedStateIndex = Math.max(0, states.findIndex(s => s.id === resolvedState.id));
  const isSelected = selectedState ? resolvedState.id === selectedState.id : false;

  const commitStateChange = useCallback(
    (
      nextStateId: string,
      transition: TransitionConfig,
      fromState: ComponentState,
      opts: { isRevert?: boolean; tempTrigger?: 'while-hovering' | 'while-pressing'; rule?: StateInteraction } = {},
    ) => {
      const target = states.find(s => s.id === nextStateId);
      if (!target || target.id === fromState.id) return;

      if (opts.tempTrigger && opts.rule) {
        tempOriginRef.current = {
          trigger: opts.tempTrigger,
          targetStateId: target.id,
          returnStateId: fromState.id,
          rule: opts.rule,
        };
      } else {
        tempOriginRef.current = null;
        if (!opts.isRevert) {
          historyRef.current = [...historyRef.current.slice(-19), fromState.id];
        }
      }

      if (selectedState && target.id !== fromState.id) {
        if (target.id === selectedState.id) options.onSelectedChange?.(true);
        else if (fromState.id === selectedState.id) options.onSelectedChange?.(false);
      }

      transitionSeqRef.current += 1;
      setActiveTransition({
        config: transition,
        delayMs: Math.max(0, target.entryDelayMs ?? 0),
        directionSign: opts.isRevert ? -1 : 1,
        previousStateId: fromState.id,
        key: transitionSeqRef.current,
      });
      setActiveStateId(target.id);
    },
    [states, selectedState, options],
  );

  const runInteraction = useCallback(
    (rule: StateInteraction, fromState: ComponentState, opts: { tempTrigger?: 'while-hovering' | 'while-pressing' } = {}) => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }

      const exitDelay = Math.max(0, fromState.exitDelayMs ?? 0);
      const execute = () => {
        if (rule.action === 'none') return;
        if (rule.action === 'play-pause') {
          setPaused(prev => {
            const next = !prev;
            options.onPlayStateChange?.(next);
            return next;
          });
          return;
        }
        if (rule.action === 'open-link') {
          const href = rule.url?.trim();
          if (href && /^https?:\/\//i.test(href)) {
            window.open(href, '_blank', 'noopener,noreferrer');
          }
          return;
        }
        if (rule.action === 'back') {
          const prevId = historyRef.current.pop();
          if (prevId) {
            commitStateChange(prevId, rule.transition, fromState, { isRevert: true });
          }
          return;
        }
        if (rule.action === 'change-to' && rule.destinationStateId) {
          commitStateChange(rule.destinationStateId, rule.transition, fromState, {
            tempTrigger: opts.tempTrigger,
            rule,
          });
        }
      };

      if (exitDelay > 0 && !opts.tempTrigger) {
        exitTimerRef.current = window.setTimeout(() => {
          exitTimerRef.current = null;
          execute();
        }, exitDelay);
      } else {
        execute();
      }
    },
    [commitStateChange, options],
  );

  const scheduleTempRevert = useCallback(
    (kind: 'while-hovering' | 'while-pressing') => {
      const temp = tempOriginRef.current;
      if (!temp || temp.trigger !== kind) return;
      if (resolvedState.id !== temp.targetStateId) {
        tempOriginRef.current = null;
        return;
      }
      const exitDelay = Math.max(0, resolvedState.exitDelayMs ?? 0);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      const doRevert = () => {
        exitTimerRef.current = null;
        if (tempOriginRef.current?.targetStateId === resolvedState.id) {
          commitStateChange(temp.returnStateId, temp.rule.transition, resolvedState, { isRevert: true });
        }
      };
      if (exitDelay > 0) {
        exitTimerRef.current = window.setTimeout(doRevert, exitDelay);
      } else {
        doRevert();
      }
    },
    [resolvedState, commitStateChange],
  );

  const findMatching = useCallback(
    (trigger: InteractionTrigger) =>
      resolveStateInteractions(resolvedState, states).filter(i => i.trigger === trigger && i.action !== 'none'),
    [resolvedState, states],
  );

  // After-delay trigger for the active state.
  useEffect(() => {
    if (!options.enabled || paused || overrideState) return;
    const delayRule = findMatching('after-delay')[0];
    if (!delayRule) return;
    const waitMs = Math.max(0, (delayRule.delayMs ?? 800) + (resolvedState.exitDelayMs ?? 0));
    afterDelayTimerRef.current = window.setTimeout(() => {
      afterDelayTimerRef.current = null;
      runInteraction({ ...delayRule }, { ...resolvedState, exitDelayMs: 0 });
    }, waitMs);
    return () => {
      if (afterDelayTimerRef.current !== null) {
        window.clearTimeout(afterDelayTimerRef.current);
        afterDelayTimerRef.current = null;
      }
    };
  }, [options.enabled, paused, overrideState, resolvedState, findMatching, runInteraction]);

  // Keyboard & Gamepad listeners for Key/Gamepad triggers.
  const keyGamepadRules = options.enabled && !overrideState ? findMatching('key-gamepad') : [];
  const hasKeyOrGamepad = keyGamepadRules.length > 0;

  useEffect(() => {
    if (!hasKeyOrGamepad) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') return;
      const pressedKey = normalizeKeyLabel(e.key);
      const match = keyGamepadRules.find(r => r.key && normalizeKeyLabel(r.key) === pressedKey);
      if (match) {
        e.preventDefault();
        runInteraction(match, resolvedState);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const hasGamepadBinding = keyGamepadRules.some(r => typeof r.gamepadButton === 'number');
    let rafId = 0;
    const prevPressed = new Map<number, boolean[]>();
    const pollGamepad = () => {
      const pads = navigator.getGamepads?.() ?? [];
      for (const pad of pads) {
        if (!pad) continue;
        const last = prevPressed.get(pad.index) ?? [];
        const curr = pad.buttons.map(b => b.pressed);
        for (const rule of keyGamepadRules) {
          if (typeof rule.gamepadButton === 'number') {
            const idx = rule.gamepadButton;
            if (curr[idx] && !last[idx]) {
              runInteraction(rule, resolvedState);
            }
          }
        }
        prevPressed.set(pad.index, curr);
      }
      rafId = window.requestAnimationFrame(pollGamepad);
    };
    if (hasGamepadBinding && typeof navigator.getGamepads === 'function') {
      rafId = window.requestAnimationFrame(pollGamepad);
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [hasKeyOrGamepad, keyGamepadRules, resolvedState, runInteraction]);

  const handlers = {
    onPointerEnter: (e: React.PointerEvent) => {
      if (!options.enabled || overrideState) return;
      if (exitTimerRef.current !== null && tempOriginRef.current?.trigger === 'while-hovering') {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
        return;
      }
      if (e.pointerType !== 'touch') {
        const hoverRule = findMatching('while-hovering')[0];
        if (hoverRule) {
          runInteraction(hoverRule, resolvedState, { tempTrigger: 'while-hovering' });
          return;
        }
      }
      const enterRule = findMatching('mouse-enter')[0];
      if (enterRule) runInteraction(enterRule, resolvedState);
    },
    onPointerLeave: () => {
      if (!options.enabled || overrideState) return;
      if (tempOriginRef.current?.trigger === 'while-hovering') {
        scheduleTempRevert('while-hovering');
        return;
      }
      const leaveRule = findMatching('mouse-leave')[0];
      if (leaveRule) runInteraction(leaveRule, resolvedState);
    },
    onFocus: () => {
      if (!options.enabled || overrideState || pointerPressedRef.current) return;
      const hoverRule = findMatching('while-hovering')[0];
      if (hoverRule) runInteraction(hoverRule, resolvedState, { tempTrigger: 'while-hovering' });
    },
    onBlur: () => {
      if (!options.enabled || overrideState) return;
      if (tempOriginRef.current?.trigger === 'while-hovering') {
        scheduleTempRevert('while-hovering');
      }
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (!options.enabled || overrideState) return;
      pointerPressedRef.current = true;
      dragStartRef.current = { x: e.clientX, y: e.clientY, fired: false };
      const pressRule = findMatching('while-pressing')[0];
      if (pressRule) {
        runInteraction(pressRule, resolvedState, { tempTrigger: 'while-pressing' });
        return;
      }
      const downRule = findMatching('mouse-down')[0];
      if (downRule) runInteraction(downRule, resolvedState);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!options.enabled || overrideState || !dragStartRef.current || dragStartRef.current.fired) return;
      const dragRule = findMatching('on-drag')[0];
      if (!dragRule) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (dragMatchesAxis(dx, dy, dragRule.dragAxis)) {
        dragStartRef.current.fired = true;
        suppressNextClickRef.current = true;
        runInteraction(dragRule, resolvedState);
      }
    },
    onPointerUp: () => {
      window.setTimeout(() => {
        pointerPressedRef.current = false;
      }, 0);
      if (!options.enabled || overrideState) return;
      dragStartRef.current = null;
      if (tempOriginRef.current?.trigger === 'while-pressing') {
        scheduleTempRevert('while-pressing');
        return;
      }
      const upRule = findMatching('mouse-up')[0];
      if (upRule) runInteraction(upRule, resolvedState);
    },
    onPointerCancel: () => {
      pointerPressedRef.current = false;
      dragStartRef.current = null;
      if (tempOriginRef.current?.trigger === 'while-pressing') {
        scheduleTempRevert('while-pressing');
      }
    },
    onClick: () => {
      if (!options.enabled || overrideState) return;
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const clickRule = findMatching('on-click')[0];
      if (clickRule) runInteraction(clickRule, resolvedState);
    },
  };

  return {
    resolvedState,
    resolvedStateIndex,
    isSelected,
    paused,
    activeTransition,
    handlers,
  };
}
