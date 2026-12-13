import { actions, triggers } from './interactionMetadata';
import { createDefaultTransition, migrateLegacyStateDelays } from './motionMath';
import { getBaseState, type ComponentProject, type ComponentState, type InteractionConnection,
  type InteractionGraph, type StateInteraction } from './types';

type GraphProject = ComponentProject & { schemaVersion: 3; interactionGraph: InteractionGraph };
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const time = (v: unknown) => finite(v) && v >= 0;
const oneOf = (v: unknown, values: string) => typeof v === 'string' && values.split(' ').includes(v);

function timing(t: unknown): boolean {
  if (!record(t)) return false;
  const { easing, durationMs, delayMs, bezier, spring } = t;
  return (durationMs === undefined || time(durationMs)) && (delayMs === undefined || time(delayMs)) &&
    (easing === undefined || oneOf(easing, 'linear ease-in ease-out ease-in-and-out ease-in-back ease-out-back ease-in-and-out-back custom-bezier gentle quick bouncy slow custom-spring')) &&
    (bezier === undefined || (Array.isArray(bezier) && bezier.length === 4 && bezier.every(finite) &&
      bezier[0] >= 0 && bezier[0] <= 1 && bezier[2] >= 0 && bezier[2] <= 1)) &&
    (spring === undefined || (record(spring) && finite(spring.mass) && spring.mass > 0 &&
      finite(spring.stiffness) && spring.stiffness > 0 && time(spring.damping)));
}

function validTransition(t: unknown) {
  if (!record(t) || !timing(t) || !time(t.durationMs) || !id(t.easing) ||
    !oneOf(t.animation, 'instant dissolve smart-animate move-in move-out push slide-in slide-out') ||
    (t.direction !== undefined && !oneOf(t.direction, 'left right top bottom'))) return false;
  return t.layerTiming === undefined || (record(t.layerTiming) && Object.values(t.layerTiming).every(layer =>
    record(layer) && timing(layer) && (layer.opacity === undefined || timing(layer.opacity)) &&
    (layer.stagger === undefined || (record(layer.stagger) && time(layer.stagger.intervalMs) &&
      oneOf(layer.stagger.order, 'forward reverse')))));
}

export function validateGraph(states: ComponentState[], graph: InteractionGraph) {
  const errors: string[] = [];
  const info: string[] = [];
  const variants = new Set<string>();
  const edges = new Set<string>();
  for (const state of states) {
    if (!id(state?.id) || variants.has(state.id)) errors.push('Missing or duplicate variant ID');
    else variants.add(state.id);
  }
  if (!variants.has(graph?.startingVariantId)) errors.push('Invalid starting variant');
  if (!record(graph?.positions) || !Array.isArray(graph.connections)) {
    errors.push('Invalid graph structure');
    return { errors, info };
  }
  for (const [key, point] of Object.entries(graph.positions)) {
    if (!variants.has(key) || !finite(point?.x) || !finite(point?.y)) errors.push('Invalid position for ' + key);
  }
  const adjacency = new Map<string, string[]>();
  for (const edge of graph.connections) {
    if (!id(edge?.id) || edges.has(edge.id)) {
      errors.push('Missing or duplicate connection ID');
      continue;
    }
    edges.add(edge.id);
    const fail = (reason: string) => errors.push(edge.id + ': ' + reason);
    if (!variants.has(edge.sourceVariantId)) fail('invalid source');
    if (edge.target?.kind !== 'component' || Object.keys(edge.target).length !== 1) fail('unsupported target');
    if (!id(edge.trigger) || !Object.hasOwn(triggers, edge.trigger) ||
      (edge.suggestedTrigger !== undefined && (edge.trigger !== 'none' || !id(edge.suggestedTrigger) ||
        Object.is(edge.suggestedTrigger, 'none') || !Object.hasOwn(triggers, edge.suggestedTrigger))) ||
      (edge.delayMs !== undefined && !time(edge.delayMs)) ||
      (edge.dragAxis !== undefined && !oneOf(edge.dragAxis, 'any horizontal vertical')) ||
      (edge.key !== undefined && typeof edge.key !== 'string') ||
      (edge.gamepadButton !== undefined && (!Number.isInteger(edge.gamepadButton) || edge.gamepadButton < 0))) fail('invalid trigger');
    if (!id(edge.action) || !Object.hasOwn(actions, edge.action) ||
      (edge.url !== undefined && typeof edge.url !== 'string')) fail('invalid action');
    if (edge.action === 'change-to') {
      if (!edge.destinationStateId || !variants.has(edge.destinationStateId)) fail('invalid destination');
      else if (edge.trigger !== 'none') {
        const destinations = adjacency.get(edge.sourceVariantId) ?? [];
        destinations.push(edge.destinationStateId);
        adjacency.set(edge.sourceVariantId, destinations);
      }
    } else if (edge.destinationStateId !== undefined) fail('unexpected destination');
    if (!validTransition(edge.transition)) fail('invalid transition');
  }
  const reached = new Set([graph.startingVariantId]);
  for (const source of reached) for (const dest of adjacency.get(source) ?? []) reached.add(dest);
  for (const key of variants) if (!reached.has(key)) info.push('Unreachable variant ' + key);
  return { errors, info };
}

