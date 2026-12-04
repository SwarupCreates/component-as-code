import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const fit = () => setScale(Math.min(1, frame.clientWidth / stage.width, frame.clientHeight / stage.height));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [stage]);

  useEffect(() => {
    onStateChange?.(machine.resolvedState.name);
  }, [machine.resolvedState.name, onStateChange]);

  return (
    <div ref={frameRef} className="lib-playground-frame">
      <button
        type="button"
        className="lib-playground-hit"
        aria-label={`Interact with ${project.fileName} (${machine.resolvedState.name} state)`}
        aria-pressed={machine.isSelected}
        style={{
          width: stage.width,
          height: stage.height,
          transform: `translate(-50%, -50%) scale(${scale})`,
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
    </div>
  );
}
