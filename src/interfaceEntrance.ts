import { spring } from 'motion';
import { useLayoutEffect, useRef } from 'react';

// Interface only. Sample Motion once, then let the browser composite the frames.
const settle = 'cubic-bezier(.3,0,.15,1)';
const timing = { item: 380, stagger: 75, artwork: 450, artworkStart: 550 };
const curve = spring({ keyframes: [.92, 1], duration: timing.artwork, bounce: .36 });
const pop = Array.from({ length: 31 }, (_, i) => ({
  scale: String(i === 30 ? 1 : curve.next(i * timing.artwork / 30).value),
  opacity: Math.min(1, i / 12),
}));

function sequence(root: HTMLElement) {
  const running = new Set<Animation>();
  const events = new AbortController();
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  function stop() {
    events.abort();
    running.forEach(animation => animation.cancel());
    running.clear();
  }
  if (media.matches) stop();
  const options = { capture: true, signal: events.signal };
  // Settle before editor handlers read client rectangles, including keyboard focus.
  root.addEventListener('focusin', event => {
    if (event.target !== root) stop();
  }, options);
  for (const event of ['pointerdown', 'keydown', 'wheel']) root.addEventListener(event, stop, options);
  media.addEventListener('change', stop, options);
  function play(node: Element | null, frames: Keyframe[], delay: number, duration: number, easing = settle) {
    if (!node || events.signal.aborted || media.matches) return;
    const animation = node.animate(frames, { duration, delay, easing, fill: 'backwards' });
    animation.id = 'cac-enter';
    running.add(animation);
    animation.onfinish = () => {
      running.delete(animation);
      if (!running.size) stop();
    };
    return animation;
  }
  function show(target: string | Element, delay: number, translate = '0 16px', duration = timing.item) {
    play(typeof target === 'string' ? root.querySelector(target) : target,
      [{ opacity: 0, translate }, { opacity: 1, translate: 'none' }], delay, duration);
  }
  return { show, play, stop, signal: events.signal };
}

export function useLibraryEntrance(ready: boolean, loaded: boolean) {
  const ref = useRef<HTMLElement>(null);
  const began = useRef(0);
  useLayoutEffect(() => {
    if (!ready || !ref.current) return;
    began.current = performance.now();
    const group = sequence(ref.current);
    group.show('.hero', 0);
    group.show('.gallery-head', 130);
    group.show('.filter-row', 170);
    return group.stop;
  }, [ready]);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!ready || !loaded || !root) return;
    const group = sequence(root);
    if (group.signal.aborted) return;
    const delay = Math.max(0, 260 - (performance.now() - began.current));
    let index = 0;
    for (const card of root.querySelectorAll('.lib-card')) {
      const box = card.getBoundingClientRect();
      if (box.top >= innerHeight || index === 6) break;
      if (box.bottom > 0) group.show(card, delay + index++ * timing.stagger);
    }
    if (!index) group.stop();
    return group.stop;
  }, [ready, loaded]);
  return ref;
}

export function useWorkspaceEntrance(ready: boolean, projectId: string, hasArtwork: boolean,
  resources: () => Promise<unknown>) {
  const ref = useRef<HTMLElement>(null);
  const shell = useRef<{ id: string; start: number } | null>(null);
  useLayoutEffect(() => {
    if (!ready || !ref.current) return;
    shell.current = { id: projectId, start: performance.now() };
    const group = sequence(ref.current);
    group.show('.artboard', 0, 'none', 250);
    group.show('.workbar', 150, '0 -16px', 350);
    group.show('.left-sidebar', 250, '-18px 0', 400);
    group.show('.inspector', 300, '18px 0', 400);
    group.show('.canvas-hud', 380, '0 -8px', 300);
    group.show('.editor-floating-toolbar-anchor', 400, '0 12px', 300);
    return group.stop;
  }, [ready]);

  // Snapshot only on entry or a newly installed document. Changes to the same
  // project's content, selection, mode or history must never restart this.
  useLayoutEffect(() => {
    const root = ref.current;
    const art = root?.querySelector('.artwork-presentation');
    if (!ready || !root || !art || !hasArtwork || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const group = sequence(root);
    const start = shell.current?.id === projectId ? shell.current.start + timing.artworkStart : 0;
    const reveal = group.play(art, pop, 0, timing.artwork, 'linear');
    if (!reveal) return group.stop;
    reveal.pause();
    // Fail open on a stalled font service. Never hold editing for decoration.
    const timeout = window.setTimeout(group.stop, 1600);
    let frame = 0;
    void resources().then(() => document.fonts.ready).then(() => {
      if (group.signal.aborted) return;
      frame = requestAnimationFrame(() => {
        clearTimeout(timeout);
        if (group.signal.aborted) return;
        reveal.effect?.updateTiming({ delay: Math.max(0, start - performance.now()) });
        reveal.play();
      });
    }, group.stop);
    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      group.stop();
    };
  }, [ready, projectId]);
  return ref;
}
