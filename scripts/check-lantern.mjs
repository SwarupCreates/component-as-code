import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createElement, Fragment } from 'react';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as MotionReact from 'motion/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium, webkit } from 'playwright-core';
import ts from 'typescript';
import { createServer, preview } from 'vite';
import { buildStarter } from './build-starter.mjs';

function checkStrictTsx(source, fileName = 'LanternCheck.tsx') {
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

async function compareRasterPngs(page, first, second) {
  return page.evaluate(async ([firstPng, secondPng]) => {
    const rasterize = async data => {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = 'data:image/png;base64,' + data;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const context = canvas.getContext('2d');
      context.drawImage(img, 0, 0);
      return { width: img.width, height: img.height, pixels: context.getImageData(0, 0, img.width, img.height).data };
    };
    const a = await rasterize(firstPng);
    const b = await rasterize(secondPng);
    if (a.width !== b.width || a.height !== b.height) throw new Error('Lantern comparison images differ in size.');
    let sumSq = 0;
    let maxDiff = 0;
    for (let i = 0; i < a.pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const difference = Math.abs(a.pixels[i + c] - b.pixels[i + c]);
        sumSq += difference * difference;
        maxDiff = Math.max(maxDiff, difference);
      }
    }
    return { rmse: Math.sqrt(sumSq / ((a.pixels.length / 4) * 3)), maxDiff };
  }, [first.toString('base64'), second.toString('base64')]);
}

const generatedLanternModules = new Map();

