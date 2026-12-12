import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

const output = process.env.CAC_QA_CAPTURE;
if (output) await mkdir(output, { recursive: true });

async function check(engine, browser, directory, baseline) {
  const app = await preview({ build: { outDir: directory }, preview: { host: '127.0.0.1', port: 0 } });
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, reducedMotion: 'reduce' });
  try {
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:' + app.httpServer.address().port + '/#library');
    const stage = id => page.locator('.lib-preview-stage[data-component-id="' + id + '"]');
    const cloud = stage('cloud-stack');
    const tilt = stage('tilt-card');
    const lantern = stage('pull-cord-lantern');
    const cards = [cloud, tilt, lantern];
    const hit = [cloud.getByRole('button', { name: /Cloud provider cards/ }),
      tilt.getByRole('button', { name: /Interact with TiltCard/ }),
      lantern.getByRole('button', { name: /Pull-Cord Lantern preview toggle/ })];
    for (const control of hit) await control.waitFor();
    const capture = (card, name) => output && card.screenshot({ path: path.join(output, engine + '-' + (baseline ? 'before' : 'after') + '-' + name + '.png') });
    const occupancy = async (card, selector, kind) => card.evaluate((element, { selector, kind }) => {
      const rect = (element.querySelector('.lib-art-frame') ?? element).getBoundingClientRect();
      let boxes;
      if (kind === 'cloud') {
        const svg = element.querySelector('button svg');
        const visible = [...svg.children].find(group => group.tagName === 'g' && getComputedStyle(group).opacity === '1');
        boxes = [...visible.children].map(provider => provider.firstElementChild.getBoundingClientRect());
      } else {
        boxes = [...element.querySelectorAll(selector)].map(node => node.getBoundingClientRect());
      }
      const minX = Math.min(...boxes.map(box => box.left));
      const maxX = Math.max(...boxes.map(box => box.right));
      const minY = Math.min(...boxes.map(box => box.top));
      const maxY = Math.max(...boxes.map(box => box.bottom));
      return {
        ratio: Math.max((maxX - minX) / rect.width, (maxY - minY) / rect.height),
        contained: minX >= rect.left - 1 && maxX <= rect.right + 1 && minY >= rect.top - 1 && maxY <= rect.bottom + 1,
      };
    }, { selector, kind });
    const cloudIdle = await occupancy(cloud, '', 'cloud');
    await capture(cloud, 'cloud-idle');
    const scale = baseline ? [] : await page.locator('.lib-art-scale').evaluateAll(nodes => nodes.map(el => el.getAttribute('data-preview-scale')));
    await hit[0].hover();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-component-id="cloud-stack"] button svg').children[1]).opacity === '1');
    const expanded = await occupancy(cloud, '', 'cloud');
    await capture(cloud, 'cloud-expanded');
    await page.mouse.move(1, 1);
    const tiltIdle = await occupancy(tilt, '.canvas-layer', 'tilt');
    await capture(tilt, 'tilt-idle');
    await hit[1].hover();
    await tilt.getByRole('button', { name: /Hover state/ }).waitFor();
    const tiltHover = await occupancy(tilt, '.canvas-layer', 'tilt');
    await capture(tilt, 'tilt-hover');
    await hit[1].click();
    assert.equal(await hit[1].getAttribute('aria-pressed'), 'true');
    await page.mouse.move(1, 1);
    const lanternArt = '.lantern-stage button[aria-label*="preview toggle"] svg > g:nth-of-type(3)';
    const lamp = await occupancy(lantern, lanternArt, 'lantern');
    await capture(lantern, 'lantern-off');
    const sound = lantern.getByRole('button', { name: 'Mute pull-cord click sound' });
    const soundBefore = await sound.boundingBox();
    await sound.click();
    assert.equal(await hit[2].getAttribute('aria-pressed'), 'false');
    const box = await hit[2].boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    assert.equal(await hit[2].getAttribute('data-pulling'), 'true');
    await page.waitForFunction(() => {
      const cord = document.querySelector('.lantern-stage button[aria-label*="preview toggle"] svg > g:nth-of-type(2)');
      return new DOMMatrix(getComputedStyle(cord).transform).m42 === 15;
    });
    await page.mouse.up();
    assert.equal(await hit[2].getAttribute('aria-pressed'), 'true');
    const soundAfter = await lantern.getByRole('button', { name: 'Unmute pull-cord click sound' }).boundingBox();
    assert.equal(soundBefore.height, soundAfter.height);
    await capture(lantern, 'lantern-on');
    if (!baseline) {
      assert.deepEqual(await page.locator('.lib-art-scale').evaluateAll(nodes => nodes.map(el => el.getAttribute('data-preview-scale'))), scale);
      assert.ok(Math.abs(expanded.ratio - .72) < .025, String(expanded.ratio));
      assert.ok(Math.abs(tiltHover.ratio - .72) < .03, String(tiltHover.ratio));
      assert.ok(Math.abs(lamp.ratio - .8) < .03, String(lamp.ratio));
      for (const result of [cloudIdle, expanded, tiltIdle, tiltHover, lamp]) assert.ok(result.contained);
      for (const width of [820, 375, 320]) {
        await page.setViewportSize({ width, height: 880 });
        for (const card of cards) {
          await card.locator('.lib-art-frame').waitFor();
          const frame = await card.boundingBox();
          assert.ok(frame.width <= width);
          assert.ok(Math.abs(frame.height - frame.width * .75) <= 1);
        }
      }
    }
    console.log(engine, baseline ? 'before' : 'after', 'occupancy', JSON.stringify({ cloudIdle, expanded, tiltIdle, tiltHover, lamp }));
  } finally {
    await context.close();
    await new Promise(resolve => app.httpServer.close(resolve));
  }
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
  try {
    if (process.env.CAC_QA_BASELINE_DIR) await check(engine.name(), browser, process.env.CAC_QA_BASELINE_DIR, true);
    await check(engine.name(), browser, process.env.CAC_QA_BUILD_DIR || 'dist', false);
  } finally { await browser.close(); }
}
