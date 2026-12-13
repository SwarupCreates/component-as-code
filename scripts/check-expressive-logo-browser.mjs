import { selectVariant } from './variant-fixture.mjs';
import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { compare, comparePoints, screenPoints } from './svg-raster-comparison.mjs';

const logo = await readFile(new URL('./fixtures/logo.svg', import.meta.url), 'utf8');
const name = 'Expressive CAC Logo';
const stateNames = ['Default', 'Hover', 'Press'];
const engines = ['framer-motion', 'animejs', 'css'];

function controls(page) {
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const board = page.locator('.artboard');
  const deselect = () => board.click({ position: { x: 24, y: 70 } });
  const card = page.getByRole('article', { name, exact: true });
  const row = label => page.locator('.layer-row').filter({ has: page.getByText(label, { exact: true }) });
  const stored = () => page.evaluate(() => {
    const key = localStorage.getItem('cac.active-component-id.v1');
    const entries = JSON.parse(localStorage.getItem('cac.saved-components.v1'));
    return { id: key, project: entries.find(entry => entry.id === key).project, entries };
  });
  const saved = () => page.locator('.save-status[data-save-status="saved"]').waitFor({ state: 'attached' });
  const inspect = async () => {
    await card.getByRole('button', { name: 'Inspect & code' }).click();
    await page.waitForURL('**/#playground');
    await row('eye1').waitFor();
  };
  const crop = async () => {
    const area = await board.boundingBox();
    return page.screenshot({ animations: 'disabled', style: '.empty-board-hint { visibility:hidden !important }', clip: {
      x: Math.round(area.x + area.width / 2) - 205, y: Math.round(area.y + area.height / 2) - 150, width: 410, height: 300,
    } });
  };
  return { button, field, board, row, card, stored, saved, inspect, crop, deselect };
}

async function expectEyeHeight(page, eye, low, high, label) {
  const handle = await eye.elementHandle({ timeout: 5000 });
  try {
    await page.waitForFunction(({ node, low, high }) => {
      const height = node.getBBox().height;
      return height > low && height < high;
    }, { node: handle, low, high }, { timeout: 5000 });
  } catch (error) {
    throw new Error(label + ' expected eye height between ' + low + ' and ' + high +
      ', received ' + await handle.evaluate(node => node.getBBox().height), { cause: error });
  } finally {
    await handle.dispose();
  }
}

async function verifyMotion(page, surface, label, engine, reduced = false) {
  const eye = surface.locator('svg path').nth(3);
  await surface.scrollIntoViewIfNeeded();
  await page.mouse.move(10, 90);
  await expectEyeHeight(page, eye, 28.9, 29.1, label + ' neutral');
  await surface.hover({ position: { x: 18, y: 14 } });
  if (!reduced && engine !== 'css') await expectEyeHeight(page, eye, 26, 28.9, label + ' interpolation');
  await expectEyeHeight(page, eye, 24.7, 25.3, label + ' hover');
  await page.mouse.down();
  await expectEyeHeight(page, eye, 9.5, 16.5, label + ' press');
  await page.mouse.up();
  await expectEyeHeight(page, eye, 28.8, 29.2, label + ' spring return');

  await page.mouse.move(10, 90);
  await surface.hover({ position: { x: 18, y: 14 } });
  await page.mouse.down();
  await page.mouse.move(10, 90);
  await page.mouse.up();
  await surface.hover({ position: { x: 18, y: 14 } });
  await expectEyeHeight(page, eye, 24.7, 25.3, label + ' reentered hover');
  await page.mouse.move(10, 90);
  await expectEyeHeight(page, eye, 28.9, 29.1, label + ' final neutral');
  await page.waitForTimeout(250);
  const height = await eye.evaluate(node => node.getBBox().height);
  assert.ok(Math.abs(height - 29) <= 0.1, label + ' stayed neutral after the press timer');
}