function checked(project: ComponentProject, graph: InteractionGraph): GraphProject {
  const { errors } = validateGraph(project.states, graph);
  if (errors.length) throw new Error(errors.join(', '));
  return { ...project, schemaVersion: 3, interactionGraph: graph };
}

function connection(sourceVariantId: string, rule: StateInteraction): InteractionConnection {
  const edge: InteractionConnection = { ...structuredClone(rule), sourceVariantId, target: { kind: 'component' } };
  // The old panel kept the previous destination when changing to a destination-free action.
  if (edge.action !== 'change-to') delete edge.destinationStateId;
  return edge;
}

export function migrateGraph(project: ComponentProject): GraphProject {
  if (project.schemaVersion === 3) {
    if (!project.interactionGraph || project.states.some(s => s.interactions !== undefined)) throw new Error('Ambiguous v3 interactions');
    return checked(project, project.interactionGraph);
  }
  if (project.interactionGraph !== undefined || ![undefined, 1, 2].includes(project.schemaVersion) ||
    project.states.some(s => s.interactions !== undefined && (!Array.isArray(s.interactions) ||
      s.interactions.some(r => !record(r.transition) || !timing(r.transition) || (r.delayMs !== undefined && !time(r.delayMs)))))) {
    throw new Error('Invalid legacy interactions or version');
  }
  const legacy = migrateLegacyStateDelays(project.states);
  const states = legacy.map(({ interactions: _, ...state }) => state);
  return checked({ ...project, states }, {
    startingVariantId: getBaseState(states).id,
    positions: Object.fromEntries(states.map((s, i) => [s.id, { x: i * 320, y: 0 }])),
    connections: legacy.flatMap(s => s.interactions!.map(rule => connection(s.id, rule))),
  });
}

export const outgoing = (g: InteractionGraph, source: string) => g.connections.filter(c => c.sourceVariantId === source);
export const incoming = (g: InteractionGraph, dest: string) => g.connections.filter(c => c.destinationStateId === dest);
export const destination = (p: ComponentProject, c: InteractionConnection) =>
  c.action === 'change-to' ? p.states.find(s => s.id === c.destinationStateId) : undefined;

export function projectInteractions(p: ComponentProject): ComponentState[] {
  const graph = p.interactionGraph;
  if (!graph) return p.states;
  return p.states.map(s => ({ ...s, interactions: outgoing(graph, s.id).map(
    ({ sourceVariantId: _, target: _target, ...rule }) => rule) }));
}

function change(p: ComponentProject, fn: (g: InteractionGraph) => InteractionGraph) {
  const current = migrateGraph(p);
  return checked(current, fn(current.interactionGraph));
}

export const addConnection = (p: ComponentProject, edge: InteractionConnection) =>
  change(p, g => ({ ...g, connections: [...g.connections, structuredClone(edge)] }));
export const removeConnection = (p: ComponentProject, key: string) =>
  change(p, g => ({ ...g, connections: g.connections.filter(c => c.id !== key) }));
export const updateConnection = (p: ComponentProject, key: string, patch: Partial<Omit<InteractionConnection, 'id'>>) =>
  change(p, g => ({ ...g, connections: g.connections.map(c => {
    if (c.id !== key) return c;
    const next = { ...c, ...structuredClone(patch), id: key };
    if (patch.trigger !== undefined) delete next.suggestedTrigger;
    if (patch.action && patch.action !== 'change-to') delete next.destinationStateId;
    return next;
  }) }));
export const setStartingVariant = (p: ComponentProject, key: string) =>
  change(p, g => ({ ...g, startingVariantId: key }));

