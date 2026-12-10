import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer, preview } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { buildStarter } from './build-starter.mjs';

const buffer = await readFile(process.env.CAC_QA_GOOGLE_FLEX_TTF);
const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { createInitialProject, createIconDefaults } = await server.ssrLoadModule('/src/playground/defaults.ts');
  const { generateComponentCode } = await server.ssrLoadModule('/src/playground/codegen.ts');
  const { createStarterZip } = await server.ssrLoadModule('/src/playground/starterZip.ts');
  const { fontAssetId } = await server.ssrLoadModule('/src/playground/localFontBytes.ts');
  const asset = { id: fontAssetId(bytes), format: 'ttf' };
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const project = createInitialProject();
    project.motionEngine = engine;
    for (const [i, weight] of [100, 1000].entries()) {
      const id = 'text-' + i;
      project.layers.push({
        id, kind: 'text', name: id, visible: true, text: 'Hbd8gyp',
        typography: { size: 36, lineHeight: 1, letterSpacing: 0, align: 'start', wrap: false },
        font: {
          localAsset: asset, family: 'Google Sans Flex', style: 'normal', weight: 400, axes: { wght: weight },
          metadata: { variants: [{ style: 'normal', weight: 400 }], scripts: ['Latin'],
            axes: [{ tag: 'wght', min: 1, initial: 400, max: 1000 }] },
        },
      });
      project.states[0].layers[id] = { ...createIconDefaults(), y: 45 - i * 80, width: 220, height: 52 };
    }
    for (const format of ['tsx', 'jsx']) {
      const output = generateComponentCode(project, format);
      assert.equal(output.localFonts.length, 1);
      assert.equal(output.fontStylesheets.length, 0);
      assert.ok(output.code.includes('CAC Local ' + asset.id));
      assert.doesNotMatch(output.code, /fonts.googleapis.com|blob:/);
      const fallback = Buffer.from(createStarterZip(output, format));
      assert.ok(!fallback.includes(buffer));
      if (engine === 'framer-motion' && format === 'tsx') await buildStarter(fallback, engine, format);
      const starter = Buffer.from(createStarterZip(output, format, { licensedFontBytes: new Map([[asset.id, bytes]]) }));
      const root = await buildStarter(starter, engine, format);
      const app = await preview({ root, configFile: false, preview: { host: '127.0.0.1', port: 0 } });
      try {
        for (const runtime of [chromium, webkit]) {
          const browser = await runtime.launch(runtime === chromium ? { channel: 'chrome' } : {});
          try {
            const page = await browser.newPage({ reducedMotion: 'reduce' });
            await page.goto('http://127.0.0.1:' + app.httpServer.address().port);
            const text = page.locator('span[dir="auto"]').filter({ hasText: 'Hbd8gyp' });
            await text.first().waitFor();
            await page.waitForFunction(id => [...document.fonts].some(face => face.family.includes(id) && face.status === 'loaded'), asset.id);
            assert.equal(await text.count(), 2);
            assert.notDeepEqual(await text.first().screenshot(), await text.last().screenshot());
          } finally { await browser.close(); }
        }
        console.log(engine, format, 'local-font Starter built and rendered in Chromium and WebKit');
      } finally { await app.close(); }
    }
  }
} finally { await server.close(); }
