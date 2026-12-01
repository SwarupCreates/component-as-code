import { resolveLayerProps, resolveRootProps, type ComponentProject, type ComponentState, type RootProps } from './types';

// These describe authored components. App-shell motion has its own presets.
export const componentTransitions = {
  root: 'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1)',
  layer: 'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1), width 220ms ease, height 220ms ease, margin 220ms ease',
  shape: 'background-color 250ms ease, border-color 250ms ease, border-width 200ms ease, border-radius 250ms ease',
  path: 'fill 250ms ease, stroke 250ms ease, stroke-width 200ms ease',
};

export function transformStyle(props: RootProps): string {
  return `translate(${props.x}px, ${-props.y}px) rotate(${props.rotation}deg) scale(${props.scale})`;
}

export function interactionStates(states: ComponentState[]) {
  const named = (name: string) => states.findIndex(state => state.name.trim().toLowerCase() === name);
  return { base: Math.max(0, states.findIndex(state => state.isBase)), hover: named('hover'), selected: named('selected') };
}

export function viewBoxSize(viewBox: string): { w: number; h: number } {
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  return { w: parts[2] > 0 ? parts[2] : 24, h: parts[3] > 0 ? parts[3] : 24 };
}

export function graphicStroke(viewBox: string, width: number, height: number, stroke: number) {
  const box = viewBoxSize(viewBox);
  return stroke * Math.max(box.w, box.h) / Math.max(1, (width + height) / 2);
}

export function computeStageBounds(project: Pick<ComponentProject, 'layers' | 'states'>): { width: number; height: number } {
  let maxHalfX = 96;
  let maxHalfY = 96;

  project.states.forEach((_, stateIdx) => {
    const root = resolveRootProps(project.states, stateIdx);
    const rootAngle = root.rotation * Math.PI / 180;
    for (const layer of project.layers) {
      if (!layer.visible) continue;
      const p = resolveLayerProps(project.states, stateIdx, layer.id);
      const angle = rootAngle + p.rotation * Math.PI / 180;
      const cos = Math.abs(Math.cos(angle));
      const sin = Math.abs(Math.sin(angle));
      const scale = Math.abs(root.scale * p.scale);
      const x = root.x + root.scale * (p.x * Math.cos(rootAngle) + p.y * Math.sin(rootAngle));
      const y = -root.y + root.scale * (p.x * Math.sin(rootAngle) - p.y * Math.cos(rootAngle));
      maxHalfX = Math.max(maxHalfX, Math.abs(x) + scale * (p.width * cos + p.height * sin) / 2 + 24);
      maxHalfY = Math.max(maxHalfY, Math.abs(y) + scale * (p.width * sin + p.height * cos) / 2 + 24);
    }
  });

  return {
    width: Math.ceil(maxHalfX * 2),
    height: Math.ceil(maxHalfY * 2),
  };
}
