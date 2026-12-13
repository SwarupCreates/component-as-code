import { projectInteractions } from '../playground/interactionGraph';
import React, { useEffect, useMemo } from 'react';
import { getWorldBoundingBox } from '../playground/transforms';
import { flattenVisibleInTreeOrder } from '../playground/hierarchy';
import { LiveAnimatedComposition } from '../playground/LiveAnimatedComposition';
import type { ComponentProject, MotionEngine } from '../playground/types';
import { useStateInteractionMachine } from '../playground/useStateMachine';
import { useNativeTextLayout } from '../playground/NativeTextLayout';
import { AdaptivePreviewArt } from './AdaptivePreviewArt';

export default function PlaygroundPreviewAdapter({
  project,
  engine,
  onStateChange,
}: {
  project: ComponentProject;
  engine: MotionEngine;
  onStateChange?: (stateName: string) => void;
}) {
  const states = useMemo(() => projectInteractions(project), [project]);
  const machine = useStateInteractionMachine(states, { enabled: true, session: project, startingVariantId: project.interactionGraph?.startingVariantId });
  const layout = useNativeTextLayout(project);
  const stage = useMemo(() => {
    const ids = flattenVisibleInTreeOrder(project.layers).filter(layer => layer.kind !== 'group').map(layer => layer.id);
    const boxes = layout.states.flatMap((_, index) => {
      const box = getWorldBoundingBox(project.layers, layout.states, index, ids);
      return box ? [box] : [];
    });
    if (!boxes.length) return { x: -48, y: -48, width: 96, height: 96 };
    const x = Math.min(...boxes.map(box => box.minX));
    const y = -Math.max(...boxes.map(box => box.maxY));
    return {
      x, y,
      width: Math.max(1, Math.max(...boxes.map(box => box.maxX)) - x),
      height: Math.max(1, -Math.min(...boxes.map(box => box.minY)) - y),
    };
  }, [project.layers, layout.states]);

  useEffect(() => {
    onStateChange?.(machine.resolvedState.name);
  }, [machine.resolvedState.name, onStateChange]);

  return (
    <>
      {layout.probes}
      <AdaptivePreviewArt bounds={stage} className="lib-playground-frame">
        <button
          type="button"
          className="lib-playground-hit"
          aria-label={`Interact with ${project.fileName} (${machine.resolvedState.name} state)`}
          aria-pressed={machine.isSelected}
          style={{ left: stage.x, top: stage.y, width: stage.width, height: stage.height }}
          {...machine.handlers}
        >
          <div className="lib-playground-origin" style={{ left: -stage.x, top: -stage.y }}>
            <LiveAnimatedComposition
              layers={project.layers}
              states={layout.states}
              stateIndex={machine.resolvedStateIndex}
              motionEngine={engine}
              activeTransition={machine.activeTransition}
            />
          </div>
        </button>
      </AdaptivePreviewArt>
    </>
  );
}
