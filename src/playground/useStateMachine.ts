import { useCallback, useEffect, useRef, useState } from 'react';
import { createDefaultTransition, resolveStateInteractions } from './motionMath';
import {
  getBaseState,
  type ComponentState,
  type DragAxis,
  type InteractionTrigger,
  type StateInteraction,
  type TransitionConfig,
} from './types';

export { resolveStateInteractions };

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

export function useStateInteractionMachine(
  states: ComponentState[],
  options: {
    enabled: boolean;
    startingVariantId?: string;
    controlledSelected?: boolean;
    onSelectedChange?: (selected: boolean) => void;
    stateOverride?: string;
    onPlayStateChange?: (paused: boolean) => void;
  },
) {
  const base = states.find(s => s.id === options.startingVariantId) ?? getBaseState(states);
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
  const pendingTimerRef = useRef<number | null>(null);
  const pendingMetaRef = useRef<{
    kind: 'enter' | 'revert' | 'transition';
    trigger?: InteractionTrigger;
    tempTrigger?: 'while-hovering' | 'while-pressing';
    revertKind?: 'while-hovering' | 'while-pressing';
  } | null>(null);
  const afterDelayTimerRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; fired: boolean } | null>(null);
  const suppressNextClickRef = useRef(false);
  const pointerPressedRef = useRef(false);
  const transitionSeqRef = useRef(1);

  const clearPendingTimer = useCallback(() => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    pendingMetaRef.current = null;
  }, []);

  const clearTimers = useCallback(() => {
    clearPendingTimer();
    if (afterDelayTimerRef.current !== null) {
      window.clearTimeout(afterDelayTimerRef.current);
      afterDelayTimerRef.current = null;
    }
  }, [clearPendingTimer]);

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
        delayMs: 0,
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
      clearPendingTimer();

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

      const waitMs =
        rule.trigger === 'after-delay' ? 0 : Math.max(0, rule.transition?.delayMs ?? 0);
      if (waitMs > 0) {
        pendingMetaRef.current = {
          kind: opts.tempTrigger ? 'enter' : 'transition',
          trigger: rule.trigger,
          tempTrigger: opts.tempTrigger,
        };
        pendingTimerRef.current = window.setTimeout(() => {
          pendingTimerRef.current = null;
          pendingMetaRef.current = null;
          execute();
        }, waitMs);
      } else {
        execute();
      }
    },
    [clearPendingTimer, commitStateChange, options],
  );

  const scheduleTempRevert = useCallback(
    (kind: 'while-hovering' | 'while-pressing') => {
      const temp = tempOriginRef.current;
      if (!temp || temp.trigger !== kind) return;
      if (resolvedState.id !== temp.targetStateId) {
        tempOriginRef.current = null;
        return;
      }
      clearPendingTimer();
      if (tempOriginRef.current?.targetStateId === resolvedState.id) {
        commitStateChange(temp.returnStateId, temp.rule.transition, resolvedState, { isRevert: true });
      }
    },
    [resolvedState, clearPendingTimer, commitStateChange],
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
    const waitMs = Math.max(0, delayRule.delayMs ?? 800);
    afterDelayTimerRef.current = window.setTimeout(() => {
      afterDelayTimerRef.current = null;
      runInteraction(
        { ...delayRule, transition: { ...delayRule.transition, delayMs: 0 } },
        resolvedState,
      );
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
      if (
        pendingTimerRef.current !== null &&
        (pendingMetaRef.current?.revertKind === 'while-hovering' ||
          pendingMetaRef.current?.trigger === 'mouse-leave')
      ) {
        clearPendingTimer();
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
      if (
        pendingTimerRef.current !== null &&
        pendingMetaRef.current?.kind === 'enter' &&
        pendingMetaRef.current.tempTrigger === 'while-hovering'
      ) {
        clearPendingTimer();
        return;
      }
      const leaveRule = findMatching('mouse-leave')[0];
      if (leaveRule) {
        runInteraction(leaveRule, resolvedState);
        return;
      }
      if (tempOriginRef.current?.trigger === 'while-hovering') {
        scheduleTempRevert('while-hovering');
      }
    },
    onFocus: () => {
      if (!options.enabled || overrideState || pointerPressedRef.current) return;
      if (
        pendingTimerRef.current !== null &&
        (pendingMetaRef.current?.revertKind === 'while-hovering' ||
          pendingMetaRef.current?.trigger === 'mouse-leave')
      ) {
        clearPendingTimer();
        return;
      }
      const hoverRule = findMatching('while-hovering')[0];
      if (hoverRule) runInteraction(hoverRule, resolvedState, { tempTrigger: 'while-hovering' });
    },
    onBlur: () => {
      if (!options.enabled || overrideState) return;
      if (
        pendingTimerRef.current !== null &&
        pendingMetaRef.current?.kind === 'enter' &&
        pendingMetaRef.current.tempTrigger === 'while-hovering'
      ) {
        clearPendingTimer();
        return;
      }
      if (tempOriginRef.current?.trigger === 'while-hovering') {
        const leaveRule = findMatching('mouse-leave')[0];
        if (leaveRule) {
          runInteraction(leaveRule, resolvedState);
          return;
        }
        scheduleTempRevert('while-hovering');
      }
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (!options.enabled || overrideState) return;
      pointerPressedRef.current = true;
      dragStartRef.current = { x: e.clientX, y: e.clientY, fired: false };
      if (
        pendingTimerRef.current !== null &&
        (pendingMetaRef.current?.revertKind === 'while-pressing' ||
          pendingMetaRef.current?.trigger === 'mouse-up')
      ) {
        clearPendingTimer();
        return;
      }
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
      if (
        pendingTimerRef.current !== null &&
        pendingMetaRef.current?.kind === 'enter' &&
        pendingMetaRef.current.tempTrigger === 'while-pressing'
      ) {
        clearPendingTimer();
        return;
      }
      const upRule = findMatching('mouse-up')[0];
      if (upRule) {
        runInteraction(upRule, resolvedState);
        return;
      }
      if (tempOriginRef.current?.trigger === 'while-pressing') {
        scheduleTempRevert('while-pressing');
      }
    },
    onPointerCancel: () => {
      pointerPressedRef.current = false;
      dragStartRef.current = null;
      if (
        pendingTimerRef.current !== null &&
        pendingMetaRef.current?.kind === 'enter' &&
        pendingMetaRef.current.tempTrigger === 'while-pressing'
      ) {
        clearPendingTimer();
        return;
      }
      const upRule = findMatching('mouse-up')[0];
      if (upRule) {
        runInteraction(upRule, resolvedState);
        return;
      }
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