async function checkFrames(context, origin, capture) {
  const page = await context.newPage();
  const c = controls(page);
  await page.goto(origin + '/#playground');
  const blank = await c.crop();
  await c.button('Import SVG').click();
  await c.field('Raw SVG markup').fill(logo);
  await c.button('Add SVG to canvas').click();
  for (const [label, size] of [['W', 294], ['H', 201]]) {
    await c.field(label).fill(String(size));
    await c.field(label).press('Enter');
  }
  await c.deselect();
  const imported = c.board.locator('.canvas-layer[data-layer-kind="icon"] svg path');
  const originalPoints = await screenPoints(imported);
  const original = await c.crop();
  await c.saved();
  const originalProject = await c.stored();

  await page.goto(origin + '/#library');
  await c.card.waitFor();
  const librarySurface = c.card.locator('.lib-playground-hit');
  await librarySurface.waitFor();
  for (const width of [1280, 821, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 950 });
    await page.waitForFunction(() => {
      const frame = document.querySelector('[data-component-id="expressive-cac-logo"] .lib-playground-frame').getBoundingClientRect();
      const hit = document.querySelector('[data-component-id="expressive-cac-logo"] .lib-playground-hit').getBoundingClientRect();
      return hit.width <= frame.width + 1 && hit.height <= frame.height + 1;
    });
    const cards = await page.locator('.lib-card').evaluateAll(elements => elements.map(card => {
      const stage = card.querySelector('.lib-preview-stage').getBoundingClientRect();
      return { width: stage.width, height: stage.height, top: stage.top,
        title: card.querySelector('h3').getBoundingClientRect().top,
        action: card.querySelector('.lib-inspect-btn').getBoundingClientRect().bottom };
    }));
    assert.equal(cards.length, 3);
    for (const card of cards) assert.ok(Math.abs(card.height - card.width * .75) <= 1, width + ' px card aspect');
    for (const a of cards) for (const b of cards.filter(card => Math.abs(card.top - a.top) <= 1)) {
      assert.ok(Math.abs(a.title - b.title) <= 1 && Math.abs(a.action - b.action) <= 1, width + ' px title/footer alignment');
    }
    if (capture && width === 375) await c.card.screenshot({ path: join(capture, 'expressive-cac-logo-library-375.png') });
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  await verifyMotion(page, librarySurface, 'Library', 'framer-motion', true);
  await librarySurface.focus();
  await librarySurface.press('Enter');
  await expectEyeHeight(page, librarySurface.locator('svg path').nth(3), 9.5, 16.5, 'keyboard press');
  await expectEyeHeight(page, librarySurface.locator('svg path').nth(3), 28.9, 29.1, 'keyboard return');
  await librarySurface.tap();
  await expectEyeHeight(page, librarySurface.locator('svg path').nth(3), 9.5, 16.5, 'touch press');
  await expectEyeHeight(page, librarySurface.locator('svg path').nth(3), 28.9, 29.1, 'touch return');
  await c.inspect();
  await c.saved();
  const template = await c.stored();
  assert.notEqual(template.id, originalProject.id);
  assert.deepEqual(template.entries.find(entry => entry.id === originalProject.id).project, originalProject.project);
  assert.deepEqual(template.project.states.map(state => state.name), stateNames);
  assert.equal(template.project.layers.length, 6);
  const paths = c.board.locator('.canvas-layer[data-layer-kind="path"] svg path');
  await paths.nth(4).waitFor({ state: 'attached' });
  await c.deselect();
  const neutral = await c.crop();
  const pointError = comparePoints(originalPoints, await screenPoints(paths));
  const rasterError = await compare(page, blank, original, neutral);
  assert.ok(pointError < .15, 'neutral geometry error ' + pointError);
  assert.ok(rasterError < .06, 'neutral RGB difference ' + rasterError);
  console.log('neutral logo fidelity', { pointError, rasterError });

  const authored = [original, neutral];
  for (const state of stateNames.slice(1)) {
    await selectVariant(page, state);
    await c.deselect();
    authored.push(await c.crop());
  }
  if (capture) {
    const hierarchy = await page.locator('.layer-list').screenshot({ animations: 'disabled' });
    const sheet = await context.newPage();
    await sheet.setViewportSize({ width: 1190, height: 860 });
    const labels = ['Original logo.svg', 'Default · editable logo group', 'Hover · curious', 'Press · surprised'];
    await sheet.setContent(`<style>body{margin:26px;font:15px system-ui;background:#f9f8f4;color:#21231d}main{display:grid;grid-template-columns:1fr 1fr 218px;gap:14px 26px}figure{margin:0}aside{grid-column:3;grid-row:1 / span 2}h1{font-size:25px}figcaption{margin:8px 0;font-weight:600}img{width:100%;border:1px solid #cac9c3;border-radius:8px}</style><h1>Expressive CAC Logo</h1><main>${authored.map((png, index) => `<figure><figcaption>${labels[index]}</figcaption><img src="data:image/png;base64,${png.toString('base64')}"></figure>`).join('')}<aside><figure><figcaption>Native hierarchy</figcaption><img src="data:image/png;base64,${hierarchy.toString('base64')}"></figure></aside></main>`);
    await sheet.screenshot({ path: join(capture, 'expressive-cac-logo-comparison.png') });
    await sheet.close();
  }

  await selectVariant(page, 'Hover');
  for (const layer of ['A', 'C1', 'C2', 'eye1', 'eye2']) {
    await c.row(layer).click();
    await c.button('Edit points').click();
    const anchor = page.locator('[data-vector-overlay="points"] [data-vector-anchor]').first();
    await anchor.waitFor();
    if (layer === 'eye1') {
      const eye = paths.nth(3);
      const before = await eye.getAttribute('d');
      const point = await anchor.boundingBox();
      await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
      await page.mouse.down();
      await page.mouse.move(point.x + point.width / 2 + 7, point.y + point.height / 2 - 5, { steps: 6 });
      await page.mouse.up();
      const edited = await eye.getAttribute('d');
      assert.notEqual(edited, before);
      await c.button('Undo (Ctrl+Z)').click();
      assert.equal(await eye.getAttribute('d'), before);
      await c.button('Redo (Ctrl+Shift+Z)').click();
      assert.equal(await eye.getAttribute('d'), edited);
    }
    await page.keyboard.press('Escape');
  }
  await c.saved();
  const edited = await c.stored();
  assert.notDeepEqual(edited.project.states[1].layers, template.project.states[1].layers);
  assert.deepEqual(edited.project.states[0].layers, template.project.states[0].layers);
  await page.reload();
  await c.row('eye1').waitFor();
  assert.deepEqual((await c.stored()).project, edited.project);
  await page.goto(origin + '/#library');
  await c.inspect();
  await c.saved();
  const fresh = await c.stored();
  assert.notEqual(fresh.id, edited.id);
  assert.deepEqual(fresh.project.states, template.project.states);
  assert.deepEqual(fresh.entries.find(entry => entry.id === edited.id).project, edited.project);
  await page.close();
}

