import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

const logo = await readFile(new URL('./fixtures/logo.svg', import.meta.url), 'utf8');
const tiles = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 200 100" preserveAspectRatio="xMaxYMid meet">
  <defs><linearGradient id="original"><stop stop-color="#ee912f"/><stop offset="1" stop-color="#5928b4"/></linearGradient>
  <mask id="cut"><rect x="10" y="20" width="200" height="100" fill="white"/><circle cx="45" cy="58" r="6" fill="black"/></mask></defs>
  <g opacity="0.8" mask="url(#cut)">
    <rect x="15" y="35" width="95" height="70" fill="url(#original)"/>
    <g transform="translate(210 20)"><g transform="scale(-1 2)">
      <rect x="5" y="7.5" width="95" height="35" fill="#27ad80" style="fill-opacity:0.9;stroke:#65298a;stroke-width:2"/>
    </g></g>
  </g>
</svg>`;

function driver(page) {
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const board = page.locator('.artboard');
  const selected = page.locator('.layer-item.is-selected');
  const row = id => page.locator(`.layer-item[data-layer-id=${JSON.stringify(id)}] .layer-row`);
  const art = id => board.locator(`.canvas-layer[data-layer-id=${JSON.stringify(id)}] > svg, .canvas-layer[data-layer-id=${JSON.stringify(id)}] > [data-artwork-reflection] > svg`);
  const makeImport = async markup => {
    await button('Import SVG').click();
    await field('Raw SVG markup').fill(markup);
    await button('Add SVG to canvas').click();
    return selected.getAttribute('data-layer-id');
  };
  const paint = async channel => {
    const swatch = button(channel + ' color');
    if (await swatch.getAttribute('aria-expanded') === 'false') await swatch.click();
  };
  const override = () => page.locator('.inspector').getByLabel('Preserve original SVG colors', { exact: true }).click();
  const update = async (name, value) => {
    await field(name).fill(String(value));
    await field(name).press('Enter');
  };
  const saved = () => page.locator('.save-status[data-save-status="saved"]').waitFor({ state: 'attached' });
  return { button, field, board, row, art, makeImport, paint, override, update, saved };
}

async function sample(page, svg, points) {
  const coordinates = await svg.evaluate((node, points) => points.map(([x, y]) => {
    const p = new DOMPoint(x, y).matrixTransform(node.getScreenCTM());
    return [Math.round(p.x), Math.round(p.y)];
  }), points);
  const png = await page.screenshot({ style: '.gradient-editor-overlay { visibility: hidden !important }' });
  return page.evaluate(async ({ image, coordinates }) => {
    const source = new Image();
    source.src = 'data:image/png;base64,' + image;
    await source.decode();
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0);
    return coordinates.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data).slice(0, 3));
  }, { image: png.toString('base64'), coordinates });
}

const distance = (a, b) => Math.max(...a.map((value, i) => Math.abs(value - b[i])));
const mainGradient = (svg, channel) => svg.locator(`[data-artwork-paint][style*="opacity: 1"] defs [id$="-${channel}"]`);

async function compareUntransformedReference(page, svg, points, actual) {
  await svg.evaluate(node => {
    const painted = node.querySelector('[data-artwork-paint] > g');
    const source = painted.querySelector('g');
    const rect = source.querySelector('rect').cloneNode();
    const root = node.querySelector('[data-artwork-paint] defs [id$="-fill"]');
    rect.setAttribute('fill', 'url(#' + root.id + ')');
    for (const [key, value] of Object.entries({ x: 110, y: 35, width: 95, height: 70 })) rect.setAttribute(key, String(value));
    source.style.display = 'none';
    painted.appendChild(rect).dataset.parityReference = '';
  });
  try {
    const expected = await sample(page, svg, points);
    return Math.max(...actual.map((pixel, i) => distance(pixel, expected[i])));
  } finally {
    await svg.evaluate(node => {
      node.querySelector('[data-parity-reference]').remove();
      node.querySelector('[data-artwork-paint] > g > g').style.removeProperty('display');
    });
  }
}

async function checkLogo(context, origin) {
  const page = await context.newPage();
  const c = driver(page);
  await page.goto(origin + '/#playground');
  const id = await c.makeImport(logo);
  await c.override();
  if (await c.button('Set Fill to none').getAttribute('aria-pressed') === 'false') await c.button('Set Fill to none').click();
  await c.paint('Stroke');
  await c.button('Stroke linear gradient').click();
  const svg = c.art(id);
  const paths = svg.locator('[data-artwork-paint] path');
  assert.equal(await paths.count(), 5);
  assert.equal(await paths.first().getAttribute('fill'), 'none');
  const refs = await paths.evaluateAll(nodes => nodes.map(node => {
    const id = node.getAttribute('stroke').slice(5, -1);
    return node.ownerDocument.getElementById(id)?.getAttribute('href');
  }));
  assert.equal(new Set(refs).size, 1);
  assert.match(refs[0], /-stroke$/);
  await c.field('Stroke stop track').click();
  await page.getByRole('button', { name: 'Stroke gradient settings', exact: true }).click();
  const gradient = mainGradient(svg, 'stroke');
  assert.equal(await gradient.locator('stop').count(), 3);
  const end = c.board.locator('[data-gradient-handle="end"]');
  const handle = await end.boundingBox();
  assert.ok(handle);
  const old = await gradient.getAttribute('x2');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x - 35, handle.y - 12, { steps: 7 });
  await page.mouse.up();
  const moved = await gradient.getAttribute('x2');
  assert.notEqual(old, moved);
  await c.button('Undo (Ctrl+Z)').click();
  assert.equal(await gradient.getAttribute('x2'), old);
  await c.button('Redo (Ctrl+Shift+Z)').click();
  assert.equal(await gradient.getAttribute('x2'), moved);
  await c.button('Convert to editable layers').click();
  await page.getByRole('status').getByText('whole-artwork gradient override', { exact: false }).waitFor();
  await page.keyboard.press('Escape');
  await c.row(id).click();
  for (const shortcut of ['ControlOrMeta+d', 'ControlOrMeta+v']) {
    await c.row(id).click();
    if (shortcut.endsWith('+v')) await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press(shortcut);
    const roots = c.board.locator('linearGradient[id$="-stroke"]');
    await roots.nth(1).waitFor({ state: 'attached' });
    assert.equal(new Set(await roots.evaluateAll(nodes => nodes.map(node => node.id))).size, 2);
    await c.button('Undo (Ctrl+Z)').click();
  }
  await page.getByRole('button', { name: /^File name:/ }).click();
  const title = page.getByRole('textbox', { name: /component file name/i });
  await title.fill('Gradient logo');
  await title.press('Enter');
  await c.saved();
  await page.reload();
  await gradient.waitFor({ state: 'attached' });
  assert.equal(await gradient.getAttribute('x2'), moved);
  await c.button('New component').click();
  await c.button('Create component').click();
  await c.button('My Files').click();
  await c.button('Open Gradient logo').click();
  assert.equal(await gradient.getAttribute('x2'), moved);
  await page.close();
}

async function checkTiles(context, origin, capture) {
  const page = await context.newPage();
  const c = driver(page);
  await page.goto(origin + '/#playground');
  const id = await c.makeImport(tiles);
  const svg = c.art(id);
  await c.update('W', 300);
  await c.update('H', 138);
  const inspect = page.locator('.inspector');
  const shots = [];
  const captureMode = async name => {
    if (!capture) return;
    await page.mouse.move(30, 80);
    const target = c.board.locator(`[data-layer-id=${JSON.stringify(id)}]`).first();
    const artwork = await target.screenshot({ animations: 'disabled', style: '.layer-selection-frame, .resize-handle, .gradient-editor-overlay { visibility:hidden !important }' });
    shots.push({ name, source: artwork.toString('base64') });
  };
  const points = [[65, 75], [155, 75], [107, 75], [113, 75], [45, 58]];
  const preserved = await sample(page, svg, points);
  await captureMode('Preserve');
  await c.override();
  if (await c.button('Set Stroke to none').getAttribute('aria-pressed') === 'false') await c.button('Set Stroke to none').click();
  await c.paint('Fill');
  await c.button('Fill solid').click();
  await c.field('Fill hex value').fill('#b31e55');
  await captureMode('Solid Override');
  await c.button('Fill linear gradient').click();
  await c.field('Fill stop 1 hex value').fill('#ed1b24');
  await c.button('Fill stop 2').click();
  await c.field('Fill stop 2 hex value').fill('#1737ed');
  await page.getByRole('button', { name: 'Fill gradient settings', exact: true }).click();
  await c.field('Fill gradient y2').fill('0');
  const linear = await sample(page, svg, points);
  const linearError = await compareUntransformedReference(page, svg, points, linear);
  assert.ok(linear[0][0] - linear[1][0] > 45, JSON.stringify(linear));
  assert.ok(linear[1][2] - linear[0][2] > 45, JSON.stringify(linear));
  assert.ok(linearError <= 4, 'linear gradient screen-space reference error ' + linearError);
  assert.ok(distance(linear[4], preserved[4]) <= 3, 'source mask preserved');
  await captureMode('Linear Override');
  await c.button('Fill radial gradient').click();
  const radial = await sample(page, svg, points);
  const radialError = await compareUntransformedReference(page, svg, points, radial);
  assert.ok(radialError <= 4, 'radial gradient screen-space reference error ' + radialError);
  assert.ok(radial[2][0] - radial[0][0] > 40, 'radial gradient must span both tiles');
  await captureMode('Radial Override');
  await c.field('Fill gradient opacity').fill('50');
  const faded = await sample(page, svg, points);
  assert.ok(distance(faded[0], linear[4]) < distance(radial[0], linear[4]), 'independent overall fill opacity');
  await c.field('Fill gradient opacity').fill('100');
  await c.paint('Stroke');
  await c.button('Stroke linear gradient').click();
  assert.equal(await mainGradient(svg, 'fill').count(), 1);
  assert.equal(await mainGradient(svg, 'stroke').count(), 1);
  await c.button('Set Stroke to none').click();
  assert.equal(await mainGradient(svg, 'stroke').count(), 0);
  await c.paint('Fill');
  if (!await c.field('Fill gradient cx').isVisible()) await page.getByRole('button', { name: 'Fill gradient settings', exact: true }).click();
  for (const width of [240, 260, 280, 320, 375]) {
    await inspect.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
    assert.ok(await inspect.evaluate((node, width) => {
      const panel = node.getBoundingClientRect();
      return Math.abs(panel.width - width) < 1 && [...node.querySelectorAll('.unified-paint :is(input,button,summary)')]
        .map(element => element.getBoundingClientRect()).filter(rect => rect.width > 0)
        .every(rect => rect.left >= panel.left - 1 && rect.right <= panel.right + 1);
    }, width), width + 'px inspector');
    if (capture && width === 240) {
      await inspect.locator('.unified-paint').first().screenshot({ path: join(capture, 'svg-artwork-paint-inspector-240.png'), animations: 'disabled' });
    }
  }
  await inspect.evaluate(node => node.style.removeProperty('width'));
  await c.override();
  const restored = await sample(page, svg, points);
  assert.ok(restored.every((pixel, i) => distance(pixel, preserved[i]) <= 3), 'Preserve restores the original multicolor and gradient paints');
  await c.override();
  assert.equal(await mainGradient(svg, 'fill').evaluate(node => node.tagName), 'radialGradient');
  await c.button('Preview').click();
  const previewSvg = c.board.locator('.preview-hit svg');
  await mainGradient(previewSvg, 'fill').waitFor({ state: 'attached' });
  const live = await sample(page, previewSvg, points);
  assert.ok(await compareUntransformedReference(page, previewSvg, points, live) <= 4 && live[2][0] - live[0][0] > 40, 'Live Preview radial continuity');
  await c.button('Export code').click();
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    await chooseExportProjectEngine(page, engine);
    const pending = context.waitForEvent('page');
    await launchExportFixture(page);
    const tab = await pending;
    await tab.bringToFront();
    try {
      const exported = tab.locator('main button svg');
      await exported.waitFor();
      assert.equal(await tab.evaluate(() => window.origin), 'null');
      assert.equal(await exported.locator('mask rect').getAttribute('fill'), 'white');
      const pixels = await sample(tab, exported, points);
      assert.ok(await compareUntransformedReference(tab, exported, points, pixels) <= 4 && pixels[2][0] - pixels[0][0] > 40, engine + ' radial continuity');
    } finally {
      await tab.close();
    }
  }
  if (capture) {
    const sheet = await context.newPage();
    await sheet.setViewportSize({ width: 800, height: 545 });
    await sheet.setContent(`<style>body{margin:28px;font:15px system-ui;background:#f6f5f1;color:#252621} h1{font-size:22px} main{display:grid;grid-template-columns:1fr 1fr;gap:18px} figure{margin:0} img{width:100%;border-radius:7px;background:white} figcaption{margin:5px 0 9px}</style><h1>Imported SVG paint modes</h1><main>${shots.map(({ name, source }) => `<figure><figcaption>${name}</figcaption><img src="data:image/png;base64,${source}"></figure>`).join('')}</main>`);
    await sheet.screenshot({ path: join(capture, 'svg-artwork-paint-modes.png') });
    await sheet.close();
  }
  console.log('tile pixels', { linear, radial, faded, linearError, radialError });
  await page.close();
}

