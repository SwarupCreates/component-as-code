import { useEffect, useRef, useState } from 'react';
import type { StateInteraction as InteractionSpec, TransitionConfig as TransitionSpec } from './types';
type StateSpec = { id: string; name: string; interactions: InteractionSpec[] };

// BEGIN EXPORT
/*ts*/
type PlaybackOptions = {
  enabled: boolean;
  session?: unknown;
  stateOverride?: string;
  controlledSelected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  onPlayStateChange?: (paused: boolean) => void;
};
type Temporary = { rule: InteractionSpec; origin: string };
/*end*/
export function useGraphPlayback(states/*ts*/: StateSpec[]/*end*/, start/*ts*/: string/*end*/, initial/*ts*/: TransitionSpec/*end*/, options/*ts*/: PlaybackOptions/*end*/) {
  const { enabled, session, controlledSelected, stateOverride } = options;
  const [activeStateId, setActiveStateId] = useState(start);
  const [paused, setPaused] = useState(false);
  const [txState, setTxState] = useState({
    config: initial, previousStateId: start, directionSign: 1/*ts*/ as 1 | -1/*end*/, delayMs: 0, key: 0,
  });
  const selected = states.find(s => s.name.trim().toLowerCase() === 'selected');
  const override = stateOverride && states.find(s => s.id === stateOverride || s.name === stateOverride);
  const resolved = override ? override.id : selected && controlledSelected !== undefined
    ? controlledSelected ? selected.id : activeStateId === selected.id ? start : activeStateId
    : activeStateId;
  const current = states.find(s => s.id === resolved) ?? states.find(s => s.id === start) ?? states[0];
  const live = enabled && !override;
  const rules = current.interactions.filter(r => r.action !== 'none' && r.trigger !== 'none');
  const find = (trigger/*ts*/: string/*end*/) => rules.find(r => r.trigger === trigger);
  const history = useRef/*ts*/<string[]>/*end*/([]);
  const temporary = useRef/*ts*/<Temporary[]>/*end*/([]);
  const pendingTimerRef = useRef/*ts*/<number | undefined>/*end*/(undefined);
  const pending = useRef/*ts*/<string | undefined>/*end*/(undefined);
  const automatic = useRef/*ts*/<number | undefined>/*end*/(undefined);
  const chain = useRef(new Set/*ts*/<string>/*end*/());
  const pointer = useRef/*ts*/<{ id: number; x: number; y: number; dragged: boolean } | null>/*end*/(null);
  const suppressClick = useRef(false);
  const buttons = useRef(new Map/*ts*/<number, boolean[]>/*end*/());
  const host = useRef/*ts*/<HTMLElement | null>/*end*/(null);

  function cancelPending() {
    window.clearTimeout(pendingTimerRef.current);
    pendingTimerRef.current = undefined;
    pending.current = undefined;
  }

  useEffect(() => {
    setActiveStateId(start);
    setPaused(false);
    setTxState({ config: initial, previousStateId: start, directionSign: 1, delayMs: 0, key: 0 });
    return () => {
      cancelPending();
      window.clearTimeout(automatic.current);
      history.current = [];
      temporary.current = [];
      pointer.current = null;
      suppressClick.current = false;
      buttons.current.clear();
      chain.current.clear();
    };
  }, [enabled, session, start]);

  function commit(id/*ts*/: string/*end*/, rule/*ts*/: InteractionSpec/*end*/, reverse = false) {
    const target = states.find(s => s.id === id);
    if (!target || id === current.id) return;
    window.clearTimeout(automatic.current);
    if (!reverse && (rule.trigger === 'while-hovering' || rule.trigger === 'while-pressing')) {
      temporary.current = [...temporary.current.filter(t => t.rule.trigger !== rule.trigger), { origin: current.id, rule }];
    } else if (!reverse) {
      history.current = [...history.current.slice(-19), current.id];
      temporary.current = [];
    }
    if (selected && (id === selected.id || current.id === selected.id)) options.onSelectedChange?.(id === selected.id);
    setTxState(previous => ({
      config: rule.transition, previousStateId: current.id, directionSign: reverse ? -1 : 1,
      delayMs: 0, key: previous.key + 1,
    }));
    setActiveStateId(id);
  }

  function fire(rule/*ts*/: InteractionSpec/*end*/) {
    cancelPending();
    if (rule.trigger !== 'after-delay') chain.current.clear();
    function execute() {
      pending.current = undefined;
      pendingTimerRef.current = undefined;
      if (rule.action === 'change-to' && rule.destinationStateId) commit(rule.destinationStateId, rule);
      if (rule.action === 'back') {
        const previous = history.current.pop();
        if (previous) { temporary.current = []; commit(previous, rule, true); }
      }
      if (rule.action === 'play-pause') {
        setPaused(!paused);
        options.onPlayStateChange?.(!paused);
      }
      if (rule.action === 'open-link' && rule.url) {
        const url = rule.url.trim();
        if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer');
      }
    }
    const delay = rule.trigger === 'after-delay' ? 0 : rule.transition.delayMs ?? 0;
    if (delay > 0) {
      pending.current = rule.trigger;
      pendingTimerRef.current = window.setTimeout(execute, delay);
    } else execute();
  }

  const timer = find('after-delay');
  useEffect(() => {
    if (!live || paused || !timer) return;
    const delay = Math.max(0, timer.delayMs ?? 800);
    automatic.current = window.setTimeout(() => {
      if (pending.current) return;
      if (delay >= 16) chain.current.clear();
      else if (chain.current.has(current.id) || chain.current.size >= 64) {
        console.warn('Stopped immediate interaction cycle at', current.id, timer.id);
        return;
      }
      if (delay < 16) chain.current.add(current.id);
      fire(timer);
    }, delay);
    return () => window.clearTimeout(automatic.current);
  }, [live, session, start, current.id, paused, timer?.id, timer?.delayMs]);

  useEffect(() => {
    cancelPending();
    if (!live) {
      pointer.current = null;
      temporary.current = [];
      buttons.current.clear();
    }
    return cancelPending;
  }, [live, current.id]);

  function leave(kind/*ts*/: string/*end*/, explicit/*ts*/: string/*end*/) {
    if (pending.current === kind) { cancelPending(); return; }
    const reverse = find(explicit);
    if (reverse) { fire(reverse); return; }
    const last = temporary.current.at(-1);
    if (last?.rule.trigger === kind && last.rule.destinationStateId === current.id) {
      cancelPending();
      temporary.current.pop();
      commit(last.origin, last.rule, true);
    }
  }

  function enter(touch = false) {
    if (!live) return;
    if (pending.current === 'mouse-leave') { cancelPending(); return; }
    const rule = (!touch && find('while-hovering')) || find('mouse-enter');
    if (rule) fire(rule);
  }

  function release(id/*ts*/: number/*end*/, cancelled = false) {
    if (!live || pointer.current?.id !== id) return;
    pointer.current = null;
    if (cancelled || find('mouse-up')) suppressClick.current = true;
    // An outside release also ends a hover underneath a temporary press.
    const [hover,press] = temporary.current;
    if (cancelled && hover?.rule.trigger === 'while-hovering' && press?.rule.trigger === 'while-pressing' && !find('mouse-up')) {
      cancelPending();
      temporary.current = [];
      commit(hover.origin, hover.rule, true);
      return;
    }
    leave('while-pressing', 'mouse-up');
  }

  const bindings = rules.filter(r => r.trigger === 'key-gamepad');
  const hasPad = bindings.some(r => r.gamepadButton !== undefined);
  const normalize = (k/*ts*/: string/*end*/) => k === ' ' ? 'Space' : k.length === 1 ? k.toLowerCase() : k;
  useEffect(() => {
    if (!live) return;
    const ownsInput = () => {
      const focused = document.activeElement?.closest('[data-playback-state]');
      return (focused ?? document.querySelector('[data-playback-state]')) === host.current;
    };
    const key = (e/*ts*/: KeyboardEvent/*end*/) => {
      if (!ownsInput() || e.defaultPrevented || (e.target/*ts*/ as HTMLElement | null/*end*/)?.closest?.('input,textarea,select,[contenteditable=true]')) return;
      const match = bindings.find(r => r.key && normalize(r.key) === normalize(e.key));
      if (match) { e.preventDefault(); fire(match); }
    };
    let frame = 0;
    function poll() {
      let fired = false;
      let pads;
      try { pads = navigator.getGamepads(); }
      catch { return; } // Gamepad access can be disabled in a sandbox.
      for (const pad of pads) {
        if (!pad) continue;
        const old = buttons.current.get(pad.index);
        const held = pad.buttons.map(b => b.pressed);
        buttons.current.set(pad.index, held);
        const match = bindings.find(r => r.gamepadButton !== undefined && held[r.gamepadButton] && !old?.[r.gamepadButton]);
        if (!fired && match && ownsInput()) { fired = true; fire(match); }
      }
      frame = requestAnimationFrame(poll);
    }
    const outside = (e/*ts*/: PointerEvent/*end*/) => release(e.pointerId, true);
    const blur = () => { if (pointer.current) release(pointer.current.id, true); };
    window.addEventListener('pointerup', outside);
    window.addEventListener('pointercancel', outside);
    window.addEventListener('blur', blur);
    if (bindings.length) window.addEventListener('keydown', key);
    if (hasPad && typeof navigator.getGamepads === 'function') frame = requestAnimationFrame(poll);
    return () => {
      window.removeEventListener('pointerup', outside);
      window.removeEventListener('pointercancel', outside);
      window.removeEventListener('blur', blur);
      window.removeEventListener('keydown', key);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [live, session, current.id, paused, hasPad, bindings.length]);

  const handlers = {
    'data-playback-state': current.id,
    ref: (node/*ts*/: HTMLElement | null/*end*/) => { host.current = node; },
    onPointerEnter: (e/*ts*/: React.PointerEvent/*end*/) => enter(e.pointerType === 'touch'),
    onPointerLeave: () => { if (live) leave('while-hovering', 'mouse-leave'); },
    onFocus: () => {
      if (!live || pointer.current) return;
      if (pending.current === 'mouse-leave') { cancelPending(); return; }
      const rule = find('while-hovering');
      if (rule) fire(rule);
    },
    onBlur: () => { if (live && (pending.current === 'while-hovering' || temporary.current.at(-1)?.rule.trigger === 'while-hovering')) leave('while-hovering','mouse-leave'); },
    onPointerDown: (e/*ts*/: React.PointerEvent/*end*/) => {
      if (!live || pointer.current || e.button !== 0 || e.isPrimary === false) return;
      pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
      suppressClick.current = false;
      if (pending.current === 'mouse-up') { cancelPending(); return; }
      const rule = find('while-pressing') ?? find('mouse-down');
      if (rule) {
        if (rule.trigger === 'mouse-down' || rule.action !== 'change-to') suppressClick.current = true;
        fire(rule);
      }
    },
    onPointerMove: (e/*ts*/: React.PointerEvent/*end*/) => {
      const p = pointer.current;
      if (!live || !p || p.id !== e.pointerId || p.dragged) return;
      const x = Math.abs(e.clientX-p.x), y = Math.abs(e.clientY-p.y);
      const drag = rules.find(r => r.trigger === 'on-drag' && (r.dragAxis === 'horizontal'
        ? x >= 16 && x >= y*.7 : r.dragAxis === 'vertical' ? y >= 16 && y >= x*.7 : Math.hypot(x,y) >= 16));
      if (drag) { p.dragged = true; suppressClick.current = true; fire(drag); }
    },
    onPointerUp: (e/*ts*/: React.PointerEvent/*end*/) => release(e.pointerId),
    onPointerCancel: (e/*ts*/: React.PointerEvent/*end*/) => release(e.pointerId, true),
    onLostPointerCapture: (e/*ts*/: React.PointerEvent/*end*/) => release(e.pointerId, true),
    onClick: (e/*ts*/: React.MouseEvent/*end*/) => {
      if (!live) return;
      const consumed = suppressClick.current;
      suppressClick.current = false;
      if (consumed && e.detail !== 0) return;
      const rule = find('on-click');
      if (rule) fire(rule);
    },
  };
  return { current, paused, txState, handlers, isSelected: selected ? current.id === selected.id : Boolean(controlledSelected) };
}
// END EXPORT
