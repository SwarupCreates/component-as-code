import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 55">
  <defs><linearGradient id="ink"><stop stop-color="#267751"/><stop offset="1" stop-color="#754cc5"/></linearGradient></defs>
  <g><rect id="left" x="4" y="5" width="38" height="45" fill="#a63f2a"/>
  <rect id="right" x="55" y="5" width="38" height="45" fill="url(#ink)"/></g>
</svg>`;

async function check(page, origin) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      async writeText(value) { window.copiedHex = value; },
    } });
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const board = page.locator('.artboard');
  const layer = id => board.locator(`[data-layer-id=${JSON.stringify(id)}]`);
  const row = id => page.locator(`.layer-item[data-layer-id=${JSON.stringify(id)}] .layer-row`);
  const store = () => page.evaluate(() => {
    const id = localStorage.getItem('cac.active-component-id.v1');
    return JSON.parse(localStorage.getItem('cac.saved-components.v1')).find(entry => entry.id === id).project;
  });
  const saved = () => page.locator('.save-status[data-save-status="saved"]').waitFor({ state: 'attached' });
  const mode = page.locator('.inspector').getByLabel('Preserve original SVG colors', { exact: true });

  await page.goto(origin + '/#playground');
  await button('Import SVG').click();
  const markup = page.getByLabel('Raw SVG markup', { exact: true });
  await markup.fill('<svg viewBox="0 0 10 10"><rect width="3"></svg>');
  assert.ok(await button('Add SVG to canvas').isDisabled(), 'malformed XML must remain unimportable');
  assert.equal(await board.locator('[data-layer-id]').count(), 0);
  await markup.fill(source);
  await button('Add SVG to canvas').click();
  const id = await page.locator('.layer-item.is-selected').getAttribute('data-layer-id');
  const leftSvg = layer(id).locator('rect[id="left"]');
  const slot = page.locator('.selection-colors-group input.hex-input[value="#a63f2a"]');
  await slot.fill('#194cb9');
  await page.locator('.selection-colors-group h5').click();
  assert.equal(await leftSvg.evaluate(node => getComputedStyle(node).fill), 'rgb(25, 76, 185)');
  await saved();
  const original = await store();
  const editedSlot = page.locator('.selection-colors-group input.hex-input[value="#194cb9"]');
  await editedSlot.locator('xpath=following-sibling::button[1]').click();
  assert.equal(await page.evaluate(() => window.copiedHex), '#194cb9');
  assert.deepEqual(await store(), original);
  const inspector = page.locator('.inspector');
  for (const width of [240, 260, 280, 320, 375]) {
    await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
    const layout = await editedSlot.evaluate(input => {
      const row = input.closest('.color-hex-row');
      return { overflow: row.scrollWidth - row.clientWidth, valueWidth: input.clientWidth };
    });
    assert.ok(layout.overflow <= 1 && layout.valueWidth >= 56, width + ' px Selection Colors ' + JSON.stringify(layout));
  }
  await inspector.evaluate(node => { node.style.removeProperty('width'); });
  await mode.click();
  await button('Fill color').click();
  await button('Fill radial gradient').click();
  assert.ok(await layer(id).locator('radialGradient').count());
  const stopHex = await page.getByLabel('Fill stop 1 hex value', { exact: true }).inputValue();
  await button('Fill stop 1 color').click();
  await button('Copy Fill stop 1 HEX').click();
  assert.equal(await page.evaluate(() => window.copiedHex), stopHex);
  await mode.click();
  assert.equal(await leftSvg.evaluate(node => getComputedStyle(node).fill), 'rgb(25, 76, 185)');
  assert.equal(await page.locator('.selection-colors-group input.hex-input[value="#194cb9"]').count(), 1);
  await saved();
  assert.deepEqual((await store()).layers, original.layers, 'override mode must not rewrite source graphics');

  await button('Convert to editable layers').click();
  await button('Convert SVG').click();
  await saved();
  const converted = await store();
  const left = converted.layers.find(item => item.sourceSvgId === 'left');
  const right = converted.layers.find(item => item.sourceSvgId === 'right');
  assert.equal(left.kind, 'path');
  assert.equal(right.kind, 'path');
  assert.equal(left.parentId, right.parentId);
  const originalRight = converted.states[0].layers[right.id].fillPaint;
  assert.equal(originalRight.definition.kind, 'linear');
  assert.equal(converted.states[0].layers[left.id].fillPaint.color, '#194cb9');

  await row(left.id).click();
  await button('Fill color').click();
  await button('Fill radial gradient').click();
  await saved();
  const edited = await store();
  assert.equal(edited.states[0].layers[left.id].fillPaint.definition.kind, 'radial');
  assert.deepEqual(edited.states[0].layers[right.id].fillPaint, originalRight);
  assert.ok(await layer(left.id).locator('radialGradient').count());
  assert.ok(await layer(right.id).locator('linearGradient').count());
  const refs = await board.locator('svg defs :is(linearGradient,radialGradient)').evaluateAll(nodes => nodes.map(node => node.id));
  assert.equal(new Set(refs).size, refs.length, 'the sibling paint references must be independent');
}

const app = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      await check(await context.newPage(), origin);
      await context.close();
      console.log(engine.name() + ' passed malformed import, Selection Colors restoration and independent converted gradients');
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
