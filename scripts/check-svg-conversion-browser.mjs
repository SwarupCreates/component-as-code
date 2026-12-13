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
const mixed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">
  <defs>
    <linearGradient id="ink"><stop stop-color="#ce583f"/><stop offset="1" stop-color="#3842cb"/></linearGradient>
    <mask id="mask"><rect width="120" height="90" fill="white"/><circle cx="10" cy="10" r="4" fill="black"/></mask>
  </defs>
  <g id="art" opacity=".85" transform="translate(8 5) rotate(8)" stroke="#292947" stroke-width="2" stroke-linejoin="bevel">
    <rect id="editable" width="36" height="25" x="10" y="16" fill="url(#ink)"/>
    <g id="arc-mask" mask="url(#mask)">
      <path d="M12 44 A20 14 0 0 1 53 46" fill="none"/>
      <text x="10" y="56" font-size="7" stroke="none" fill="black">SVG</text>
    </g>
    <g id="linked"><path id="linked-shape" d="M60 18h18v10H60Z" fill="#239075"/>
      <use href="#linked-shape" x="10" y="12"/></g>
    <polygon id="mirror" points="65,30 88,32 87,52" transform="translate(180) scale(-1 1)" fill="#e98d37"/>
  </g>
</svg>`;

function controls(page) {
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const board = page.locator('.artboard');
  const row = (id) => page.locator('.layer-item[data-layer-id=' + JSON.stringify(id) + '] .layer-row');
  const layer = (id) => board.locator('.canvas-layer[data-layer-id=' + JSON.stringify(id) + ']');
  const update = async (name, value) => { await field(name).fill(String(value)); await field(name).press('Enter'); };
  const importSvg = async markup => {
    await button('Import SVG').click();
    await field('Raw SVG markup').fill(markup);
    await button('Add SVG to canvas').click();
    return page.locator('.layer-item.is-selected').getAttribute('data-layer-id');
  };
  const deselect = () => board.click({ position: { x: 24, y: 70 } });
  const project = () => page.evaluate(() => {
    const key = localStorage.getItem('cac.active-component-id.v1');
    return JSON.parse(localStorage.getItem('cac.saved-components.v1')).find(item => item.id === key).project;
  });
  const saved = () => page.locator('.save-status[data-save-status="saved"]').waitFor({ state: 'attached' });
  const crop = async () => {
    const area = await board.boundingBox();
    return page.screenshot({ animations: 'disabled', style: '.empty-board-hint { visibility:hidden !important }', clip: {
      x: Math.round(area.x + area.width / 2) - 205, y: Math.round(area.y + area.height / 2) - 150, width: 410, height: 300,
    } });
  };
  return { button, board, row, layer, update, importSvg, deselect, project, saved, crop };
}

async function checkLogo(context, origin, takeComparison) {
  const page = await context.newPage();
  const c = controls(page);
  await page.goto(origin + '/#playground');
  const blank = await c.crop();
  const logoId = await c.importSvg(logo);
  await c.update('W', 294);
  await c.update('H', 201);
  await c.deselect();
  const original = await c.crop();
  const originalPoints = await screenPoints(c.layer(logoId).locator('svg path'));
  await c.row(logoId).click();
  await c.button('Add state').click();
  await c.update('X', 12);
  await c.update('Rotation', 17);
  await c.update('Scale', 0.82);
  await c.update('W', 320);
  await c.update('Layer opacity', 75);
  await c.button('Flip horizontal').click();
  await c.saved();
  const source = await c.project();
  await c.deselect();
  const beforeVariant = await c.crop();
  const variantPoints = await screenPoints(c.layer(logoId).locator('svg path'));
  await c.row(logoId).click();
  await c.button('Convert to editable layers').click();
  const section = page.locator('.svg-conversion');
  await section.getByRole('status').getByText('5 editable paths', { exact: false }).waitFor();
  for (const width of [240, 260, 280, 320, 375]) {
    const inspector = page.locator('.inspector');
    await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
    assert.ok(await section.evaluate(node => {
      const frame = node.getBoundingClientRect();
      return [...node.querySelectorAll('button')].every(button => {
        const box = button.getBoundingClientRect();
        return box.left >= frame.left - 1 && box.right <= frame.right + 1;
      });
    }), width + ' px');
  }
  await page.locator('.inspector').evaluate(node => { node.style.removeProperty('width'); });
  await c.button('Cancel').click();
  assert.deepEqual(await c.project(), source);
  await c.button('Convert to editable layers').click();
  await c.button('Convert SVG').click();
  assert.equal(await c.row(logoId).getAttribute('aria-pressed'), 'true');
  await c.saved();
  const converted = await c.project();
  const native = converted.layers.filter(layer => layer.kind === 'path');
  const sourceGroup = converted.layers.find(layer => layer.sourceSvgId === 'logo');
  assert.deepEqual(sourceGroup.childrenIds, native.map(layer => layer.id));
  assert.deepEqual(native.map(node => node.name), ['A', 'C1', 'C2', 'eye1', 'eye2']);
  assert.deepEqual(await page.locator('.layer-item[data-layer-kind="path"] .layer-name').allTextContents(),
    ['eye2', 'eye1', 'C2', 'C1', 'A']);
  assert.deepEqual(converted.states.map(state => state.layers[logoId]), source.states.map(state => state.layers[logoId]));
  for (const node of native) {
    const props = converted.states[0].layers[node.id];
    assert.equal(props.strokeWidth, 16);
    assert.deepEqual(props.strokePaint, { kind: 'solid', color: '#000000', opacity: 1 });
    assert.equal(props.strokeLinejoin, node.name.startsWith('eye') ? 'miter' : 'bevel');
    assert.equal(props.fillPaint.kind, 'none');
  }
  await c.deselect();
  const nativePaths = c.layer(logoId).locator('.canvas-layer[data-layer-kind="path"] svg path');
  const variantPixels = comparePoints(variantPoints, await screenPoints(nativePaths));
  assert.ok(variantPixels < 0.15, 'variant coordinate difference ' + variantPixels);
  const variantDelta = await compare(page, blank, beforeVariant, await c.crop());
  assert.ok(variantDelta < 0.06, 'variant raster difference ' + variantDelta);
  await c.button('Undo (Ctrl+Z)').click();
  await c.saved();
  assert.deepEqual(await c.project(), source);
  await c.button('Redo (Ctrl+Shift+Z)').click();
  await c.saved();
  assert.deepEqual(await c.project(), converted);
  await selectVariant(page, 'Default');
  await c.deselect();
  const convertedImage = await c.crop();
  const basePixels = comparePoints(originalPoints, await screenPoints(nativePaths));
  assert.ok(basePixels < 0.15, 'logo coordinate difference ' + basePixels);
  const baseDelta = await compare(page, blank, original, convertedImage);
  if (takeComparison) {
    const capture = await context.newPage();
    await capture.setViewportSize({ width: 920, height: 490 });
    const panels = [original, convertedImage].map((png, i) =>
      `<article><h2>${i ? 'Converted native paths' : 'Original imported SVG'}</h2><img width="410" height="300" src="data:image/png;base64,${png.toString('base64')}"><p>${i ? 'A · C1 · C2 · eye1 · eye2' : 'Repository logo.svg fixture'}</p></article>`);
    await capture.setContent(`<style>body{margin:30px;font:15px system-ui;color:#172330;background:#faf9f6} h1{font-size:24px} h2{font-size:16px} main{display:flex;gap:24px} img{border:1px solid #bfc8ce;border-radius:8px}</style><h1>CAC logo conversion</h1><main>${panels.join('')}</main>`);
    await capture.screenshot({ path: join(takeComparison, 'logo-conversion.png') });
    await capture.close();
  }
  assert.ok(baseDelta < 0.06, 'logo raster difference ' + baseDelta);
  for (const node of native) {
    await c.row(node.id).click();
    await c.button('Edit points').click();
    const anchor = page.locator('[data-vector-overlay="points"] [data-vector-anchor]').first();
    await anchor.waitFor();
    if (node.name === 'A') {
      const beforePath = await c.layer(node.id).locator('svg path').first().getAttribute('d');
      const box = await anchor.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 8, box.y + box.height / 2 - 5, { steps: 5 });
      await page.mouse.up();
      assert.notEqual(await c.layer(node.id).locator('svg path').first().getAttribute('d'), beforePath);
      await c.button('Undo (Ctrl+Z)').click();
    }
    await page.keyboard.press('Escape');
  }
  await c.row(logoId).click();
  await page.keyboard.press('ControlOrMeta+d');
  await c.board.locator('.canvas-layer[data-layer-kind="path"]').nth(9).waitFor();
  await page.keyboard.press('ControlOrMeta+z');
  await c.row(logoId).click();
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await c.board.locator('.canvas-layer[data-layer-kind="path"]').nth(9).waitFor();
  await page.keyboard.press('ControlOrMeta+z');
  await c.saved();
  await page.reload();
  await c.layer(logoId).waitFor();
  assert.equal(await c.board.locator('.canvas-layer[data-layer-kind="path"]').count(), 5);
  await page.getByRole('button', { name: /^File name:/ }).click();
  const title = page.getByRole('textbox', { name: /component file name/i });
  await title.fill('Converted logo');
  await title.press('Enter');
  await c.saved();
  await c.button('New component').click();
  await c.button('Create component').click();
  await c.button('My Files').click();
  await c.button('Open Converted logo').click();
  await c.layer(logoId).waitFor();
  assert.equal(await c.board.locator('.canvas-layer[data-layer-kind="path"]').count(), 5);
  console.log('logo differences', { baseDelta, variantDelta, basePixels, variantPixels });
  await page.close();
}

