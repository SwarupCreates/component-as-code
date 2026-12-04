import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createElement, Fragment } from 'react';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as FramerMotion from 'framer-motion';
import * as MotionReact from 'motion/react';
import * as AnimeJs from 'animejs';
import { renderToStaticMarkup } from 'react-dom/server';
import { webkit } from 'playwright-core';
import ts from 'typescript';
import { createServer } from 'vite';
import { buildStarter } from './build-starter.mjs';

function checkStrictTsx(source, fileName = 'LibraryCheck.tsx') {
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
    path.resolve(f) === absName
      ? ts.createSourceFile(absName, source, langVersion)
      : origGetSourceFile(f, langVersion);
  const program = ts.createProgram([absName], options, host);
  return ts.getPreEmitDiagnostics(program, program.getSourceFile(absName)).map(d =>
    ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  );
}

async function assertMissing(relPath) {
  let exists = true;
  try {
    await access(path.resolve(process.cwd(), relPath));
  } catch {
    exists = false;
  }
  assert.equal(exists, false, `Obsolete file should be removed: ${relPath}`);
}

const server = await createServer({
  appType: 'custom',
  server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
  optimizeDeps: {
    noDiscovery: false,
    include: ['react', 'react-dom', 'react/jsx-runtime', 'motion/react', 'framer-motion', 'animejs'],
  },
  plugins: [
    {
      name: 'library-verification-harness',
      configureServer(viteServer) {
        viteServer.middlewares.use('/__fixture-library.html', async (_req, res, next) => {
          try {
            const html = await viteServer.transformIndexHtml(
              '/__fixture-library.html',
              `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Library Verification Test</title>
    <script data-cac-theme-init></script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/fixture-library-entry.tsx"></script>
  </body>
</html>`,
            );
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(html);
          } catch (err) {
            next(err);
          }
        });
      },
      resolveId(id) {
        if (id === '/fixture-library-entry.tsx') return id;
        return null;
      },
      load(id) {
        if (id === '/fixture-library-entry.tsx') {
          return `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { LazyMotion, MotionConfig, domMax } from 'motion/react';
import Library from '/src/Library.tsx';
import { LibraryPreview } from '/src/library/LibraryPreview.tsx';
import { LOCAL_LIBRARY_COMPONENTS, localLibraryRegistry } from '/src/library/registry.ts';
import { PreviewErrorBoundary } from '/src/library/PreviewBoundary.tsx';
import '/src/styles.css';
import '/src/editor.css';

declare global {
  interface Window {
    __inspectedEntries?: Array<{ id: string; name: string }>;
  }
}

window.__inspectedEntries = [];

function BrokenPreview({ fail }: { fail: boolean }) {
  if (fail) throw new Error('Simulated preview crash');
  return <span data-testid="recovered-preview">Recovered cleanly</span>;
}

function BoundaryHarness() {
  const [shouldFail, setShouldFail] = React.useState(true);
  return (
    <section>
      <button type="button" onClick={() => setShouldFail(false)}>Fix preview</button>
      <PreviewErrorBoundary componentName="BrokenWidget">
        <BrokenPreview fail={shouldFail} />
      </PreviewErrorBoundary>
    </section>
  );
}

const logo = LOCAL_LIBRARY_COMPONENTS.find(entry => entry.id === 'expressive-cac-logo')!;

createRoot(document.getElementById('root')!).render(
  <LazyMotion features={domMax} strict>
    <MotionConfig reducedMotion="user">
      <Library
        registry={localLibraryRegistry}
        onInspectComponent={entry => {
          window.__inspectedEntries?.push({ id: entry.id, name: entry.name });
        }}
      />
      <section data-testid="independent-logos" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 250px))' }}>
        <LibraryPreview entry={logo} />
        <LibraryPreview entry={logo} />
      </section>
      <BoundaryHarness />
    </MotionConfig>
  </LazyMotion>,
);
`;
        }
        return null;
      },
    },
  ],
});