async function checkTransitions(context, origin) {
  const page = await context.newPage();
  const c = driver(page);
  await page.goto(origin + '/#playground');
  const id = await c.makeImport(tiles);
  await c.button('Add state').click();
  await c.row(id).click();
  await c.override();
  await c.paint('Fill');
  await c.button('Fill linear gradient').click();
  await c.field('Fill stop 1 hex value').fill('#ef142b');
  await c.button('Fill stop 2').click();
  await c.field('Fill stop 2 hex value').fill('#1737ed');
  await page.getByRole('button', { name: 'Fill gradient settings', exact: true }).click();
  await c.field('Fill gradient x1').fill('25');
  await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
  await page.locator('.state-inline-name-btn').click();
  await c.field('State name').fill('Gradient');
  await c.field('State name').press('Enter');
  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await c.button('Add interaction').click();
  await chooseField(c.field('Interaction trigger').last(), 'while-hovering');
  await chooseField(c.field('Destination state').last(), { label: 'Gradient' });
  await chooseField(c.field('Transition easing').last(), 'linear');
  await c.field('Transition duration ms').last().fill('1200');

  const verify = async (target, selector, engine, compatible = false) => {
    const trigger = target.locator(selector);
    const gradient = trigger.locator('linearGradient[id$="-fill"]').first();
    const mid = async condition => {
      try {
        await target.waitForFunction(({ selector, condition }) => {
      const gradient = document.querySelector(selector + ' linearGradient[id$="-fill"]');
      const opacity = gradient ? Number(getComputedStyle(gradient.closest('[data-artwork-paint]').parentElement).opacity) : 0;
      const x = Number(gradient?.getAttribute('x1'));
        return condition === 'mid' ? opacity > 0.15 && opacity < 0.85 : condition === 'back' ? opacity < 0.08
          : condition === 'settled' ? opacity > 0.95
        : condition === 'in' ? x > 20 && x < 54 : condition === 'return' ? x < 18 : x === 60;
        }, { selector, condition }, { timeout: 5000 });
      } catch (error) {
        const current = await trigger.evaluate(node => ({ hover: node.matches(':hover'), html: node.querySelector('svg')?.outerHTML.slice(0, 3600) }));
        throw new Error(`${engine} ${condition} ${JSON.stringify(current)}`, { cause: error });
      }
    };
    if (compatible) {
      await gradient.waitFor({ state: 'attached' });
      assert.equal(Number(await gradient.getAttribute('x1')), 10, engine);
    }
    await target.mouse.move(12, 12);
    await trigger.hover({ position: { x: 8, y: 4 } });
    await mid(compatible ? engine === 'css' ? 'snap' : 'in' : 'mid');
    if (compatible) {
      await target.waitForFunction(selector => {
        const stop = document.querySelector(selector + ' linearGradient[id$="-fill"] stop');
        const rgb = getComputedStyle(stop).stopColor.match(/\d+/g)?.map(Number);
        return rgb && rgb[0] > 30 && rgb[0] < 230 && rgb[1] > 20 && rgb[1] < 151;
      }, selector, { timeout: 5000 });
    }
    await target.mouse.move(12, 12);
    await target.waitForTimeout(65);
    await trigger.hover({ position: { x: 8, y: 4 } });
    await mid(compatible ? 'snap' : 'settled');
    await target.mouse.move(12, 12);
    await mid(compatible ? 'return' : 'back');
  };

  await c.button('Preview').click();
  await verify(page, '.artboard .preview-hit', 'Live Preview');
  await c.button('Export code').click();
  async function verifyStandalone(compatible) {
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await chooseExportProjectEngine(page, engine);
      const pending = context.waitForEvent('page');
      await launchExportFixture(page);
      const tab = await pending;
      await tab.bringToFront();
      try {
        await verify(tab, 'main button', engine, compatible);
      } finally {
        await tab.close();
      }
      await page.bringToFront();
      await page.keyboard.press('Escape');
      await verify(page, '.artboard .preview-hit', engine, compatible);
      await c.button('Export code').click();
    }
  }
  await verifyStandalone(false);
  await page.keyboard.press('Escape');
  await c.button('Design').click();
  await page.getByRole('tab', { name: 'Design', exact: true }).click();
  await c.row(id).click();
  await c.override();
  await c.paint('Fill');
  await c.button('Fill linear gradient').click();
  await c.field('Fill stop 1 hex value').fill('#119d39');
  await c.button('Preview').click();
  await c.button('Export code').click();
  await verifyStandalone(true);
  await page.close();
}

