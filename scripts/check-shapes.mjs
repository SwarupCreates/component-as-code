import assert from 'node:assert/strict';
import path from 'node:path';
import ts from 'typescript';
import { createServer } from 'vite';

function checkStrictTsx(source, fileName = 'GeneratedShapeCheck.tsx') {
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
  host.getSourceFile = (f, langVersion, onError, shouldCreate) =>
    path.resolve(f) === absName
      ? ts.createSourceFile(absName, source, langVersion)
      : origGetSourceFile(f, langVersion, onError, shouldCreate);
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
  const shapesMod = await server.ssrLoadModule('/src/playground/shapes.ts');
  const codegenMod = await server.ssrLoadModule('/src/playground/codegen.ts');
  const defaultsMod = await server.ssrLoadModule('/src/playground/defaults.ts');
  const compileMod = await server.ssrLoadModule('/src/preview/compile.ts');
  const zipMod = await server.ssrLoadModule('/src/playground/starterZip.ts');

  const {
    SHAPE_DEFINITIONS,
    buildShapePreviewSvg,
    buildShapeSvgPath,
    getShapeDefinition,
    isBoxShape,
    resolveShapeLayerProps,
    resolveShapeType,
    samePathTopology,
  } = shapesMod;
  const { generateComponentCode } = codegenMod;
  const { createInitialProject } = defaultsMod;
  const { compilePreviewModule } = compileMod;
  const { createStarterZip } = zipMod;

  // 1. Validate all 27 registered shape definitions, capability flags, and SVG paths.
  assert.equal(SHAPE_DEFINITIONS.length, 27);
  for (const def of SHAPE_DEFINITIONS) {
    const preview = buildShapePreviewSvg(def);
    assert.ok(preview.d.length > 4, `Empty preview path for ${def.type}`);
    const geom = buildShapeSvgPath(def.type, def.defaultProps);
    assert.ok(geom.d.length > 4, `Empty stage path for ${def.type}`);
    assert.ok(geom.viewBox.startsWith('0 0 '), `Invalid viewBox for ${def.type}: ${geom.viewBox}`);
    if (def.isOpenPath) {
      assert.equal(def.editable.fill, false, `${def.type} open path must not expose solid fill`);
    }
    if (def.type === 'circle' || def.type === 'ellipse' || def.type === 'pill' || def.type === 'star-5') {
      assert.equal(def.editable.cornerRadius, false, `${def.type} must not expose cornerRadius`);
    }
  }

  // 2. Legacy flat rectangle layer compatibility without shapeType field.
  const legacyLayer = { id: 'layer-legacy', name: 'Card', kind: 'shape', visible: true };
  assert.equal(resolveShapeType(legacyLayer), 'rectangle');
  assert.equal(isBoxShape(resolveShapeType(legacyLayer)), true);

  // 3. Cross-engine strict TSX & JSX export + preview compilation + ZIP check across varied shapes.
  const testProject = createInitialProject();
  testProject.fileName = 'MultiShapeStudy';
  const pickedShapes = [
    'rounded-rectangle',
    'circle',
    'triangle',
    'diamond',
    'pentagon',
    'star-5',
    'curved-line',
    'arc',
    'arrow',
    'ring',
    'cross',
  ];

  pickedShapes.forEach((shapeType, i) => {
    const def = getShapeDefinition(shapeType);
    const id = `shape-${i}`;
    testProject.layers.push({
      id,
      name: `${def.layerBaseName} ${i + 1}`,
      kind: 'shape',
      shapeType,
      visible: true,
    });
    testProject.states[0].layers[id] = {
      ...def.defaultProps,
      x: (i % 4) * 20 - 30,
      y: Math.floor(i / 4) * 20 - 20,
    };
  });

  // Add second state with geometric & color overrides.
  testProject.states.push({
    id: 'state-hover',
    name: 'Hover',
    entryDelayMs: 0,
    exitDelayMs: 0,
    interactions: [],
    root: { scale: 1.04 },
    layers: {
      'shape-5': { innerRadius: 62, fill: '#2563eb' },
      'shape-7': { arcSweep: 300, stroke: '#0f766e' },
      'shape-9': { ringThickness: 55, fill: '#7c3aed' },
    },
  });

  // Ensure resolveShapeLayerProps applies defaults + state overrides accurately.
  const starHover = resolveShapeLayerProps(testProject.states, 1, testProject.layers[5]);
  assert.equal(starHover.points, 5);
  assert.equal(starHover.innerRadius, 62);
  assert.equal(starHover.fill, '#2563eb');

  // Topology helper distinguishes equal vs altered polygon vertex count.
  const p5 = buildShapeSvgPath('pentagon', { ...getShapeDefinition('pentagon').defaultProps, sides: 5 }).d;
  const p5Large = buildShapeSvgPath('pentagon', { ...getShapeDefinition('pentagon').defaultProps, sides: 5, width: 200 }).d;
  const p6 = buildShapeSvgPath('pentagon', { ...getShapeDefinition('pentagon').defaultProps, sides: 6 }).d;
  assert.equal(samePathTopology(p5, p5Large), true);
  assert.equal(samePathTopology(p5, p6), false);

  // Build strict TSX & JSX across every supported engine.
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const sized = { ...testProject, motionEngine: engine };
    const tsx = generateComponentCode(sized, 'tsx');
    const diags = checkStrictTsx(tsx.code, `Multi-${engine}.tsx`);
    assert.deepEqual(diags, [], `Strict tsc errors (${engine}): ${diags.join('; ')}`);

    const jsx = generateComponentCode(sized, 'jsx');
    const compiled = compilePreviewModule({ code: jsx.code, componentName: jsx.componentName });
    assert.ok(compiled.length > 200, `Preview module empty for ${engine}`);

    const zip = createStarterZip(tsx, 'tsx');
    assert.ok(zip.byteLength > 1000, `Starter ZIP empty for ${engine}`);
  }

  console.log('Passed: Batch 1 all 27 shapes, geometry, legacy compatibility, strict tsc, preview compile & ZIP across 3 engines.');
} finally {
  await server.close();
}