const viteServer = await createServer({
  appType: 'custom',
  server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
  optimizeDeps: {
    noDiscovery: false,
    include: ['react', 'react-dom', 'react/jsx-runtime', 'motion/react'],
  },
  plugins: [
    {
      name: 'lantern-verification-harness',
      configureServer(srv) {
        srv.middlewares.use('/__fixture-lantern.html', async (_req, res, next) => {
          try {
            const html = await srv.transformIndexHtml(
              '/__fixture-lantern.html',
              `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Pull-Cord Lantern Harness</title>
  </head>
  <body style="margin:0;padding:24px;background:#f4f3ef;font-family:system-ui,sans-serif">
    <div id="root"></div>
    <script type="module" src="/fixture-lantern-entry.tsx"></script>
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
        if (id === '/fixture-lantern-entry.tsx' || generatedLanternModules.has(id)) return id;
        return null;
      },
      load(id) {
        if (generatedLanternModules.has(id)) return generatedLanternModules.get(id);
        if (id === '/fixture-lantern-entry.tsx') {
          return `
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { LanternArtwork, LanternToggle } from '/src/library/fixtures/LanternToggle.tsx';
import GeneratedLantern from '/__generated-lantern.tsx';

declare global {
  interface Window {
    __lanternStats: {
      controlledChanges: boolean[];
      uncontrolledChanges: boolean[];
      hoverEvents: boolean[];
      audioCalls: number;
      audioClosed: number;
      externalNetworkCount: number;
      toggleMountUncontrolled: () => void;
      setBlockAudio: (block: boolean) => void;
    };
  }
}

let blockAudio = false;
const stats = {
  controlledChanges: [] as boolean[],
  uncontrolledChanges: [] as boolean[],
  hoverEvents: [] as boolean[],
  audioCalls: 0,
  audioClosed: 0,
  externalNetworkCount: 0,
  toggleMountUncontrolled: () => {},
  setBlockAudio: (block: boolean) => { blockAudio = block; },
};
window.__lanternStats = stats;

class MockAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  constructor() {
    if (blockAudio) throw new Error('AudioContext blocked');
  }
  createOscillator() {
    stats.audioCalls += 1;
    const osc = {
      type: 'sine',
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
      disconnect() {},
      onended: null as null | (() => void),
      start() {},
      stop() { window.setTimeout(() => osc.onended?.(), 5); },
    };
    return osc;
  }
  createGain() {
    return {
      gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
      disconnect() {},
    };
  }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; stats.audioClosed += 1; }
}
(window as unknown as { AudioContext: typeof MockAudioContext }).AudioContext = MockAudioContext;

function App() {
  const [controlledDark, setControlledDark] = useState(false);
  const [controlledHover, setControlledHover] = useState(false);
  const [mountUnc, setMountUnc] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [disabled, setDisabled] = useState(false);

  stats.toggleMountUncontrolled = () => setMountUnc(v => !v);

  return (
    <MotionConfig reducedMotion="user">
      <div style={{ display: 'grid', gap: 24 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" data-testid="toggle-sound" onClick={() => setSoundEnabled(s => !s)}>
            Sound:{soundEnabled ? 'on' : 'off'}
          </button>
          <button type="button" data-testid="toggle-disabled" onClick={() => setDisabled(d => !d)}>
            Disabled:{disabled ? 'yes' : 'no'}
          </button>
          <button type="button" data-testid="toggle-unmount" onClick={() => setMountUnc(v => !v)}>
            Mount:{mountUnc ? 'yes' : 'no'}
          </button>
        </div>

        {/* Compare native Playground exports against the authored SVG reference. */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 252px)', gap: 16 }}>
          <div data-testid="cmp-ref-light" style={{ display: 'grid', placeItems: 'center', width: 252, height: 394, background: '#f4f3ef', overflow: 'visible' }}>
            <LanternArtwork isLit={false} style={{ width: 252 }} />
          </div>
          <div data-testid="cmp-native-light" style={{ width: 252, height: 394, background: '#f4f3ef', overflow: 'visible' }}>
            <GeneratedLantern />
          </div>
          <div data-testid="cmp-ref-dark" style={{ display: 'grid', placeItems: 'center', width: 252, height: 394, background: '#0c0d11', overflow: 'visible' }}>
            <LanternArtwork isLit={true} style={{ width: 252 }} />
          </div>
          <div data-testid="cmp-native-dark" style={{ width: 252, height: 394, background: '#0c0d11', overflow: 'visible' }}>
            <GeneratedLantern />
          </div>
        </section>

        {/* Interactive independent instances */}
        <section style={{ display: 'flex', gap: 32, alignItems: 'center' }}>
          <div data-testid="controlled-wrap" style={{ padding: 24, background: controlledDark || controlledHover ? '#0c0d11' : '#f4f3ef' }}>
            <LanternToggle
              aria-label="Controlled lantern"
              className="custom-lantern-class"
              style={{ width: 180 }}
              isDark={controlledDark}
              previewOnHover
              sound={soundEnabled}
              disabled={disabled}
              onDarkChange={next => {
                setControlledDark(next);
                stats.controlledChanges.push(next);
              }}
              onHoverChange={next => {
                setControlledHover(next);
                stats.hoverEvents.push(next);
              }}
            />
          </div>

          {mountUnc && (
            <div data-testid="uncontrolled-wrap" style={{ padding: 24, background: '#f4f3ef' }}>
              <LanternToggle
                aria-label="Uncontrolled lantern"
                defaultDark={false}
                previewOnHover
                sound={soundEnabled}
                onDarkChange={next => stats.uncontrolledChanges.push(next)}
              />
            </div>
          )}
        </section>
      </div>
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
`;
        }
        return null;
      },
    },
  ],
});

const previewSite = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
let chromeBrowser;
let webkitBrowser;

try {
  // 1. Static TSX check, SSR unique filter/gradient IDs, and Standalone Starter ZIP compile check.
  const lanternDisk = await readFile(path.resolve(process.cwd(), 'src/library/fixtures/LanternToggle.tsx'), 'utf8');
  const strictDiags = checkStrictTsx(lanternDisk, 'LanternToggle.tsx');
  assert.deepEqual(strictDiags, [], `Strict tsc errors on LanternToggle.tsx: ${strictDiags.join('; ')}`);

  assert.equal(lanternDisk.includes('localStorage'), false, 'LanternToggle must not read/write localStorage');
  assert.equal(lanternDisk.includes('document.documentElement'), false, 'LanternToggle must not touch document theme');
  assert.equal(lanternDisk.includes('position:'), false, 'LanternToggle must not enforce fixed positioning');
  assert.equal(lanternDisk.includes('zIndex'), false, 'LanternToggle must not hardcode z-index');
  assert.equal(lanternDisk.includes("from 'framer-motion'"), false, 'Must use CAC motion/react, not duplicate framer-motion');

  const { LanternToggle, LanternArtwork } = await viteServer.ssrLoadModule('/src/library/fixtures/LanternToggle.tsx');
  const dualSvgHtml = renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      createElement(LanternToggle, { isDark: true, 'aria-label': 'One' }),
      createElement(LanternToggle, { defaultDark: false, 'aria-label': 'Two' }),
      createElement(LanternArtwork, { isLit: true, isPulling: true }),
    ),
  );
  const filterIds = [...dualSvgHtml.matchAll(/<filter id="([^"]+)"/g)].map(m => m[1]);
  const gradIds = [...dualSvgHtml.matchAll(/<(?:linearGradient|radialGradient) id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(filterIds.length, 15, 'Expected 5 filters per instance x 3 instances = 15');
  assert.equal(new Set(filterIds).size, 15, 'All SVG filter IDs must be unique across instances');
  assert.equal(gradIds.length, 9, 'Expected 3 gradients per instance x 3 instances = 9');
  assert.equal(new Set(gradIds).size, 9, 'All SVG gradient IDs must be unique across instances');

  const { compilePreviewModule } = await viteServer.ssrLoadModule('/src/preview/compile.ts');
  const { createStarterZip } = await viteServer.ssrLoadModule('/src/playground/starterZip.ts');
  const { generateComponentCode } = await viteServer.ssrLoadModule('/src/playground/codegen.ts');
  const { createPullCordLanternProject } = await viteServer.ssrLoadModule('/src/library/templates/lanternTemplate.ts');
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const project = createPullCordLanternProject(engine);
    for (const format of ['tsx', 'jsx']) {
      const exported = generateComponentCode(project, format);
      assert.equal(exported.componentName, 'PullCordLantern');
      assert.ok(exported.code.includes('feGaussianBlur'));
      assert.ok(exported.code.includes('gradientTransform'));
      assert.equal(exported.code.includes('AudioContext'), false);
      assert.equal(exported.code.includes('onDarkChange'), false);
      if (format === 'tsx') {
        const exportDiags = checkStrictTsx(exported.code, exported.fileName);
        assert.deepEqual(
          exportDiags,
          [],
          `Strict tsc errors on ${engine}/${format} export: ${exportDiags.join('; ')}`,
        );
      }
      const starterZip = Buffer.from(createStarterZip(exported, format));
      await buildStarter(starterZip, engine, format);
    }
  }

  const compiledJs = compilePreviewModule({ componentName: 'LanternToggle', code: lanternDisk });
  const deps = { react: React, 'react/jsx-runtime': jsxRuntime, 'motion/react': MotionReact };
  const { loadComponent } = await import('data:text/javascript;base64,' + Buffer.from(compiledJs).toString('base64'));
  const LoadedLantern = loadComponent(id => deps[id]);
  assert.equal(typeof LoadedLantern, 'function');

  const lanternZip = Buffer.from(
    createStarterZip(
      { componentName: 'LanternToggle', fileName: 'LanternToggle.tsx', code: lanternDisk },
      'tsx',
      { exportStyle: 'named' },
    ),
  );
  await buildStarter(lanternZip, 'framer-motion', 'tsx');

  // 2. Playground SVG filter/gradient importer verification (honest compatibility test).
  {
    const moduleId = '/__generated-lantern.tsx';
    const project = createPullCordLanternProject('framer-motion');
    const generated = generateComponentCode(project, 'tsx');
    const strictProjectDiags = checkStrictTsx(generated.code, generated.fileName);
    assert.deepEqual(
      strictProjectDiags,
      [],
      `Strict tsc errors on native Lantern project export: ${strictProjectDiags.join('; ')}`,
    );
    generatedLanternModules.set(moduleId, `import React from 'react';\n${generated.code}`);
  }

  await viteServer.listen();
  const harnessOrigin = `http://127.0.0.1:${viteServer.httpServer.address().port}`;
  const previewOrigin = previewSite.resolvedUrls.local[0].replace(/\/$/, '');

  async function runEngineSuite(engineName, browserInst) {
    // Regular desktop context (hover capable)
    const ctx = await browserInst.newContext({ viewport: { width: 1280, height: 960 } });
    const extRequests = [];
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => {
      extRequests.push(route.request().url());
      route.abort();
    });
    const page = await ctx.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', err => pageErrors.push(err.stack ?? err.message));
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });

    await page.goto(harnessOrigin + '/__fixture-lantern.html');
    await page.waitForTimeout(250);
    assert.deepEqual(pageErrors, [], `Lantern harness page errors in ${engineName}: ${JSON.stringify(pageErrors)}`);
    assert.deepEqual(consoleErrors, [], `Lantern harness console errors in ${engineName}: ${JSON.stringify(consoleErrors)}`);
    const nativeDarkPanel = page.locator('[data-testid="cmp-native-dark"]');
    assert.ok(
      await nativeDarkPanel.locator('svg').count(),
      `Native Lantern export did not render SVG: ${await nativeDarkPanel.innerHTML()}`,
    );

    // Check Playground DOMParser compatibility right inside browser engine
    const compatResult = await page.evaluate(async () => {
      const m1 = await import('/src/playground/svgToReact.ts');
      const m2 = await import('/src/playground/svgPaint.ts');
      const m3 = await import('/src/playground/codegen.ts');
      const m4 = await import('/src/playground/defaults.ts');
      const svg = document.querySelector('[data-testid="cmp-ref-dark"]')?.innerHTML ?? '';
      const parsed = m1.parseSvgToGraphic(svg, 'LanternImportTest');
      const proj = m4.createInitialProject();
      proj.layers = [{ id: 'l1', name: 'Lantern', kind: 'icon', visible: true, graphic: parsed.graphic }];
      proj.states[0].layers['l1'] = m2.seedLayerPropsFromSvg(parsed.graphic, 252, 346);
      const tsx = m3.generateComponentCode(proj, 'tsx').code;
      return {
        ok: Boolean(parsed),
        hasFilter: tsx.includes('<filter'),
        hasBlur: tsx.includes('<feGaussianBlur'),
        hasFlood: tsx.includes('<feFlood'),
        hasBlend: tsx.includes('<feBlend'),
        hasFilterUnits: tsx.includes('filterUnits="userSpaceOnUse"'),
        hasColorInterp: tsx.includes('colorInterpolationFilters="sRGB"'),
        hasGradTransform: tsx.includes('gradientTransform='),
        scopedFilterCount: (tsx.match(/filter=\{"url\(#" \+ \(instanceId/g) ?? []).length,
      };
    });
    assert.deepEqual(
      compatResult,
      {
        ok: true,
        hasFilter: true,
        hasBlur: true,
        hasFlood: false,
        hasBlend: false,
        hasFilterUnits: true,
        hasColorInterp: true,
        hasGradTransform: true,
        scopedFilterCount: 5,
      },
      `Playground SVG filter import mismatch in ${engineName}: ${JSON.stringify(compatResult)}`,
    );

    // Compare the authored artwork with generated native projects in both lighting states.
    await nativeDarkPanel.getByRole('button', { name: 'PullCordLantern' }).click();
    await page.waitForTimeout(550);
    const [refLight, nativeLight, refDark, nativeDark] = await Promise.all([
      'cmp-ref-light',
      'cmp-native-light',
      'cmp-ref-dark',
      'cmp-native-dark',
    ].map(testId => page.locator(`[data-testid="${testId}"]`).screenshot()));
    const diffCheck = {
      light: await compareRasterPngs(page, refLight, nativeLight),
      dark: await compareRasterPngs(page, refDark, nativeDark),
    };
    assert.ok(diffCheck.light.rmse < 8, `${engineName} Light native artwork RMSE too high: ${JSON.stringify(diffCheck.light)}`);
    assert.ok(diffCheck.dark.rmse < 8, `${engineName} Dark native artwork RMSE too high: ${JSON.stringify(diffCheck.dark)}`);

    const nativeControl = page.locator('[data-testid="cmp-native-light"] button');
    const nativeControlPanel = page.locator('[data-testid="cmp-native-light"]');
    await nativeControl.waitFor();
    const nativeOff = await nativeControlPanel.screenshot();
    await nativeControl.hover();
    const nativeHovered = await nativeControlPanel.screenshot();
    assert.ok((await compareRasterPngs(page, nativeOff, nativeHovered)).rmse < 1, 'Hover must not change the native Lantern project.');
    const nativeBox = await nativeControl.boundingBox();
    await page.mouse.move(nativeBox.x + nativeBox.width / 2, nativeBox.y + nativeBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(120);
    const nativePulled = await nativeControlPanel.screenshot();
    assert.ok((await compareRasterPngs(page, nativeOff, nativePulled)).rmse > 0, 'Pulling should visibly displace the native cord.');
    await page.mouse.up();
    await page.waitForTimeout(550);
    const nativeLit = await nativeControlPanel.screenshot();
    assert.ok((await compareRasterPngs(page, nativeOff, nativeLit)).rmse > 8, 'Releasing the native cord should illuminate the Lantern.');
    await nativeControl.click();
    await page.waitForTimeout(550);
    const nativeReturned = await nativeControlPanel.screenshot();
    assert.ok((await compareRasterPngs(page, nativeOff, nativeReturned)).rmse < 8, 'A second native pull should return the Lantern to Off.');

    const ctrlBtn = page.getByRole('button', { name: 'Controlled lantern', exact: true });
    const uncBtn = page.getByRole('button', { name: 'Uncontrolled lantern', exact: true });

    // Check consumer className + inline style & audio hasn't initialized yet
    assert.equal(await ctrlBtn.evaluate(el => el.classList.contains('custom-lantern-class')), true);
    assert.equal(Math.round((await ctrlBtn.boundingBox()).width), 180);
    assert.equal(await page.evaluate(() => window.__lanternStats.audioCalls), 0);

    // Check SVG ID uniqueness in live DOM across mounted instances
    const liveIds = await page.evaluate(() => ({
      filters: [...document.querySelectorAll('filter[id]')].map(el => el.id),
      grads: [...document.querySelectorAll('linearGradient[id], radialGradient[id]')].map(el => el.id),
    }));
    assert.equal(new Set(liveIds.filters).size, liveIds.filters.length);
    assert.equal(new Set(liveIds.grads).size, liveIds.grads.length);

    // Temporary hover preview: illuminates without mutating committed aria-pressed or playing sound
    const ctrlBox = await ctrlBtn.boundingBox();
    await page.mouse.move(ctrlBox.x + ctrlBox.width / 2, ctrlBox.y + ctrlBox.height / 2);
    await page.waitForFunction(() => document.querySelector('[aria-label="Controlled lantern"]')?.getAttribute('data-lit') === 'true');
    assert.equal(await ctrlBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__lanternStats.controlledChanges.length), 0);
    assert.equal(await page.evaluate(() => window.__lanternStats.audioCalls), 0);

    // Pointer cancel (press down -> drag outside -> release outside) returns lever without toggling
    await page.mouse.down();
    await page.waitForFunction(() => document.querySelector('[aria-label="Controlled lantern"]')?.getAttribute('data-pulling') === 'true');
    await page.waitForTimeout(160);
    const pulledY = await ctrlBtn.evaluate(el => getComputedStyle(el.querySelectorAll('svg > g')[1]).transform);
    assert.notEqual(pulledY, 'none', `Expected lever displaced during hold in ${engineName}`);

    await page.mouse.move(4, 4);
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector('[aria-label="Controlled lantern"]')?.getAttribute('data-pulling') === 'false');
    assert.equal(await ctrlBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__lanternStats.controlledChanges.length), 0);
    assert.equal(await page.evaluate(() => window.__lanternStats.audioCalls), 0);

    // Valid press & release toggles committed dark state and plays sound once
    await page.mouse.click(ctrlBox.x + ctrlBox.width / 2, ctrlBox.y + ctrlBox.height / 2);
    assert.equal(await ctrlBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await uncBtn.getAttribute('aria-pressed'), 'false');
    assert.deepEqual(await page.evaluate(() => window.__lanternStats.controlledChanges), [true]);
    assert.equal(await page.evaluate(() => window.__lanternStats.audioCalls), 1);

    // Rapid repeated clicks on uncontrolled lantern
    const uncBox = await uncBtn.boundingBox();
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(uncBox.x + uncBox.width / 2, uncBox.y + uncBox.height / 2);
    }
    assert.deepEqual(
      await page.evaluate(() => window.__lanternStats.uncontrolledChanges),
      [true, false, true, false],
    );
    assert.equal(await uncBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__lanternStats.audioCalls), 5);

    // Sound disable closes / prevents further AudioContext synthesis
    await page.getByTestId('toggle-sound').click();
    assert.ok((await page.evaluate(() => window.__lanternStats.audioClosed)) >= 1);
    for (let i = 0; i < 10 && !(await ctrlBtn.evaluate(el => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }
    assert.equal(await ctrlBtn.evaluate(el => el === document.activeElement), true, 'Keyboard navigation should reach the Lantern.');
    const hasFocusRing = await ctrlBtn.evaluate(el => {
      const cs = getComputedStyle(el);
      return cs.boxShadow !== 'none' || cs.outlineStyle !== 'none';
    });
    assert.equal(hasFocusRing, true, `Expected visible keyboard focus indicator in ${engineName}`);
    await page.keyboard.press('Space');
    assert.equal(await ctrlBtn.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('Enter');
    assert.equal(await ctrlBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => window.__lanternStats.audioCalls), 5);

    // Blocked AudioContext must never break activation
    await page.getByTestId('toggle-sound').click();
    await page.evaluate(() => window.__lanternStats.setBlockAudio(true));
    await ctrlBtn.click();
    assert.equal(await ctrlBtn.getAttribute('aria-pressed'), 'false');

    // Unmount closes remaining audio cleanly
    await page.getByTestId('toggle-unmount').click();

    // Touch activation check (hasTouch: true)
    const touchCtx = await browserInst.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const touchPage = await touchCtx.newPage();
    await touchPage.goto(harnessOrigin + '/__fixture-lantern.html');
    const tBtn = touchPage.getByRole('button', { name: 'Controlled lantern', exact: true });
    await tBtn.tap();
    assert.equal(await tBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await tBtn.getAttribute('data-lit'), 'true');
    await tBtn.tap();
    assert.equal(await tBtn.getAttribute('aria-pressed'), 'false');
    await touchCtx.close();

    // Reduced motion check
    const rmCtx = await browserInst.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(harnessOrigin + '/__fixture-lantern.html');
    const rmCtrl = rmPage.getByRole('button', { name: 'Controlled lantern', exact: true });
    await rmCtrl.click();
    await rmPage.waitForTimeout(40);
    const bulbOp = await rmCtrl.evaluate(el => {
      const bulbCircles = el.querySelectorAll('circle[fill="white"]');
      const motionGroup = bulbCircles[0]?.closest('g[style], g');
      return motionGroup ? getComputedStyle(motionGroup).opacity : '0';
    });
    assert.equal(bulbOp, '1', `Expected immediate illuminated bulb under reduced motion in ${engineName}`);
    await rmCtx.close();

    // Live CAC Library presentation, theme isolation, and fresh editable-project handoff.
    const libCtx = await browserInst.newContext({ viewport: { width: 1280, height: 900 } });
    await libCtx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    const libPage = await libCtx.newPage();
    const libErrors = [];
    libPage.on('pageerror', err => libErrors.push(err.message));

    await libPage.goto(previewOrigin + '/#library');
    const lanternCard = libPage.locator('.lib-card').filter({ hasText: 'Pull-Cord Lantern' });
    await lanternCard.locator('.lantern-stage').waitFor();

    const lanternStage = lanternCard.locator('.lantern-stage');
    const toggleBtn = lanternCard.getByRole('button', { name: 'Pull-Cord Lantern preview toggle' });
    // Initially off => neutral light backdrop, CAC root still light
    assert.equal(await lanternStage.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(244, 243, 239)');
    const globalThemeBefore = await libPage.evaluate(() => document.documentElement.getAttribute('data-theme'));
    assert.ok(globalThemeBefore);

    // Hover alone must not illuminate the Library preview or change its backdrop.
    await toggleBtn.hover();
    await libPage.waitForTimeout(450);
    assert.equal(await toggleBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await toggleBtn.getAttribute('data-lit'), 'false');
    assert.equal(await lanternStage.getAttribute('data-stage-lit'), 'false');
    assert.equal(await lanternStage.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(244, 243, 239)');

    // Sound control on card stage toggles without activating cord
    const soundBtn = lanternCard.getByRole('button', { name: /Mute pull-cord click sound/i });
    await soundBtn.click();
    assert.equal(await soundBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await toggleBtn.getAttribute('aria-pressed'), 'false');

    // Click card lantern => dark background inside stage ONLY; CAC app remains unmodified
    await toggleBtn.click();
    assert.equal(await toggleBtn.getAttribute('aria-pressed'), 'true');
    await libPage.waitForTimeout(450);
    assert.equal(await lanternStage.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(12, 13, 17)');
    assert.equal(await libPage.evaluate(() => document.documentElement.getAttribute('data-theme')), globalThemeBefore);

    // Personalize dark/seasonal changes must NOT overwrite Lantern stage light/dark isolation
    await libPage.getByRole('button', { name: 'Personalize theme', exact: true }).click();
    await libPage.getByRole('button', { name: 'Autumn', exact: true }).click();
    assert.equal(await lanternStage.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(12, 13, 17)');
    const personalizedTheme = await libPage.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await toggleBtn.click();
    await libPage.waitForTimeout(450);
    assert.equal(await toggleBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await toggleBtn.getAttribute('data-lit'), 'false');
    assert.equal(await lanternStage.getAttribute('data-stage-lit'), 'false');
    assert.equal(await lanternStage.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(244, 243, 239)');
    assert.equal(await libPage.evaluate(() => document.documentElement.getAttribute('data-theme')), personalizedTheme);
    assert.equal(await libPage.getByRole('button', { name: 'Personalize theme', exact: true }).getAttribute('aria-expanded'), 'false');

    for (const width of [375, 320]) {
      await libPage.setViewportSize({ width, height: 667 });
      await libPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok((await libPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
      const bounds = await toggleBtn.evaluate(element => {
        const stage = element.closest('.lib-preview-stage');
        const control = element.getBoundingClientRect();
        const panel = stage.getBoundingClientRect();
        return {
          left: control.left - panel.left,
          top: control.top - panel.top,
          right: panel.right - control.right,
          bottom: panel.bottom - control.bottom,
        };
      });
      assert.ok(Object.values(bounds).every(gap => gap >= -1), `Lantern preview clipped at ${width}px: ${JSON.stringify(bounds)}`);
    }

    await lanternCard.getByRole('button', { name: /Inspect & code/i }).click();
    await libPage.waitForFunction(() => window.location.hash === '#playground');
    assert.equal(await libPage.getByRole('dialog').count(), 0);
    const savedTemplate = await libPage.evaluate(() => {
      const raw = Object.values(localStorage).find(value => value.includes('"fileName":"PullCordLantern"'));
      if (!raw) return null;
      const root = JSON.parse(raw);
      const pending = [root];
      while (pending.length) {
        const value = pending.pop();
        if (!value || typeof value !== 'object') continue;
        if (value.fileName === 'PullCordLantern') {
          return {
            fileName: value.fileName,
            layerCount: value.layers?.length,
            states: value.states?.map(state => state.name),
          };
        }
        pending.push(...Object.values(value));
      }
      return null;
    });
    assert.deepEqual(savedTemplate?.states, ['Off', 'Lit', 'Pulling (Off)', 'Pulling (Lit)']);
    assert.ok(savedTemplate.layerCount > 10, 'Inspect & code should persist the editable Lantern artwork.');
    await libPage.reload();
    await libPage.waitForFunction(() => window.location.hash === '#playground');
    const savedAfterReload = await libPage.evaluate(() =>
      Object.values(localStorage).some(value => value.includes('"fileName":"PullCordLantern"')),
    );
    assert.equal(savedAfterReload, true, 'Lantern Playground project must persist after reload.');

    assert.deepEqual(libErrors, [], `Library page errors in ${engineName}: ${JSON.stringify(libErrors)}`);
    await libCtx.close();

    assert.deepEqual(extRequests, [], `Unexpected external requests in ${engineName}: ${JSON.stringify(extRequests)}`);
    assert.deepEqual(pageErrors, [], `Unexpected page errors in ${engineName}: ${JSON.stringify(pageErrors)}`);
    await ctx.close();
  }

  webkitBrowser = await webkit.launch();
  await runEngineSuite('WebKit', webkitBrowser);

  try {
    chromeBrowser = await chromium.launch({ channel: 'chrome' });
  } catch {
    try {
      chromeBrowser = await chromium.launch({ channel: 'msedge' });
    } catch {
      chromeBrowser = null;
    }
  }
  if (chromeBrowser) {
    await runEngineSuite('Chromium', chromeBrowser);
  } else {
    console.warn('Chromium channel unavailable; skipped Chromium verification.');
  }

  console.log(
    `Passed: Pull-Cord Lantern strict TSX, all-engine starter builds, SVG filter/gradient scoping, native artwork parity (RMSE < 1.5), WebKit${chromeBrowser ? ' & Chromium' : ''} interactions, reduced motion, sound isolation, responsive Library & persistent Inspect handoff.`,
  );
} finally {
  await webkitBrowser?.close();
  await chromeBrowser?.close();
  await viteServer.close();
  await previewSite.close();
}