async function checkPickerInputs(context, origin, capture) {
  const page = await context.newPage();
  const c = driver(page);
  await page.goto(origin + '/#playground');
  const id = await c.makeImport(tiles);
  await c.override();
  await c.button('Fill color').tap();
  await c.button('Fill radial gradient').tap();
  await c.field('Fill stop track').tap();
  const stops = mainGradient(c.art(id), 'fill').locator('stop');
  assert.equal(await stops.count(), 3);
  await c.button('Fill stop 3').focus();
  await page.keyboard.press('Delete');
  assert.equal(await stops.count(), 2);
  await c.field('Fill stop track').click();
  assert.equal(await stops.count(), 3);
  const inspector = page.locator('.inspector');
  await inspector.evaluate(node => { node.style.width = '240px'; });
  const checkTheme = async name => {
    await c.paint('Fill');
    const picker = inspector.locator('.unified-paint').first();
    assert.ok(await picker.evaluate(node => node.scrollWidth <= node.clientWidth + 1), name);
    if (capture) await picker.screenshot({ path: join(capture, 'svg-artwork-paint-' + name + '.png'), animations: 'disabled' });
  };
  await c.button('Personalize theme').click();
  await c.button('Dark theme').click();
  await c.button('Close personalization panel').click();
  await checkTheme('dark');
  await c.button('Personalize theme').click();
  await c.button('Create custom theme').click();
  await c.field('Theme name').fill('SVG paint review');
  await c.field('Primary seed hex value').fill('#147d68');
  await c.field('Primary seed hex value').press('Enter');
  await c.button('Apply').click();
  await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
  await c.button('Close personalization panel').click();
  await checkTheme('custom');
  await page.close();
}

const app = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const capture = engine === chromium && process.env.CAC_SVG_PAINT_SCREENSHOTS;
      if (capture) await mkdir(capture, { recursive: true });
      const fixtures = [checkLogo, checkTiles, checkTransitions, checkPickerInputs];
      const selected = process.argv[2];
      assert.ok(!selected || fixtures.some(check => check.name === selected), 'Unknown artwork paint fixture');
      for (const check of fixtures.filter(check => !selected || check.name === selected)) {
        const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: check === checkTransitions ? 'no-preference' : 'reduce', colorScheme: 'light', hasTouch: check === checkPickerInputs });
        await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
        await check(context, origin, capture);
        await context.close();
      }
      console.log(engine.name() + ' passed ' + (selected ?? 'whole-artwork SVG paint'));
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
