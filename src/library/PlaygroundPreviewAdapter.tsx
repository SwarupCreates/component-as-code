import React, { useEffect, useMemo } from 'react';
import { computeStageBounds } from '../playground/composition';
import { LiveAnimatedComposition } from '../playground/LiveAnimatedComposition';
import type { ComponentProject, MotionEngine } from '../playground/types';
import { useStateInteractionMachine } from '../playground/useStateMachine';

export default function PlaygroundPreviewAdapter({
  project,
  engine,
  onStateChange,
}: {
  project: ComponentProject;
  engine: MotionEngine;
  onStateChange?: (stateName: string) => void;
}) {
  const machine = useStateInteractionMachine(project.states, { enabled: true });
  const stage = useMemo(() => computeStageBounds(project), [project]);

  useEffect(() => {
    onStateChange?.(machine.resolvedState.name);
  }, [machine.resolvedState.name, onStateChange]);

  return (
    <button
      type="button"
      className="lib-playground-hit"
      aria-label={`Interact with ${project.fileName} (${machine.resolvedState.name} state)`}
      aria-pressed={machine.isSelected}
      style={{
        width: `${stage.width}px`,
        height: `${stage.height}px`,
      }}
      {...machine.handlers}
    >
      <LiveAnimatedComposition
        layers={project.layers}
        states={project.states}
        stateIndex={machine.resolvedStateIndex}
        motionEngine={engine}
        activeTransition={machine.activeTransition}
      />
    </button>
  );
}
