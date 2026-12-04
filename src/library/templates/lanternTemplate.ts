import { createDefaultTransition } from '../../playground/motionMath';
import { materializeSvg } from '../../playground/materializeSvg';
import { seedLayerPropsFromSvg } from '../../playground/svgPaint';
import type {
  ComponentProject,
  ComponentState,
  LayerBase,
  MotionEngine,
  StateInteraction,
  TransitionConfig,
} from '../../playground/types';
import { LANTERN_ARTWORK_GRAPHIC } from '../fixtures/lanternArtworkGraphic';

export const PULL_CORD_LANTERN_LIMITATIONS: readonly string[] = [
  'The editable template retains SVG blur filters and glow subtrees as preserved SVG fallback layers.',
  'Web Audio click feedback and controlled isDark/onDarkChange host callbacks remain available only in the interactive Library reference.',
  'The native Prototype graph represents pointer pull, spring return, and Off/Lit toggling; it does not export the reference component’s audio or external callbacks.',
];

const ARTWORK_ID = 'lantern-artwork';
const OFF_ID = 'lantern-off';
const LIT_ID = 'lantern-lit';
const PULLING_OFF_ID = 'lantern-pulling-off';
const PULLING_LIT_ID = 'lantern-pulling-lit';

const pullSpring = { stiffness: 400, damping: 25, mass: 1 };
const opacityTiming = { easing: 'ease-in-and-out' as const, durationMs: 400 };

function transition(layerIds: Record<string, string>): TransitionConfig {
  return createDefaultTransition({
    animation: 'smart-animate',
    easing: 'custom-spring',
    spring: pullSpring,
    durationMs: 500,
    layerTiming: {
      [layerIds['lantern-glow']]: { opacity: opacityTiming },
      [layerIds['lantern-stem-glow']]: { opacity: opacityTiming },
      [layerIds['lantern-bulb-glow']]: { opacity: opacityTiming },
      [layerIds['lantern-cord']]: { easing: 'custom-spring', spring: pullSpring, durationMs: 500 },
    },
  });
}

function interaction(
  id: string,
  trigger: StateInteraction['trigger'],
  destinationStateId: string,
  transition: TransitionConfig,
): StateInteraction {
  return {
    id,
    trigger,
    action: 'change-to',
    destinationStateId,
    transition,
  };
}

function findSourceLayer(layers: LayerBase[], sourceSvgId: string): LayerBase {
  const layer = layers.find(item => item.sourceSvgId === sourceSvgId);
  if (!layer) throw new Error(`Lantern template is missing SVG layer "${sourceSvgId}".`);
  return layer;
}

function nameChildren(layers: LayerBase[], parent: LayerBase, names: readonly string[]) {
  const children = parent.kind === 'group' && parent.childrenIds
    ? parent.childrenIds.map(id => layers.find(layer => layer.id === id))
    : [];
  if (children.length !== names.length || children.some(child => !child)) {
    throw new Error(`Lantern template layer "${parent.name}" has an unexpected child structure.`);
  }
  children.forEach((child, index) => {
    if (child) child.name = names[index];
  });
}

function makeLitLayerOverrides(layerIds: Record<string, string>): ComponentState['layers'] {
  return {
    [layerIds['lantern-glow']]: { opacity: 1 },
    [layerIds['lantern-stem-glow']]: { opacity: 1 },
    [layerIds['lantern-bulb-glow']]: { opacity: 1 },
  };
}

function makeState(
  id: string,
  name: string,
  isBase: boolean,
  layers: ComponentState['layers'],
  interactions: StateInteraction[],
): ComponentState {
  return { id, name, isBase, root: {}, layers, interactions };
}

