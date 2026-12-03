import { getLayerMap } from './hierarchy';
import { getWorldBoundingBox } from './transforms';
import { resolveRootProps, type ComponentProject, type ComponentState, type LayerProps, type RootProps } from './types';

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

export function hasArtworkReflection(states: ComponentState[], id: string) {
  return states.some(state => state.layers[id]?.flipX === true || state.layers[id]?.flipY === true);
}

export function artworkReflection(props: Pick<LayerProps, 'flipX' | 'flipY'>) {
  return `scale(${props.flipX === true ? -1 : 1}, ${props.flipY === true ? -1 : 1})`;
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
  const layerMap = getLayerMap(project.layers);
  const visibleLeafIds = project.layers
    .filter(l => {
      if (!l.visible) return false;
      if (l.kind === 'group') return (l.childrenIds ?? []).length === 0;
      let curr = l.parentId ? layerMap.get(l.parentId) : undefined;
      while (curr) {
        if (!curr.visible) return false;
        curr = curr.parentId ? layerMap.get(curr.parentId) : undefined;
      }
      return true;
    })
    .map(l => l.id);

  project.states.forEach((_, stateIdx) => {
    const worldBox = getWorldBoundingBox(project.layers, project.states, stateIdx, visibleLeafIds);
    if (worldBox) {
      maxHalfX = Math.max(maxHalfX, Math.abs(worldBox.minX) + 24, Math.abs(worldBox.maxX) + 24);
      maxHalfY = Math.max(maxHalfY, Math.abs(worldBox.minY) + 24, Math.abs(worldBox.maxY) + 24);
    } else {
      const root = resolveRootProps(project.states, stateIdx);
      maxHalfX = Math.max(maxHalfX, Math.abs(root.x) + 24);
      maxHalfY = Math.max(maxHalfY, Math.abs(root.y) + 24);
    }
  });

  return {
    width: Math.ceil(maxHalfX * 2),
    height: Math.ceil(maxHalfY * 2),
  };
}
