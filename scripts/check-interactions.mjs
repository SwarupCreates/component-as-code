import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  appType: 'custom', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
});
try {
  const load = file => server.ssrLoadModule('/src/' + file + '.ts');
  const g = await load('playground/interactionGraph');
  const h = await load('playground/history');
  const storage = await load('playground/storage');
  const { createDefaultTransition } = await load('playground/motionMath');
  const { serializeStatesMetadata } = await load('playground/codegenRuntime');
  const { generateComponentCode } = await load('playground/codegen');
  const { createInitialProject } = await load('playground/defaults');
  const { createCloudStackProject } = await load('library/templates/cloudStackTemplate');
  const { createExpressiveCacLogoProject } = await load('library/templates/expressiveCacLogo');
  const { createPullCordLanternProject } = await load('library/templates/lanternTemplate');
  const roundTrip = value => JSON.parse(JSON.stringify(value));
  const state = id => ({ id, name: id, root: {}, layers: {}, interactions: [] });
  const transition = createDefaultTransition({ delayMs: 65, layerTiming: {
    group: { stagger: { intervalMs: 8, order: 'reverse' }, opacity: { durationMs: 70 } },
  } });
  const edge = (sourceVariantId, dest, action = 'change-to') => ({
    id: sourceVariantId + '-' + (dest ?? action), sourceVariantId, target: { kind: 'component' },
    trigger: 'on-click', action, transition, ...(dest ? { destinationStateId: dest } : {}),
  });
  const legacy = { ...createInitialProject(), schemaVersion: 2, motionEngine: 'animejs',
    states: ['Default', 'Hover', 'Pressed', 'Focused', 'Active', 'A', 'B', 'C'].map(state) };
  let p = g.migrateGraph(legacy);
  for (const pair of [['Default','Hover'], ['Hover','Pressed'], ['Default','Pressed'], ['Default','Focused'],
    ['Hover','Active'], ['Pressed','Active'], ['Hover','Default'], ['A','B'], ['B','C'], ['C','A']]) {
    p = g.addConnection(p, edge(...pair));
  }
  assert.deepEqual(g.outgoing(p.interactionGraph, 'Default').map(c => g.destination(p,c).id), ['Hover','Pressed','Focused']);
  assert.equal(g.incoming(p.interactionGraph, 'Active').length, 2);
  assert.equal(g.validateGraph(p.states, p.interactionGraph).info.length, 3);
  p = g.updateConnection(p, 'Default-Hover', { transition: { ...transition, delayMs: 20 } });
  assert.equal(p.interactionGraph.connections[1].transition.delayMs, 65);
  const changed = g.updateConnection(p, 'Default-Hover', { action: 'back' });
  assert.equal(changed.interactionGraph.connections[0].destinationStateId, undefined);
  const added = g.addVariant(p, { id: 'new', name: 'New', root: {}, layers: {} });
  assert.equal(g.outgoing(added.interactionGraph, 'new').length, 0);
  assert.deepEqual(added.interactionGraph.positions.new, { x: 2560, y: 0 });
  assert.equal(g.removeConnection(p, 'A-B').interactionGraph.connections.length, 9);
  const actions = ['back','play-pause','open-link'];
  legacy.states[0].interactions = actions.map(action => ({
    id: action, action, trigger: 'on-click', transition, url: 'https://example.com',
  }));
  const migrated = g.migrateGraph(legacy);
  assert.deepEqual(JSON.parse(serializeStatesMetadata(migrated))[0].interactions.map(r => r.action), actions);
  assert.equal(g.incoming(migrated.interactionGraph, 'Default').length, 0);
  assert.equal(serializeStatesMetadata(migrated), serializeStatesMetadata(legacy));
  p = g.setStartingVariant(p, 'Active');
  assert.equal(p.motionEngine, 'animejs');
  assert.match(generateComponentCode(p, 'tsx').code, /useGraphPlayback\(states, "Active",/);
  assert.throws(() => g.deleteVariant(p, 'Active'));
  const selection = { type: 'none' };
  const before = h.pushHistoryEntry(h.createEmptyHistory(), p, selection, 'Delete');
  const deleted = g.deleteVariant(p, 'Hover');
  assert.equal(deleted.interactionGraph.connections.length, 6);
  assert.ok(!('Hover' in deleted.interactionGraph.positions));
  const undo = h.undoHistoryStep(before, deleted, selection);
  assert.deepEqual(undo.project, roundTrip(p));
  assert.deepEqual(h.redoHistoryStep(undo.stack, undo.project, selection).project, roundTrip(deleted));

  const originalEdge = g.setStartingVariant(p, 'Default');
  const moved = g.moveVariant(added, 'new', { x: 320, y: 300 });
  assert.deepEqual(moved.states, added.states);
  assert.deepEqual(moved.interactionGraph.connections, added.interactionGraph.connections);
  assert.deepEqual(moved.interactionGraph.positions.new, { x: 320, y: 300 });
  assert.deepEqual(added.interactionGraph.positions.new, { x: 2560, y: 0 });
  const history = h.pushHistoryEntry(h.createEmptyHistory(), originalEdge, selection, 'Edit connection');
  const restoredEdge = h.undoHistoryStep(history, changed, selection);
  assert.deepEqual(restoredEdge.project, roundTrip(originalEdge));
  assert.deepEqual(h.redoHistoryStep(restoredEdge.stack, restoredEdge.project, selection).project, roundTrip(changed));

  // INT-01C. Suggestions use document order and never add active rules by themselves.
  const bounce = { ...transition, easing: 'bouncy', spring: { stiffness: 600, damping: 15, mass: 1 } };
  const seed = { ...edge('First', 'Second'), trigger: 'while-hovering', transition: bounce };
  const source = { ...legacy, states: ['First','Second','Third'].map(state) };
  source.states[0].isBase = true;
  source.states[0].layers.path = { pathGeometry: { subpaths: [] } };
  const empty = g.migrateGraph(source);
  assert.equal(g.newInteraction(g.projectInteractions(empty), 'Second', 'standard').trigger, 'on-click');
  let configured = g.addConnection(empty, seed);
  configured = g.moveVariant(configured, 'First', { x: 1200, y: 0 });
  for (const key of ['Second','Third']) {
    const draft = g.newInteraction(g.projectInteractions(configured), key, 'draft', 'First');
    assert.equal(draft.suggestedTrigger, 'while-hovering');
    assert.equal(draft.trigger, 'none');
    assert.equal(draft.destinationStateId, 'First');
    assert.deepEqual(draft.transition, bounce);
    const projected = g.replaceOutgoing(configured,key,[draft]);
    const reloaded = g.migrateGraph(roundTrip(projected));
    assert.equal(JSON.parse(serializeStatesMetadata(reloaded)).find(s=>s.id===key).interactions.length,0);
    assert.equal(g.outgoing(reloaded.interactionGraph,key)[0].suggestedTrigger,'while-hovering');
    draft.transition.spring.mass = 8;
    assert.equal(configured.interactionGraph.connections[0].transition.spring.mass,1);
  }
  const previous = g.addConnection(configured, { ...edge('Second',undefined,'back'), trigger:'on-drag', dragAxis:'vertical' });
  const drawn = g.newInteraction(g.projectInteractions(previous), 'Third','new','Second');
  assert.equal(drawn.action,'change-to');
  assert.equal(drawn.destinationStateId,'Second');
  assert.equal(drawn.suggestedTrigger,'on-drag');
  assert.equal(drawn.dragAxis,'vertical');
  for (const action of actions) configured = g.addConnection(configured,{
    ...edge('First', undefined, action), ...(action === 'open-link' && {url:'https://example.com'}),
  });
  configured = g.addConnection(configured, { ...edge('First','First'), trigger:'after-delay', delayMs:222 });
  configured = g.addConnection(configured, { ...edge('First','Third'), trigger:'none' });
  configured = g.addConnection(configured, { ...edge('Third','First'), trigger:'mouse-leave' });
  for (const engine of ['css','animejs','framer-motion']) {
    const original = { ...configured, motionEngine:engine };
    const blank = g.duplicateVariant(original,'First','blank','Blank');
    assert.deepEqual(g.outgoing(blank.interactionGraph,'blank'),[]);
    let n = 0;
    const copy = g.duplicateVariant(original,'First','copy','Copy',()=> 'copy-'+ ++n);
    assert.equal(copy.motionEngine,engine);
    assert.equal(copy.interactionGraph.startingVariantId,'First');
    assert.deepEqual(copy.states.at(-1).layers.path.pathGeometry,source.states[0].layers.path.pathGeometry);
    const copies = g.outgoing(copy.interactionGraph,'copy');
    assert.equal(copies.length,5);
    assert.deepEqual(copies.map(c=>c.action),['change-to', ...actions,'change-to']);
    assert.equal(copies[0].destinationStateId,'Second');
    assert.equal(copies.at(-1).destinationStateId,'copy');
    assert.equal(copies.at(-1).delayMs,222);
    assert.equal(copies[3].url,'https://example.com');
    assert.equal(g.incoming(copy.interactionGraph,'copy').length,1);
    assert.equal(g.newInteraction(g.projectInteractions(copy),'Second','draft').suggestedTrigger,'while-hovering');
    assert.deepEqual(copies[0].transition, bounce);
    assert.notEqual(copies[0].transition.spring,copy.interactionGraph.connections[0].transition.spring);
    assert.notEqual(copies[0].transition.layerTiming.group.opacity,copy.interactionGraph.connections[0].transition.layerTiming.group.opacity);
    const changedCopy = g.updateConnection(copy, copies[0].id,{trigger:'mouse-down'});
    assert.equal(changedCopy.interactionGraph.connections[0].trigger,'while-hovering');
    const stack = h.pushHistoryEntry(h.createEmptyHistory(),original,selection,'Duplicate');
    const back = h.undoHistoryStep(stack,copy,selection);
    assert.deepEqual(back.project,roundTrip(original));
    assert.deepEqual(h.redoHistoryStep(back.stack,back.project,selection).project,roundTrip(copy));
  }
  console.log('INT-01C model passed: suggestions, priority, self-links, actions, independent copies, history, engines');

  const single = createInitialProject();
  const inferred = { ...single, states: ['Default','Hover','Selected'].map(id => ({ ...state(id), interactions: undefined })) };
  inferred.states[1].exitDelayMs = 150;
  assert.equal(g.outgoing(g.migrateGraph(inferred).interactionGraph, 'Hover').find(c => c.trigger === 'mouse-leave').transition.delayMs, 150);
  for (const engine of ['css','animejs','framer-motion']) {
    for (const raw of [single, createCloudStackProject(engine), createExpressiveCacLogoProject(engine), createPullCordLanternProject(engine)]) {
      const original = JSON.stringify(raw);
      const doc = g.migrateGraph(raw);
      assert.equal(doc.motionEngine, raw.motionEngine);
      assert.equal(serializeStatesMetadata(doc), serializeStatesMetadata(raw));
      assert.deepEqual(doc.layers, raw.layers);
      assert.ok(doc.states.every(s => !('interactions' in s)));
      assert.equal(JSON.stringify(raw), original);
      assert.deepEqual(g.migrateGraph(roundTrip(doc)), roundTrip(doc));
      const saved = storage.normalizeProject(roundTrip(raw));
      assert.deepEqual(saved.interactionGraph, roundTrip(doc.interactionGraph));
      assert.deepEqual(roundTrip(storage.normalizeProject(roundTrip(saved))), roundTrip(saved));
    }
  }
  const rich = createExpressiveCacLogoProject();
  const path = rich.layers.find(l => l.kind === 'path');
  const font = { family: 'Local', style: 'normal', weight: 400, localAsset: { id: 'a'.repeat(32), format: 'ttf' } };
  const runs = [{ id: 'run', start: 0, end: 1, style: { size: 32 } }];
  rich.layers.push({ id: 'text', kind: 'text', text: 'CAC', name: 'Label', font, runs });
  rich.states[1].layers.text = { textAxes: { wght: 525 }, textRuns: runs };
  rich.states[1].layers[path.id] = { ...rich.states[1].layers[path.id], strokeTrimEnd: 0.75 };
  const restored = storage.normalizeProject(roundTrip(rich));
  assert.deepEqual(restored.layers.at(-1).font.localAsset, font.localAsset);
  assert.deepEqual(roundTrip(restored.states[1].layers.text), rich.states[1].layers.text);
  assert.equal(restored.states[1].layers[path.id].strokeTrimEnd, 0.75);
  for (const corrupt of [
    d => d.states.push(d.states[0]), d => d.interactionGraph.connections.push(d.interactionGraph.connections[0]),
    d => d.interactionGraph.startingVariantId = 'missing', (_,c) => c.action = 'bad',
    (_,c) => c.sourceVariantId = 'missing', (_,c) => c.destinationStateId = 'missing',
    (_,c) => c.transition.durationMs = -1, (_,c) => c.target.kind = 'word',
    (_,c) => c.transition.layerTiming.group.opacity.delayMs = -1, d => d.schemaVersion = 4,
  ]) {
    const bad = roundTrip(p);
    corrupt(bad, bad.interactionGraph.connections[0]);
    assert.equal(storage.normalizeProject(bad), null);
  }
  const broken = roundTrip(legacy);
  broken.states[0].interactions[0].transition.delayMs = -1;
  const key = 'cac.saved-components.v1';
  const data = new Map([[key, JSON.stringify([{ id: 'broken', project: broken }])]]);
  globalThis.window = { localStorage: { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v) } };
  const original = data.get(key);
  assert.equal(storage.persistActiveComponent('broken', p, 0).status, 'error');
  assert.equal(data.get(key), original);
  assert.equal(storage.persistActiveComponent('ok', p, 2).status, 'saved');
  assert.deepEqual(storage.loadSavedComponent('ok').project.interactionGraph, roundTrip(p.interactionGraph));
  assert.deepEqual(JSON.parse(data.get(key))[1].project, broken);
  console.log('INT-01A A–I passed including migration, Library, history, validation and failed-save recovery');
} finally {
  await server.close();
}