let browser;
try {
  // 1. Confirm obsolete inspection modal files are deleted.
  await assertMissing('src/library/ComponentDetailModal.tsx');
  await assertMissing('src/components/CodeHighlight.tsx');
  await assertMissing('src/library/fixtures/cloudStackFixture.ts');

  // 2. Validate dual-origin Library registry, search/filter, and deep-clone isolation.
  const {
    createEditableProjectFromEntry,
    filterLibraryComponents,
    localLibraryRegistry,
  } = await server.ssrLoadModule('/src/library/registry.ts');
  const { CLOUD_STACK_LIMITATIONS } = await server.ssrLoadModule('/src/library/templates/cloudStackTemplate.ts');
  const { generateComponentCode } = await server.ssrLoadModule('/src/playground/codegen.ts');
  const { compilePreviewModule } = await server.ssrLoadModule('/src/preview/compile.ts');
  const { createStarterZip } = await server.ssrLoadModule('/src/playground/starterZip.ts');

  const all = await localLibraryRegistry.listComponents();
  assert.deepEqual(
    all.map(c => c.id),
    ['cloud-stack', 'tilt-card', 'expressive-cac-logo'],
  );

  const cloudEntry = all.find(c => c.id === 'cloud-stack');
  const tiltEntry = all.find(c => c.id === 'tilt-card');
  const logoEntry = all.find(c => c.id === 'expressive-cac-logo');
  assert.equal(cloudEntry.origin, 'handcrafted');
  assert.equal(cloudEntry.editability.level, 'partial');
  assert.ok(CLOUD_STACK_LIMITATIONS.length >= 3);
  assert.equal(tiltEntry.origin, 'playground');
  assert.equal(tiltEntry.editability.level, 'full');
  assert.equal(logoEntry.editability.level, 'full');
  assert.deepEqual(filterLibraryComponents(all, { category: 'Brand' }), [logoEntry]);

  assert.deepEqual(
    filterLibraryComponents(all, { origin: 'handcrafted' }).map(c => c.id),
    ['cloud-stack'],
  );
  assert.deepEqual(
    filterLibraryComponents(all, { origin: 'playground' }).map(c => c.id),
    ['tilt-card', 'expressive-cac-logo'],
  );
  assert.deepEqual(
    filterLibraryComponents(all, { query: 'gradients' }).map(c => c.id),
    ['cloud-stack'],
  );
  assert.deepEqual(
    filterLibraryComponents(all, { query: 'tilt' }).map(c => c.id),
    ['tilt-card'],
  );
  assert.deepEqual(filterLibraryComponents(all, { category: 'Toggles' }), []);

  // Mutating an editable copy returned from registry must never mutate subsequent copies.
  const cloudCopyA = createEditableProjectFromEntry(cloudEntry);
  cloudCopyA.fileName = 'MutatedCloudName';
  cloudCopyA.layers[0].name = 'MutatedLayerName';
  cloudCopyA.states[0].name = 'MutatedStateName';
  const cloudCopyB = createEditableProjectFromEntry(cloudEntry);
  assert.equal(cloudCopyB.fileName, 'CloudStack');
  assert.deepEqual(
    cloudCopyB.layers.filter(layer => !layer.parentId).map(layer => layer.name),
    ['Collapsed artwork', 'Expanded artwork'],
  );
  assert.deepEqual(
    cloudCopyB.states.map(s => s.name),
    ['Collapsed', 'Expanded'],
  );
  const collapsedState = cloudCopyB.states[0];
  const expandedState = cloudCopyB.states[1];
  const hoverRule = collapsedState.interactions?.find(r => r.trigger === 'while-hovering');
  const clickOpenRule = collapsedState.interactions?.find(r => r.trigger === 'on-click');
  const clickCloseRule = expandedState.interactions?.find(r => r.trigger === 'on-click');
  assert.ok(hoverRule, 'CloudStack Collapsed state should include while-hovering interaction');
  assert.ok(clickOpenRule, 'CloudStack Collapsed state should include on-click interaction');
  assert.ok(clickCloseRule, 'CloudStack Expanded state should include reverse on-click interaction');
  assert.equal(hoverRule.destinationStateId, expandedState.id);
  assert.equal(hoverRule.transition.easing, 'custom-spring');
  assert.deepEqual(hoverRule.transition.spring, { stiffness: 400, damping: 35, mass: 1 });
  assert.equal(hoverRule.transition.delayMs, 0);
  assert.equal(clickCloseRule.destinationStateId, collapsedState.id);

  assert.equal(cloudCopyB.layers.length, 20);
  const { resolveLayerTimings } = await server.ssrLoadModule('/src/playground/layerTiming.ts');
  const outgoing = resolveLayerTimings(cloudCopyB.layers, hoverRule.transition, 1);
  const incoming = resolveLayerTimings(cloudCopyB.layers, clickCloseRule.transition, 1);
  for (const [provider, delay] of [['gcp', 0], ['aws', 50], ['azure', 100]]) {
    assert.equal(outgoing.get('cs-' + provider + '-group').motion.delayMs, delay);
    assert.equal(outgoing.get('cs-' + provider + '-outline-group').motion.delayMs, delay);
  }
  assert.equal(outgoing.get('cs-outline').opacity.config.durationMs, 100);
  assert.equal(outgoing.get('cs-brand').opacity.config.durationMs, 400);
  assert.equal(outgoing.get('cs-brand').opacity.delayMs, 100);
  assert.equal(incoming.get('cs-brand').opacity.config.durationMs, 100);
  assert.equal(incoming.get('cs-outline').opacity.config.durationMs, 400);
  assert.equal(incoming.get('cs-outline').opacity.delayMs, 100);


  // 3. Verify reference CloudStack.tsx verbatim fidelity, strict tsc, dual-instance gradient IDs & ZIP packaging.
  const diskCloudStack = await readFile(
    path.resolve(process.cwd(), 'src/library/fixtures/CloudStack.tsx'),
    'utf8',
  );
  const refDiags = checkStrictTsx(diskCloudStack, 'CloudStackReference.tsx');
  assert.deepEqual(refDiags, [], `Strict tsc errors on reference CloudStack.tsx: ${refDiags.join('; ')}`);

  const deps = {
    react: React,
    'react/jsx-runtime': jsxRuntime,
    'motion/react': MotionReact,
    'framer-motion': FramerMotion,
    animejs: AnimeJs,
  };
  const compiledRefJs = compilePreviewModule({
    componentName: 'CloudStack',
    code: diskCloudStack,
  });
  const { loadComponent: loadRefCloud } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiledRefJs).toString('base64')
  );
  const RefCloudComp = loadRefCloud(id => deps[id]);
  const refDualMarkup = renderToStaticMarkup(
    createElement(Fragment, null, createElement(RefCloudComp), createElement(RefCloudComp)),
  );
  const refGradIds = [...refDualMarkup.matchAll(/<linearGradient id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(refGradIds.length, 4, `Expected 4 gradient definitions in reference CloudStack, got ${refGradIds.length}`);
  assert.equal(new Set(refGradIds).size, 4, 'Reference CloudStack gradient IDs must remain unique across instances');

  const cloudZipBuf = Buffer.from(
    createStarterZip(
      { componentName: 'CloudStack', fileName: 'CloudStack.tsx', code: diskCloudStack },
      'tsx',
      { exportStyle: 'default' },
    ),
  );
  const zipFiles = new Map();
  for (let offset = 0; cloudZipBuf.readUInt32LE(offset) === 0x04034b50;) {
    const size = cloudZipBuf.readUInt32LE(offset + 18);
    const nameLength = cloudZipBuf.readUInt16LE(offset + 26);
    const extraLength = cloudZipBuf.readUInt16LE(offset + 28);
    const name = cloudZipBuf.toString('utf8', offset + 30, offset + 30 + nameLength);
    const data = offset + 30 + nameLength + extraLength;
    zipFiles.set(name, cloudZipBuf.toString('utf8', data, data + size));
    offset = data + size;
  }
  const cloudPkg = JSON.parse(zipFiles.get('package.json'));
  assert.equal(cloudPkg.dependencies['framer-motion'], '^12.43.0');
  assert.match(zipFiles.get('src/main.tsx'), /import ExportedComponent from '\.\/components\/CloudStack';/);
  assert.equal(zipFiles.get('src/components/CloudStack.tsx'), diskCloudStack);

  // 4. Verify CAC-generated code from BOTH editable Library templates compiles strictly across all 3 engines + TSX/JSX.
  for (const [entry, expectedName] of [
    [cloudEntry, 'CloudStack'],
    [tiltEntry, 'TiltCard'],
  ]) {
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      const editable = createEditableProjectFromEntry(entry, engine);
      for (const format of ['tsx', 'jsx']) {
        const exported = generateComponentCode(editable, format);
        assert.equal(exported.componentName, expectedName);
        if (expectedName === 'CloudStack') {
          await buildStarter(Buffer.from(createStarterZip(exported, format)), engine, format);
        }
        if (format === 'tsx') {
          const diags = checkStrictTsx(exported.code, `${expectedName}-${engine}.tsx`);
          assert.deepEqual(diags, [], `Strict tsc errors (${expectedName}/${engine}): ${diags.join('; ')}`);
        }
        if (expectedName === 'CloudStack' && format === 'tsx' && engine === 'framer-motion') {
          const compiledGenJs = compilePreviewModule({
            componentName: exported.componentName,
            code: exported.code,
          });
          const { loadComponent: loadGenCloud } = await import(
            'data:text/javascript;base64,' + Buffer.from(compiledGenJs).toString('base64')
          );
          const GenCloudComp = loadGenCloud(id => deps[id]);
          const genDualMarkup = renderToStaticMarkup(
            createElement(Fragment, null, createElement(GenCloudComp), createElement(GenCloudComp)),
          );
          const genGradIds = [...genDualMarkup.matchAll(/<linearGradient id="([^"]+)"/g)].map(m => m[1]);
          assert.equal(genGradIds.length, 4, `Expected 4 gradient defs in generated CloudStack, got ${genGradIds.length}`);
          assert.equal(new Set(genGradIds).size, 4, 'Generated CloudStack gradient IDs must remain unique across instances');
        }
      }
    }
  }

  // 5. WebKit harness check: Library cards, no intermediate modal, no card copy/download shortcuts, direct Inspect callback & error boundary.
  await server.listen();
  const address = server.httpServer.address();
  const origin = `http://127.0.0.1:${address.port}`;

  browser = await webkit.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto(origin + '/__fixture-library.html');
  await page.locator('.lib-card').nth(1).waitFor({ timeout: 10000 });
  assert.deepEqual(pageErrors, [], `Unexpected pageerror under LazyMotion strict: ${JSON.stringify(pageErrors)}`);

  assert.equal(await page.locator('.lib-card').count(), 3);
  assert.equal(await page.locator('.lib-card button[aria-label*="Copy"], .lib-card button[aria-label*="Download"]').count(), 0);
  assert.equal(await page.getByText('Opens an editable Playground project', { exact: false }).count(), 0);

  const cloudBtn = page.getByRole('button', { name: 'Cloud provider cards: Google Cloud, AWS and Azure' }).first();
  await cloudBtn.waitFor({ timeout: 10000 });
  assert.equal(await cloudBtn.getAttribute('aria-pressed'), 'false');
  await cloudBtn.click();
  assert.equal(await cloudBtn.getAttribute('aria-pressed'), 'true');
  await cloudBtn.press('Escape');
  assert.equal(await cloudBtn.getAttribute('aria-pressed'), 'false');

  const tiltButton = page.getByRole('button', { name: /^Interact with TiltCard/ });
  await tiltButton.waitFor();
  for (const width of [1280, 821, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction(() => {
      const frame = document.querySelector('.lib-playground-frame').getBoundingClientRect();
      const hit = document.querySelector('.lib-playground-hit').getBoundingClientRect();
      return hit.width <= frame.width + 1 && hit.height <= frame.height + 1;
    });
    const cards = await page.locator('.lib-card').evaluateAll(elements => elements.map(card => {
      const stage = card.querySelector('.lib-preview-stage').getBoundingClientRect();
      return {
        width: stage.width,
        height: stage.height,
        top: stage.top,
        title: card.querySelector('h3').getBoundingClientRect().top,
        action: card.querySelector('.lib-inspect-btn').getBoundingClientRect().bottom,
      };
    }));
    for (const card of cards) {
      assert.ok(Math.abs(card.height - card.width * 3 / 4) <= 1, 'Preview aspect ratio at ' + width);
    }
    if (Math.abs(cards[0].top - cards[1].top) <= 1) {
      assert.ok(Math.abs(cards[0].title - cards[1].title) <= 1, 'Title alignment at ' + width);
      assert.ok(Math.abs(cards[0].action - cards[1].action) <= 1, 'Footer alignment at ' + width);
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole('group', { name: 'Component origin' }).getByRole('button', { name: 'Handcrafted' }).click();
  assert.equal(await page.locator('.lib-card').count(), 1);
  await page.getByRole('button', { name: /Inspect & code/i }).first().click();

  // Direct Playground handoff: no detail modal dialog must open.
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.deepEqual(await page.evaluate(() => window.__inspectedEntries), [{ id: 'cloud-stack', name: 'Cloud Stack' }]);

  const logos = page.getByTestId('independent-logos').locator('.lib-playground-hit');
  await logos.nth(1).waitFor();
  await logos.first().hover();
  await page.getByTestId('independent-logos').getByRole('button', { name: /Hover state/ }).waitFor();
  assert.match(await logos.nth(1).getAttribute('aria-label'), /Default state/);
  await logos.nth(1).hover();
  await logos.first().and(page.getByRole('button', { name: /Default state/ })).waitFor();
  await logos.nth(1).and(page.getByRole('button', { name: /Hover state/ })).waitFor();
  assert.match(await logos.first().getAttribute('aria-label'), /Default state/);
  assert.match(await logos.nth(1).getAttribute('aria-label'), /Hover state/);

  // PreviewErrorBoundary catches crashes and recovers on Retry.
  await page.locator('.lib-preview-error[role="alert"]').waitFor();
  await page.getByRole('button', { name: 'Fix preview' }).click();
  await page.getByRole('button', { name: 'Retry preview' }).click();
  await page.getByTestId('recovered-preview').waitFor();

  await ctx.close();
  console.log('Passed: Library registry, CloudStack reference + editable template strict tsc/SSR parity, LazyMotion isolation & direct Inspect handoff.');
} finally {
  await browser?.close();
  await server.close();
}
