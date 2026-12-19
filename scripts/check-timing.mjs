import assert from 'node:assert/strict';
import path from 'node:path';
import ts from 'typescript';
import { createServer } from 'vite';

function checkStrictTsx(source, fileName = 'TimingCheck.tsx') {
  const options = {
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    skipLibCheck: true,
    noEmit: true,
  };
  const host = ts.createCompilerHost(options, true);
  const origGetSourceFile = host.getSourceFile.bind(host);
  const absName = path.resolve(process.cwd(), 'src', '__virtual__', fileName);
  host.fileExists = f => path.resolve(f) === absName || ts.sys.fileExists(f);
  host.readFile = f => (path.resolve(f) === absName ? source : ts.sys.readFile(f));
  host.getSourceFile = (f, langVersion) =>
    path.resolve(f) === absName ? ts.createSourceFile(absName, source, langVersion) : origGetSourceFile(f, langVersion);
  const program = ts.createProgram([absName], options, host);
  return ts.getPreEmitDiagnostics(program, program.getSourceFile(absName)).map(d =>
    ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  );
}

const server = await createServer({
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
});

try {
  const {
    createDefaultTransition,
    migrateLegacyStateDelays,
    resolveInteractionDelayMs,
    transitionSummary,
    SPRING_PRESETS,
  } = await server.ssrLoadModule('/src/playground/motionMath.ts');
  for (const easing of ['quick', 'gentle', 'bouncy', 'slow']) {
    assert.deepEqual(createDefaultTransition({ easing }).spring, SPRING_PRESETS[easing]);
  }
  const authored = { stiffness: 163, damping: 11, mass: 2 };
  assert.deepEqual(createDefaultTransition({ easing: 'gentle', spring: authored }).spring, authored);
  const { serializeStatesMetadata } = await server.ssrLoadModule('/src/playground/codegenRuntime.ts');
  const { resolveLayerTimings } = await server.ssrLoadModule('/src/playground/layerTiming.ts');
  const { generateComponentCode } = await server.ssrLoadModule('/src/playground/codegen.ts');
  const { createShapeDefaults, createInitialProject } = await server.ssrLoadModule('/src/playground/defaults.ts');
  const { hasProjectProgress } = await server.ssrLoadModule('/src/playground/storage.ts');

  // 1. Legacy state-level entry/exit delay migration is lossless and idempotent.
  const legacyStates = [
    {
      id: 'state-default',
      name: 'Default',
      isBase: true,
      entryDelayMs: 40,
      exitDelayMs: 200,
      interactions: [
        {
          id: 'int-hover',
          trigger: 'while-hovering',
          action: 'change-to',
          destinationStateId: 'state-hover',
          transition: createDefaultTransition({ durationMs: 280 }),
        },
        {
          id: 'int-click',
          trigger: 'on-click',
          action: 'change-to',
          destinationStateId: 'state-selected',
          transition: createDefaultTransition({ durationMs: 320 }),
        },
      ],
      root: { x: 0, y: 0, rotation: 0, scale: 1 },
      layers: {},
    },
    {
      id: 'state-hover',
      name: 'Hover',
      entryDelayMs: 110,
      exitDelayMs: 180,
      interactions: [],
      root: { rotation: 24 },
      layers: {},
    },
    {
      id: 'state-selected',
      name: 'Selected',
      entryDelayMs: 90,
      exitDelayMs: 60,
      interactions: [
        {
          id: 'int-after',
          trigger: 'after-delay',
          delayMs: 500,
          action: 'change-to',
          destinationStateId: 'state-default',
          transition: createDefaultTransition({ durationMs: 250 }),
        },
        {
          id: 'int-back',
          trigger: 'on-click',
          action: 'back',
          transition: createDefaultTransition({ durationMs: 250 }),
        },
      ],
      root: { rotation: -20 },
      layers: {},
    },
  ];

  const migrated = migrateLegacyStateDelays(legacyStates);
  for (const st of migrated) {
    assert.equal('entryDelayMs' in st, false, `Legacy entryDelayMs leaked on ${st.id}`);
    assert.equal('exitDelayMs' in st, false, `Legacy exitDelayMs leaked on ${st.id}`);
  }

  const def = migrated[0];
  const hover = migrated[1];
  const sel = migrated[2];

  // Temp trigger (while-hovering) skips source exitDelayMs and preserves dest entryDelayMs = 110.
  assert.equal(def.interactions.find(i => i.id === 'int-hover').transition.delayMs, 110);
  // Standard click preserves source exitDelayMs (200) + dest entryDelayMs (90) = 290.
  assert.equal(def.interactions.find(i => i.id === 'int-click').transition.delayMs, 290);
  // Materialized mouse-leave reverse rule on Hover preserves Hover.exitDelayMs (180) + Default.entryDelayMs (40) = 220.
  const migratedLeave = hover.interactions.find(i => i.trigger === 'mouse-leave');
  assert.ok(migratedLeave, 'Expected materialized mouse-leave reverse interaction when legacy hover exit delay > 0');
  assert.equal(migratedLeave.destinationStateId, 'state-default');
  assert.equal(migratedLeave.transition.delayMs, 220);

  // after-delay combines 500 + Selected.exitDelayMs (60) + Default.entryDelayMs (40) = 600 and zeros transition.delayMs.
  const migratedAfter = sel.interactions.find(i => i.id === 'int-after');
  assert.equal(migratedAfter.delayMs, 600);
  assert.equal(migratedAfter.transition.delayMs, 0);
  assert.equal(resolveInteractionDelayMs(migratedAfter), 600);
  // back preserves source exitDelayMs (60).
  assert.equal(sel.interactions.find(i => i.id === 'int-back').transition.delayMs, 60);

  // Running migration a second time is strictly idempotent.
  const migratedAgain = migrateLegacyStateDelays(migrated);
  assert.deepEqual(migratedAgain, migrated);

  // Explicit mouse-leave must NOT be duplicated during migration.
  const explicitReverseLegacy = [
    {
      id: 's1',
      name: 'Default',
      isBase: true,
      entryDelayMs: 50,
      exitDelayMs: 0,
      interactions: [
        {
          id: 'i1',
          trigger: 'while-hovering',
          action: 'change-to',
          destinationStateId: 's2',
          transition: createDefaultTransition(),
        },
      ],
      root: {},
      layers: {},
    },
    {
      id: 's2',
      name: 'Hover',
      entryDelayMs: 100,
      exitDelayMs: 150,
      interactions: [
        {
          id: 'i2',
          trigger: 'mouse-leave',
          action: 'change-to',
          destinationStateId: 's1',
          transition: createDefaultTransition(),
        },
      ],
      root: {},
      layers: {},
    },
  ];
  const migratedExplicit = migrateLegacyStateDelays(explicitReverseLegacy);
  assert.equal(migratedExplicit[1].interactions.length, 1);
  assert.equal(migratedExplicit[1].interactions[0].transition.delayMs, 200);

  // 2. Defaults & storage progress helper have zero deprecated delay fields.
  const blank = createInitialProject();
  assert.equal('entryDelayMs' in blank.states[0], false);
  assert.equal('exitDelayMs' in blank.states[0], false);
  assert.equal(hasProjectProgress(blank), false);

  // 3. Independent forward (100ms) and reverse (200ms) delays across TSX/JSX and all 3 motion engines.
  const shape = createShapeDefaults();
  const project = {
    fileName: 'DelayedButton',
    motionEngine: 'framer-motion',
    layers: [
      {
        id: 'layer-card',
        name: 'Card',
        kind: 'shape',
        shapeType: 'rounded-rect',
        visible: true,
        defaults: shape,
      },
    ],
    states: [
      {
        id: 'state-default',
        name: 'Default',
        isBase: true,
        interactions: [
          {
            id: 'forward',
            trigger: 'mouse-enter',
            action: 'change-to',
            destinationStateId: 'state-hover',
            transition: createDefaultTransition({ durationMs: 240, delayMs: 100 }),
          },
          {
            id: 'after',
            trigger: 'after-delay',
            delayMs: 450,
            action: 'change-to',
            destinationStateId: 'state-hover',
            transition: createDefaultTransition({ durationMs: 240, delayMs: 999 }),
          },
        ],
        root: { x: 0, y: 0, rotation: 0, scale: 1 },
        layers: {},
      },
      {
        id: 'state-hover',
        name: 'Hover',
        interactions: [
          {
            id: 'reverse',
            trigger: 'mouse-leave',
            action: 'change-to',
            destinationStateId: 'state-default',
            transition: createDefaultTransition({ durationMs: 240, delayMs: 200 }),
          },
        ],
        root: { rotation: 22 },
        layers: {},
      },
    ],
  };

  assert.match(transitionSummary(project.states[0].interactions[0], project.states), /100ms/);
  assert.match(transitionSummary(project.states[1].interactions[0], project.states), /200ms/);

  const meta = JSON.parse(serializeStatesMetadata(project));
  assert.equal('entryDelayMs' in meta[0], false);
  assert.equal('exitDelayMs' in meta[0], false);
  assert.equal(meta[0].interactions[0].transition.delayMs, 100);
  assert.equal(meta[0].interactions[1].delayMs, 450);
  assert.equal(meta[0].interactions[1].transition.delayMs, undefined);
  assert.equal(meta[1].interactions[0].transition.delayMs, 200);

  for (const engine of ['framer-motion', 'animejs', 'css']) {
    for (const format of ['tsx', 'jsx']) {
      const artifact = generateComponentCode({ ...project, motionEngine: engine }, format);
      assert.equal(artifact.code.includes('entryDelayMs'), false, `${engine}/${format} leaked entryDelayMs`);
      assert.equal(artifact.code.includes('exitDelayMs'), false, `${engine}/${format} leaked exitDelayMs`);
      assert.ok(artifact.code.includes('pendingTimerRef'), `${engine}/${format} missing pendingTimerRef`);
      if (format === 'tsx') {
        const diags = checkStrictTsx(artifact.code, `Delayed-${engine}.tsx`);
        assert.deepEqual(diags, [], `Strict tsc errors (${engine}): ${diags.join('; ')}`);
      }
    }
  }

  // Nested offsets accumulate in visible child order and reverse for a temporary interaction return.
  const timingLayers = [
    { id: 'outer', kind: 'group', name: 'Outer', visible: true, childrenIds: ['first', 'inner', 'hidden'] },
    { id: 'first', kind: 'shape', name: 'First', visible: true, parentId: 'outer' },
    { id: 'inner', kind: 'group', name: 'Inner', visible: true, parentId: 'outer', childrenIds: ['a', 'b'] },
    { id: 'a', kind: 'shape', name: 'A', visible: true, parentId: 'inner' },
    { id: 'b', kind: 'shape', name: 'B', visible: true, parentId: 'inner' },
    { id: 'hidden', kind: 'shape', name: 'Hidden', visible: false, parentId: 'outer' },
  ];
  const transition = createDefaultTransition({
    easing: 'linear',
    durationMs: 300,
    delayMs: 125,
    layerTiming: {
      outer: { stagger: { intervalMs: 80, order: 'forward' } },
      inner: { stagger: { intervalMs: 35, order: 'reverse' } },
      a: { delayMs: 10, durationMs: 240, opacity: { delayMs: 2, durationMs: 75 } },
    },
  });
  const forward = resolveLayerTimings(timingLayers, transition, 1);
  assert.equal(forward.get('a').motion.delayMs, 125);
  assert.equal(forward.get('a').motion.config.durationMs, 240);
  assert.equal(forward.get('a').opacity.delayMs, 117);
  assert.equal(forward.get('a').opacity.config.durationMs, 75);
  assert.equal(forward.get('b').motion.delayMs, 80);
  assert.equal(forward.get('b').motion.config.durationMs, 300);
  assert.equal(forward.get('hidden'), undefined);
  const reverse = resolveLayerTimings(timingLayers, transition, -1);
  assert.equal(reverse.get('a').motion.delayMs, 10);
  assert.equal(reverse.get('first').motion.delayMs, 80);
  assert.equal(reverse.get('b').motion.delayMs, 35);
  assert.equal(resolveLayerTimings(timingLayers, { ...transition, animation: 'instant' }, 1).size, 0);
  assert.equal(resolveLayerTimings(timingLayers, { ...transition, layerTiming: undefined }, 1).size, 0);

  const advanced = {
    ...project,
    layers: timingLayers,
    states: [{ ...project.states[0], interactions: [{ ...project.states[0].interactions[0], transition }] }, project.states[1]],
  };
  const serialized = JSON.parse(serializeStatesMetadata(advanced))[0].interactions[0].transition;
  assert.equal(serialized.delayMs, 125);
  assert.equal(serialized.layerTiming.forward.a.opacity.delayMs, 117);
  assert.equal(serialized.layerTiming.reverse.a.motion.delayMs, 10);
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const artifact = generateComponentCode({ ...advanced, motionEngine: engine }, 'tsx');
    assert.deepEqual(checkStrictTsx(artifact.code, 'LayerTiming-' + engine + '.tsx'), []);
  }

  console.log('Passed: legacy delays, per-layer timing and opacity inheritance, nested stagger, reverse order and three-engine codegen.');
} finally {
  await server.close();
}