export function createPullCordLanternProject(
  engine: MotionEngine = 'framer-motion',
): ComponentProject {
  const graphic = structuredClone(LANTERN_ARTWORK_GRAPHIC);
  const base: ComponentState = {
    id: OFF_ID,
    name: 'Off',
    isBase: true,
    root: {},
    layers: {
      [ARTWORK_ID]: {
        ...seedLayerPropsFromSvg(graphic, 252, 346),
        x: 0,
        y: 0,
        width: 252,
        height: 346,
        svgEditMode: 'preserve',
      },
    },
  };
  const source: ComponentProject = {
    schemaVersion: 2,
    fileName: 'PullCordLantern',
    motionEngine: engine,
    layers: [{ id: ARTWORK_ID, name: 'Lantern Artwork', kind: 'icon', visible: true, graphic }],
    states: [base],
  };
  const converted = materializeSvg(source, ARTWORK_ID);
  if ('blocked' in converted) {
    throw new Error(`Pull-Cord Lantern artwork could not be materialized: ${converted.blocked}`);
  }

  const project = converted.project;
  const root = project.layers.find(layer => layer.id === ARTWORK_ID);
  if (root?.kind !== 'group') throw new Error('Lantern artwork conversion did not create an editable root group.');

  const sourceLayers = ['lantern-glow', 'lantern-cord', 'lantern-body', 'lantern-bulb-glow', 'lantern-stem-glow']
    .map(sourceSvgId => findSourceLayer(project.layers, sourceSvgId));
  const sourceLayerIds = Object.fromEntries(
    sourceLayers.map(layer => {
      if (!layer.sourceSvgId) throw new Error(`Lantern layer "${layer.name}" has no source ID.`);
      return [layer.sourceSvgId, layer.id];
    }),
  );

  root.name = 'Pull-Cord Lantern';
  const glow = findSourceLayer(project.layers, 'lantern-glow');
  const cord = findSourceLayer(project.layers, 'lantern-cord');
  const body = findSourceLayer(project.layers, 'lantern-body');
  const bulb = findSourceLayer(project.layers, 'lantern-bulb-glow');
  const stemGlow = findSourceLayer(project.layers, 'lantern-stem-glow');
  glow.name = 'Filtered glow';
  cord.name = 'Pull-cord mechanism';
  body.name = 'Lantern housing';
  bulb.name = 'Bulb and glow';
  stemGlow.name = 'Stem illumination';

  nameChildren(project.layers, glow, ['Lower halo', 'Upper halo', 'Downlight', 'Uplight']);
  nameChildren(project.layers, cord, ['Pull cord', 'Pull handle']);
  nameChildren(project.layers, body, [
    'Stand',
    'Stem illumination',
    'Stand outline',
    'Shade support',
    'Lantern shade',
    'Shade outline',
    'Upper base',
    'Lower base',
  ]);
  nameChildren(project.layers, bulb, ['Bulb bloom', 'Bulb']);

  const offLayers = project.states[0].layers;
  for (const sourceSvgId of ['lantern-glow', 'lantern-stem-glow', 'lantern-bulb-glow']) {
    offLayers[sourceLayerIds[sourceSvgId]] = {
      ...offLayers[sourceLayerIds[sourceSvgId]],
      opacity: 0,
    };
  }
  const cordId = sourceLayerIds['lantern-cord'];
  const cordY = offLayers[cordId]?.y;
  if (typeof cordY !== 'number') throw new Error('Lantern pull-cord layer has no editable vertical position.');

  const litLayers = makeLitLayerOverrides(sourceLayerIds);
  const pullingOffLayers = { [cordId]: { y: cordY - 15 } };
  const pullingLitLayers = { ...litLayers, [cordId]: { y: cordY - 15 } };
  const lanternTransition = transition(sourceLayerIds);

  project.states = [
    makeState(OFF_ID, 'Off', true, offLayers, [
      interaction('lantern-off-pull', 'while-pressing', PULLING_OFF_ID, lanternTransition),
      interaction('lantern-off-toggle', 'on-click', LIT_ID, lanternTransition),
    ]),
    makeState(LIT_ID, 'Lit', false, litLayers, [
      interaction('lantern-lit-pull', 'while-pressing', PULLING_LIT_ID, lanternTransition),
      interaction('lantern-lit-toggle', 'on-click', OFF_ID, lanternTransition),
    ]),
    makeState(PULLING_OFF_ID, 'Pulling (Off)', false, pullingOffLayers, [
      interaction('lantern-pulling-off-release', 'on-click', LIT_ID, lanternTransition),
    ]),
    makeState(PULLING_LIT_ID, 'Pulling (Lit)', false, pullingLitLayers, [
      interaction('lantern-pulling-lit-release', 'on-click', OFF_ID, lanternTransition),
    ]),
  ];

  return project;
}
