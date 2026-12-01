import assert from 'node:assert/strict';
import path from 'node:path';
import { createElement, Fragment } from 'react';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as MotionReact from 'motion/react';
import * as AnimeJs from 'animejs';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { createServer } from 'vite';

function checkStrictTsx(source, fileName = 'GeneratedCheck.tsx') {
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
    path.resolve(f) === absName ? ts.createSourceFile(absName, source, langVersion) : origGetSourceFile(f, langVersion, onError, shouldCreate);
  const program = ts.createProgram([absName], options, host);
  return ts.getPreEmitDiagnostics(program, program.getSourceFile(absName)).map(d =>
    ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  );
}

const modules = new Map();
const server = await createServer({
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
  plugins: [{
    name: 'generated-components-under-test',
    resolveId: id => modules.has(id) ? id : null,
    load: id => modules.get(id),
  }],
});

try {
  const { createInitialProject, createTiltCardFixture } = await server.ssrLoadModule('/src/playground/defaults.ts');
  const { generateComponentCode, generateSvgLayerModule } = await server.ssrLoadModule('/src/playground/codegen.ts');
  const { SUPPORTED_MOTION_ENGINES, ENGINE_REGISTRY } = await server.ssrLoadModule('/src/playground/engines.ts');
  const { validateStateName } = await server.ssrLoadModule('/src/playground/types.ts');
  const { createStarterZip } = await server.ssrLoadModule('/src/playground/starterZip.ts');
  const { compilePreviewModule } = await server.ssrLoadModule('/src/preview/compile.ts');
  const blank = createInitialProject();
  assert.equal(blank.layers.length, 0);
  assert.equal(blank.states.length, 1);
  assert.equal(blank.states[0].isBase, true);
  assert.equal(blank.states[0].name, 'Default');
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const emptyExport = generateComponentCode({ ...blank, motionEngine: engine }, 'tsx');
    const diags = checkStrictTsx(emptyExport.code, `Empty-${engine}.tsx`);
    assert.deepEqual(diags, [], `Strict tsc errors on empty board (${engine}): ${diags.join('; ')}`);
  }

  const project = createTiltCardFixture();
  project.fileName = 'App';
  const imported = {
    ...project.layers[1], id: 'gradient', name: 'Icon',
    graphic: {
      ...project.layers[1].graphic, preserveColors: true, nodes: [
        { tag: 'defs', attrs: {}, children: [
          { tag: 'linearGradient', attrs: { id: 'paint' }, children: [] },
        ] },
        { tag: 'rect', attrs: { fill: 'url(#paint)', 'aria-label': 'A "quoted" shape' }, children: [] },
      ],
    },
  };
  project.layers.push(imported);
  project.layers.push({ ...imported, id: 'hidden', visible: false, name: 'Hidden' });
  project.states.push({ id: 'custom', name: 'Custom', root: { x: 11, y: 18 }, layers: {} });

  const artifact = generateComponentCode(project, 'tsx');
  modules.set('virtual:exported.tsx', artifact.code);
  const { App } = await server.ssrLoadModule('virtual:exported.tsx');
  const render = state => renderToStaticMarkup(createElement(App, { stateOverride: state }));
  assert.match(render('Hover'), /rotate\(30deg\) scale\(1.05\)/);
  assert.match(render('Selected'), /rgba\(171, 207, 171, 1\)/);
  assert.match(render('custom'), /translate\(11px, -18px\)/);
  assert.match(render('Default'), /rgba\(255, 250, 241, 1\)/);
  const pair = renderToStaticMarkup(createElement(Fragment, null, createElement(App), createElement(App)));
  const ids = [...pair.matchAll(/<linearGradient id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1]);
  for (const id of ids) assert.ok(pair.includes('url(#' + id + ')'));

  modules.set('virtual:icons.tsx', generateSvgLayerModule(project.layers.filter(layer => layer.visible), 'tsx'));
  const icons = await server.ssrLoadModule('virtual:icons.tsx');
  assert.equal(typeof icons.Icon, 'function');
  assert.equal(typeof icons.Icon2, 'function');

  // Read the stored ZIP entries emitted by CAC, including their actual file bytes.
  const archive = Buffer.from(createStarterZip(artifact, 'tsx'));
  const entries = new Map();
  for (let offset = 0; archive.readUInt32LE(offset) === 0x04034b50;) {
    const size = archive.readUInt32LE(offset + 18);
    const nameLength = archive.readUInt16LE(offset + 26);
    const extraLength = archive.readUInt16LE(offset + 28);
    const name = archive.toString('utf8', offset + 30, offset + 30 + nameLength);
    const data = offset + 30 + nameLength + extraLength;
    assert.ok(!entries.has(name), 'Duplicate ZIP path ' + name);
    entries.set(name, archive.toString('utf8', data, data + size));
    offset = data + size;
  }
  assert.equal(entries.get('src/components/App.tsx'), artifact.code);
  assert.match(entries.get('src/main.tsx'), /import \{ App as ExportedComponent \}/);
  assert.match(entries.get('vite.config.ts'), /jsx: 'automatic'/);
  const deps = {
    react: React,
    'react/jsx-runtime': jsxRuntime,
    'motion/react': MotionReact,
    'framer-motion': MotionReact,
    animejs: AnimeJs,
  };
  // Verify all 3 animation engines (Framer Motion, Anime.js, CSS) for strict TSX, SSR parity, ZIP deps, and runtime isolation.
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const engineProject = { ...project, motionEngine: engine };
    for (const fileName of ['App', 'Object']) {
      const sample = generateComponentCode({ ...engineProject, fileName }, 'tsx');
      const diagnostics = checkStrictTsx(sample.code, `${engine}-${fileName}.tsx`);
      assert.deepEqual(diagnostics, [], `Strict tsc errors (${engine}/${fileName}): ${diagnostics.join('; ')}`);
      const js = compilePreviewModule(sample);
      const { loadComponent } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
      const Component = loadComponent(id => deps[id]);
      const markup = renderToStaticMarkup(createElement(Component, { stateOverride: 'Selected' }));
      assert.ok(markup.includes('rgba(171, 207, 171, 1)'), `${engine}/${fileName} Selected color missing`);
    }
    const zipBuf = Buffer.from(createStarterZip(generateComponentCode(engineProject, 'tsx'), 'tsx'));
    let pkgRaw = '';
    for (let offset = 0; zipBuf.readUInt32LE(offset) === 0x04034b50;) {
      const size = zipBuf.readUInt32LE(offset + 18);
      const nameLength = zipBuf.readUInt16LE(offset + 26);
      const extraLength = zipBuf.readUInt16LE(offset + 28);
      const name = zipBuf.toString('utf8', offset + 30, offset + 30 + nameLength);
      const data = offset + 30 + nameLength + extraLength;
      if (name === 'package.json') pkgRaw = zipBuf.toString('utf8', data, data + size);
      offset = data + size;
    }
    const pkg = JSON.parse(pkgRaw);
    assert.equal(Boolean(pkg.dependencies.motion), engine === 'framer-motion');
    assert.equal(Boolean(pkg.dependencies.animejs), engine === 'animejs');
  }

  // Verify Batch 5 centralized engine registry hides unsupported future targets.
  assert.deepEqual(
    SUPPORTED_MOTION_ENGINES.map(e => e.id),
    ['framer-motion', 'animejs', 'css'],
  );
  assert.equal(
    ENGINE_REGISTRY.filter(e => !e.supported).every(e => ['gsap', 'lottie', 'threejs'].includes(e.id)),
    true,
  );

  // Verify Batch 5 validateStateName + renamed base/variant states compile & execute safely across all 3 engines.
  const tilt = createTiltCardFixture();
  assert.equal(validateStateName(tilt.states, tilt.states[0].id, '   ').ok, false);
  assert.equal(validateStateName(tilt.states, tilt.states[0].id, 'hover').ok, false);
  assert.equal(validateStateName(tilt.states, tilt.states[0].id, '  Collapsed  ').name, 'Collapsed');
  const renamedStatesProject = {
    ...tilt,
    states: tilt.states.map((st, idx) =>
      idx === 0
        ? { ...st, name: 'Base (v2) / Rest' }
        : idx === 1
          ? { ...st, name: 'Hover 100% Raised!' }
          : { ...st, name: 'Picked "Selected"' },
    ),
  };
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const exportedRenamed = generateComponentCode({ ...renamedStatesProject, motionEngine: engine }, 'tsx');
    const diags = checkStrictTsx(exportedRenamed.code, `RenamedStates-${engine}.tsx`);
    assert.deepEqual(diags, [], `Strict tsc errors on renamed states (${engine}): ${diags.join('; ')}`);
    const js = compilePreviewModule(exportedRenamed);
    const { loadComponent } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
    const Component = loadComponent(id => deps[id]);
    const baseMarkup = renderToStaticMarkup(createElement(Component, { stateOverride: 'Base (v2) / Rest' }));
    assert.ok(baseMarkup.includes('rgba(255, 250, 241, 1)'), `${engine} renamed base state color missing`);
    const pickedMarkup = renderToStaticMarkup(createElement(Component, { stateOverride: 'Picked "Selected"' }));
    assert.ok(pickedMarkup.includes('rgba(171, 207, 171, 1)'), `${engine} renamed selected state color missing`);
  }
  console.log('Passed: Framer Motion, Anime.js & CSS TSX/ZIP parity, strict tsc, states, SVG IDs, engine registry, state rename metadata & isolation.');
} finally {
  await server.close();
}