async function checkMixed(context, origin, capture) {
  const page = await context.newPage();
  const c = controls(page);
  await page.goto(origin + '/#playground');
  const blank = await c.crop();
  const id = await c.importSvg(mixed);
  await c.update('W', 240);
  await c.update('H', 180);
  await c.deselect();
  const original = await c.crop();
  await c.row(id).click();
  await c.button('Convert to editable layers').click();
  await page.getByRole('status').getByText('2 editable paths', { exact: false }).waitFor();
  await c.button('Convert SVG').click();
  await c.saved();
  const model = await c.project();
  const fallback = model.layers.filter(layer => layer.graphic?.preservedReason);
  assert.deepEqual(fallback.map(layer => layer.sourceSvgId), ['arc-mask', 'linked']);
  assert.equal(model.states[0].layers[model.layers.find(layer => layer.sourceSvgId === 'editable').id].fillPaint.definition.kind, 'linear');
  for (const item of fallback) {
    const svg = c.layer(item.id).locator('svg').first();
    if (item.sourceSvgId === 'linked') {
      const ref = await svg.locator('use').getAttribute('href');
      assert.ok(ref.startsWith('#') && ref !== '#linked-shape');
      assert.equal(await svg.locator('[id=' + JSON.stringify(ref.slice(1)) + ']').count(), 1);
    } else {
      const used = await svg.locator('g[mask]').getAttribute('mask');
      assert.match(used, /^url\(#.+-mask\)$/);
    }
  }
  await c.deselect();
  const delta = await compare(page, blank, original, await c.crop());
  assert.ok(delta < 0.065, 'mixed raster difference ' + delta);
  await c.button('Export code').click();
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    await chooseExportProjectEngine(page, engine);
    const popup = context.waitForEvent('page');
    await launchExportFixture(page);
    const tab = await popup;
    await tab.locator('main button svg use').first().waitFor({ state: 'attached' });
    assert.ok(await tab.locator('main button svg linearGradient').count(), engine);
    assert.ok(await tab.locator('main button svg use').evaluateAll(nodes => nodes.every(node => {
      const ref = node.getAttribute('href')?.slice(1);
      return ref && [...node.ownerSVGElement.querySelectorAll('[id]')].some(candidate => candidate.id === ref);
    })), engine + ' scoped use targets');
    assert.equal(await tab.evaluate(() => window.origin), 'null');
    await tab.close();
  }
  await page.keyboard.press('Escape');
  const arcOnly = await c.importSvg('<svg viewBox="0 0 100 60"><path d="M10 15 A35 20 0 0 1 90 15" fill="none" stroke="black"/></svg>');
  await c.button('Convert to editable layers').click();
  await page.getByRole('status').getByText('No geometry can be converted safely.', { exact: false }).waitFor();
  assert.equal(await c.layer(arcOnly).getAttribute('data-layer-kind'), 'icon');
  assert.equal(await c.button('Convert SVG').count(), 0);
  const inspector = page.locator('.inspector');
  await inspector.evaluate(node => { node.style.width = '240px'; });
  const checkTheme = async name => {
    const details = inspector.locator('.svg-conversion');
    assert.ok(await details.evaluate(node => node.scrollWidth <= node.clientWidth + 1), name);
    if (capture) await details.screenshot({ path: join(capture, 'conversion-' + name + '.png'), animations: 'disabled' });
  };
  await checkTheme('light');
  await c.button('Personalize theme').click();
  await c.button('Dark theme').click();
  await c.button('Close personalization panel').click();
  await checkTheme('dark');
  await c.button('Personalize theme').click();
  await c.button('Create custom theme').click();
  await page.getByLabel('Theme name').fill('SVG conversion review');
  await page.getByLabel('Primary seed hex value').fill('#147d68');
  await page.getByLabel('Primary seed hex value').press('Enter');
  await c.button('Apply').click();
  await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
  await c.button('Close personalization panel').click();
  await checkTheme('custom');
  await c.button('Close').focus();
  await page.keyboard.press('Escape');
  assert.equal(await c.button('Convert to editable layers').getAttribute('aria-expanded'), 'false');
  console.log('mixed RGB difference', delta);
  await page.close();
}

const app = await preview({ preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce', colorScheme: 'light' });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      const capture = engine === chromium && process.env.CAC_SVG_CONVERSION_SCREENSHOTS;
      if (capture) await mkdir(capture, { recursive: true });
      await checkLogo(context, origin, capture);
      await context.close();
      const mixedContext = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce', colorScheme: 'light' });
      await mixedContext.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      await checkMixed(mixedContext, origin, capture);
      await mixedContext.close();
      console.log(engine.name() + ' passed SVG conversion editor integration');
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