export function replaceOutgoing(p: ComponentProject, source: string, rules: StateInteraction[]) {
  return change(p, g => ({
    ...g, connections: [...g.connections.filter(c => c.sourceVariantId !== source),
      ...rules.map(rule => connection(source, rule))],
  }));
}

export function moveVariant(p: ComponentProject, key: string, point: { x: number; y: number }) {
  return change(p, g => ({ ...g, positions: { ...g.positions, [key]: point } }));
}

export function addVariant(p: ComponentProject, state: ComponentState, near?: string) {
  const current = migrateGraph(p);
  const g = current.interactionGraph;
  if (state.interactions !== undefined) throw new Error('Add connections separately');
  const origin = near && g.positions[near];
  const positions = Object.values(g.positions);
  const point = origin ? { x: origin.x + 320, y: origin.y }
    : { x: Math.max(...positions.map(p => p.x), 0) + 320, y: 0 };
  while (positions.some(p => Math.abs(p.x - point.x) < 280 && Math.abs(p.y - point.y) < 240)) point.y += 280;
  return checked({ ...current, states: [...current.states, state] },
    { ...g, positions: { ...g.positions, [state.id]: point } });
}

export function duplicateVariant(p: ComponentProject, sourceId: string, id: string, name: string,
  nextConnectionId?: () => string) {
  const current = migrateGraph(p);
  const source = current.states.find(s => s.id === sourceId);
  if (!source) throw new Error('Unknown source variant');
  // Keep sparse overrides on the same inheritance base. Local geometry never inherits.
  const layers = source.isBase
    ? Object.fromEntries(Object.entries(source.layers).flatMap(([key, props]) =>
        props.pathGeometry ? [[key, { pathGeometry: props.pathGeometry }]] : []))
    : source.layers;
  const next = addVariant(current, {
    id, name, root: structuredClone(source.isBase ? {} : source.root), layers: structuredClone(layers),
  }, sourceId);
  // Design Add starts without interactions. Prototype Duplicate allocates IDs for configured rules.
  if (!nextConnectionId) return next;
  const copies = outgoing(current.interactionGraph, sourceId)
    .filter(c => c.trigger !== 'none' && c.action !== 'none')
    .map(c => {
      const copy = structuredClone(c);
      copy.sourceVariantId = id;
      copy.id = nextConnectionId();
      if (copy.destinationStateId === sourceId) copy.destinationStateId = id;
      return copy;
    });
  return checked(next, { ...next.interactionGraph, connections: [...current.interactionGraph.connections, ...copies] });
}

// Both the inspector and graph use document order. Snapshot timing only once, even for unconfirmed drafts.
export function newInteraction(states: ComponentState[], sourceId: string, id: string, destinationId?: string): StateInteraction {
  const index = states.findIndex(s => s.id === sourceId);
  if (index < 0) throw new Error('Unknown source variant');
  const destinationStateId = destinationId ?? states.find(s => s.id !== sourceId)?.id ?? sourceId;
  for (let i = index - 1; i >= 0; i--) {
    const seed = states[i].interactions?.find(r => r.trigger !== 'none' && r.action !== 'none');
    if (!seed || seed.trigger === 'none') continue;
    return structuredClone({
      id, action: 'change-to', destinationStateId, trigger: 'none', suggestedTrigger: seed.trigger,
      transition: seed.transition,
      ...(seed.trigger === 'on-drag' && { dragAxis: seed.dragAxis }),
      ...(seed.trigger === 'after-delay' && { delayMs: seed.delayMs }),
      ...(seed.trigger === 'key-gamepad' && { key: seed.key, gamepadButton: seed.gamepadButton }),
    });
  }
  return { id, action: 'change-to', destinationStateId, transition: createDefaultTransition(),
    ...(destinationId ? { trigger: 'none', suggestedTrigger: 'on-click' } : { trigger: 'on-click' }) };
}

export function deleteVariant(p: ComponentProject, key: string) {
  const current = migrateGraph(p);
  const g = current.interactionGraph;
  if (getBaseState(current.states).id === key || g.startingVariantId === key) throw new Error('Protected variant');
  const { [key]: _, ...positions } = g.positions;
  return checked({ ...current, states: current.states.filter(s => s.id !== key) }, {
    ...g, positions, connections: g.connections.filter(c => c.sourceVariantId !== key && c.destinationStateId !== key),
  });
}
