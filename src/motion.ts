import type { Transition } from 'motion/react';
import { useSyncExternalStore } from 'react';

// Application layout and controls only. Authored component motion belongs to the Playground.
export const layoutSpring = {
  type: 'spring', stiffness: 330, damping: 34, mass: 0.9,
} satisfies Transition;

// Editor-only entrance spring with restrained classical overshoot and quick settle.
export const shapeEnterSpring = {
  type: 'spring', stiffness: 460, damping: 22, mass: 0.72,
} satisfies Transition;

// Application UI pill indicator spring: crisp, organic travel without sluggish settle.
export const selectionSpring = {
  type: 'spring', stiffness: 460, damping: 34, mass: 0.82,
} satisfies Transition;

const query = '(prefers-reduced-motion: reduce)';
function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function useLayoutMotion() {
  return useSyncExternalStore(subscribe, () => !window.matchMedia(query).matches, () => false);
}