async function checkEngines(context, origin) {
  const page = await context.newPage();
  const c = controls(page);
  await page.goto(origin + '/#library');
  await c.inspect();
  await c.button('Preview').click();
  for (const engine of engines) {
    await c.button('Export code').click();
    await chooseExportProjectEngine(page, engine);
    const pending = context.waitForEvent('page');
    await launchExportFixture(page);
    const tab = await pending;
    await tab.bringToFront();
    try {
      assert.equal(await tab.evaluate(() => window.origin), 'null');
      await verifyMotion(tab, tab.locator('main button'), engine + ' standalone', engine);
    } finally {
      await tab.close();
    }
    await page.bringToFront();
    await page.keyboard.press('Escape');
    await verifyMotion(page, c.board.locator('.preview-hit'), engine + ' Live Preview', engine);
  }
  await page.close();
}

const app = await preview({ preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const capture = engine === chromium && process.env.CAC_LOGO_SCREENSHOTS;
      if (capture) await mkdir(capture, { recursive: true });
      for (const check of [checkFrames, checkEngines]) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: check === checkFrames ? 'reduce' : 'no-preference', colorScheme: 'light', hasTouch: check === checkFrames });
        await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
        await check(context, origin, capture);
        await context.close();
      }
      console.log(engine.name() + ' passed Expressive CAC Logo');
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
