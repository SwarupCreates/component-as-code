import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

const app = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' },
  preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
const captures = process.env.CAC_QA_CAPTURE;

try {
  if (captures) await mkdir(captures, { recursive: true });
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
      const button = name => page.getByRole('button', { name, exact: true });
      await page.goto(origin + '/#playground');
      await page.locator('.artboard').waitFor();
      assert.equal(await button('Canvas diagnostics').count(), 0);

      await page.goto(origin + '/?debugCanvas=1#playground');
      await button('Text Tool (T)').click();
      await page.locator('.artboard').click({ position: { x: 160, y: 160 } });
      const editor = page.getByLabel('Canvas text', { exact: true });
      await editor.fill('Private diagnostic fixture text');
      await editor.press('Control+Enter');
      await page.locator('.artboard .canvas-layer.is-selected').waitFor();

      await button('Canvas diagnostics').click();
      const panel = page.getByRole('region', { name: 'Canvas diagnostics' });
      const capture = async () => {
        await button('Capture report').click();
        return JSON.parse(await page.getByLabel('Diagnostic JSON').inputValue());
      };
      const zero = await capture();
      assert.equal(zero.canvas.layers[0].kind, 'text');
      assert.equal(zero.canvas.layers[0].local.rotation, 0);
      assert.equal(zero.canvas.layers[0].worldMatrix.length, 6);
      assert.ok(zero.selectedArtwork[0].layer.ancestors.length);
      assert.ok(zero.selectionOverlays.length);
      assert.ok(zero.device.viewport.width > 0);
      assert.ok(!JSON.stringify(zero).includes('Private diagnostic fixture text'));
      assert.equal(zero.fixture.samples.length, 8);

      function checkOrientations(report, degrees) {
        for (const sample of report.fixture.samples) {
          const angles = sample.nodes.map(node => node.measurement?.reference?.clockwiseDegrees).filter(value => value !== null && value !== undefined);
          assert.ok(angles.some(angle => Math.abs(angle - degrees) < 0.25), sample.label + ': ' + angles.join(', '));
        }
      }
      checkOrientations(zero, 0);
      if (captures) {
        for (const [mode, width, height] of [['portrait', 768, 1024], ['landscape', 1024, 768]]) {
          await page.setViewportSize({ width, height });
          await panel.screenshot({ path: join(captures, engine.name() + '-' + mode + '.png') });
        }
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async text => { window.copiedDiagnostic = text; },
        } });
      });
      await button('Copy diagnostic report').click();
      assert.equal(JSON.parse(await page.evaluate(() => window.copiedDiagnostic)).fixture.rotation, 0);
      await button('3D CSS path').click();
      await button('Motion wrapper').click();
      await button('+20° control').click();
      checkOrientations(await capture(), 20);
      assert.equal((await capture()).canvas.layers[0].local.rotation, 0, 'Experiments must not change selected artwork');
      const downloaded = page.waitForEvent('download');
      await button('Download JSON').click();
      const download = await downloaded;
      assert.equal(download.suggestedFilename(), 'cac-canvas-diagnostics.json');
      assert.equal(JSON.parse(await readFile(await download.path(), 'utf8')).fixture.rotation, 20);

      for (const width of [240, 260, 280, 300, 320, 375, 768, 1024]) {
        await page.setViewportSize({ width, height: 820 });
        const { x, width: panelWidth } = await panel.boundingBox();
        assert.ok(x >= 0 && x + panelWidth <= width + 1, 'Diagnostic panel must fit ' + width);
      }
      console.log(engine.name() + ': opt-in, selected layer data, fixture angles, JSON download and viewport containment passed');
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
