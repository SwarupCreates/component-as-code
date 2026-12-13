import { useGraphPlayback } from './playback';
import { createDefaultTransition, resolveStateInteractions } from './motionMath';
import {
  getBaseState,
  type ComponentState,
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

export function useStateInteractionMachine(
  states: ComponentState[],
  options: {
    enabled: boolean;
    session?: unknown;
    startingVariantId?: string;
    controlledSelected?: boolean;
    onSelectedChange?: (selected: boolean) => void;
    stateOverride?: string;
    onPlayStateChange?: (paused: boolean) => void;
  },
) {
  const base = states.find(s => s.id === options.startingVariantId) ?? getBaseState(states);
  const entries = states.map(state => ({
    id: state.id, name: state.name, interactions: resolveStateInteractions(state, states),
  }));
  const {current,txState,...runtime} = useGraphPlayback(entries,base.id,createDefaultTransition({ easing:'quick' }),options);
  const resolvedStateIndex = states.findIndex(state => state.id === current.id);
  return {...runtime, resolvedStateIndex, resolvedState:states[resolvedStateIndex], activeTransition:txState};
}
