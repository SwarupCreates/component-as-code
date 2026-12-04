import { createDefaultTransition } from '../../playground/motionMath';
import type {
  BezierHandle, ComponentProject, ComponentState, LayerBase, LayerProps, MotionEngine,
  StateInteraction, TransitionConfig, VectorGeometry, VectorPathLayer,
} from '../../playground/types';
import neutralSource from './cacLogoNeutral.json';

const title = 'Expressive CAC Logo';
const neutral = neutralSource as { layers: LayerBase[]; props: Record<string, Partial<LayerProps>> };

function flexPath(geometry: VectorGeometry, vertical: number, shear: number): VectorGeometry {
  const handle = (point?: BezierHandle) => point && {
    dx: point.dx + shear * point.dy, dy: point.dy * vertical,
  };
  return {
    ...geometry,
    subpaths: geometry.subpaths.map(path => ({
      ...path,
      anchors: path.anchors.map(anchor => ({
        ...anchor,
        x: anchor.x + shear * anchor.y,
        y: anchor.y * vertical,
        inHandle: handle(anchor.inHandle),
        outHandle: handle(anchor.outHandle),
      })),
    })),
  };
}

export function createExpressiveCacLogoProject(engine: MotionEngine = 'framer-motion'): ComponentProject {
  const { layers, props } = structuredClone(neutral);
  const [a, c1, c2, eye1, eye2] = layers.filter((layer): layer is VectorPathLayer => layer.kind === 'path');
  const group = layers.find(layer => layer.kind === 'group')!;

  const hover = createDefaultTransition({
    easing: 'custom-spring', spring: { stiffness: 245, damping: 24, mass: 0.9 },
    layerTiming: {
      [group.id]: { stagger: { intervalMs: 12, order: 'reverse' } },
      [a.id]: { delayMs: 15 },
      [eye2.id]: { spring: { stiffness: 325, damping: 24, mass: 0.75 } },
    },
  });
  const press = createDefaultTransition({
    easing: 'custom-spring', spring: { stiffness: 395, damping: 30, mass: 0.75 },
    layerTiming: { [eye1.id]: { opacity: { easing: 'ease-out', durationMs: 110 } } },
  });
  const recover = createDefaultTransition({
    easing: 'custom-spring', spring: { stiffness: 225, damping: 23, mass: 1 },
    layerTiming: { [group.id]: { stagger: { intervalMs: 10, order: 'forward' } } },
  });
  function interaction(from: string, trigger: StateInteraction['trigger'], to: string, transition: TransitionConfig): StateInteraction {
    return { id: `cac-${from}-${trigger}`, trigger, action: 'change-to', destinationStateId: `state-${to}`, transition };
  }
  function pose(layer: VectorPathLayer, dx: number, dy: number, rotation: number, scale = 1): Partial<LayerProps> {
    return { x: (props[layer.id].x ?? 0) + dx, y: (props[layer.id].y ?? 0) + dy, rotation, scale };
  }
  const states: ComponentState[] = [
    {
      id: 'state-default', name: 'Default', isBase: true, root: {}, layers: props,
      interactions: [
        interaction('default', 'while-hovering', 'hover', hover),
        interaction('default', 'mouse-down', 'press', press),
        interaction('default', 'on-click', 'press', press),
      ],
    },
    {
      id: 'state-hover', name: 'Hover', root: {},
      layers: {
        [group.id]: { rotation: -2, y: (props[group.id].y ?? 0) + 3 },
        [a.id]: pose(a, -1, -2, -1),
        [c1.id]: pose(c1, 4, 2, 2.5),
        [c2.id]: pose(c2, -2, 4, -2),
        [eye1.id]: { ...pose(eye1, 0, 3, -2), pathGeometry: flexPath(eye1.geometry, 0.86, -0.12) },
        [eye2.id]: { ...pose(eye2, 3, 7, 2), pathGeometry: flexPath(eye2.geometry, 1.14, 0.08) },
      },
      interactions: [
        interaction('hover', 'mouse-leave', 'default', recover),
        interaction('hover', 'mouse-down', 'press', press),
        interaction('hover', 'on-click', 'press', press),
      ],
    },
    {
      id: 'state-press', name: 'Press', root: {},
      layers: {
        [group.id]: { scale: 0.96, y: (props[group.id].y ?? 0) - 5 },
        [a.id]: { ...pose(a, 0, 2, 1), pathGeometry: flexPath(a.geometry, 0.92, 0.025) },
        [c1.id]: pose(c1, -4, 2, -3),
        [c2.id]: pose(c2, 4, -3, 3),
        [eye1.id]: { ...pose(eye1, 1, -6, -3), opacity: 0.9, pathGeometry: flexPath(eye1.geometry, 0.38, -0.10) },
        [eye2.id]: { ...pose(eye2, -2, -5, 3), pathGeometry: flexPath(eye2.geometry, 0.46, 0.12) },
      },
      interactions: [
        { ...interaction('press', 'after-delay', 'default', recover), delayMs: 220 },
        interaction('press', 'mouse-enter', 'hover', hover),
      ],
    },
  ];
  return { schemaVersion: 2, fileName: title, motionEngine: engine, layers, states };
}
