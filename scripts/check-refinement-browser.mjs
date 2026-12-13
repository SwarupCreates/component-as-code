import { selectVariant } from './variant-fixture.mjs';
import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview } from 'vite';

async function readPixels(page, points) {
  const x = Math.floor(Math.min(...points.map(point => point[0])));
  const y = Math.floor(Math.min(...points.map(point => point[1])));
  const width = Math.ceil(Math.max(...points.map(point => point[0]))) - x + 1;
  const height = Math.ceil(Math.max(...points.map(point => point[1]))) - y + 1;
  const png = (await page.screenshot({ clip: { x, y, width, height } })).toString('base64');
  return page.evaluate(async ({ png, points }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + png;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const context = canvas.getContext('2d');
    context.drawImage(img, 0, 0);
    return points.map(([x, y]) => Array.from(context.getImageData(Math.round(x), Math.round(y), 1, 1).data));
  }, { png, points: points.map(point => [point[0] - x, point[1] - y]) });
}

async function checkTrimPixels(browser, resolveTrim) {
  const page = await browser.newPage({ viewport: { width: 340, height: 220 } });
  try {
    await page.setContent(`<style>body { margin: 0; background: white; }</style>
      <svg width="340" height="220">
        <defs><linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="40" x2="280"><stop stop-color="#008800"/><stop offset="1" stop-color="#000088"/></linearGradient></defs>
        <path id="line" class="shape-trim-stroke" pathLength="1" d="M 40 30 H 280" fill="none"
          stroke="#81972a" stroke-width="10" stroke-linecap="round"/>
        <path id="second" class="shape-trim-stroke" pathLength="1" d="M 40 70 H 280" fill="none" stroke="url(#ink)" stroke-width="10"/>
        <path id="closed" class="shape-trim-stroke" pathLength="1" d="M 40 110 H 280 V 180 H 40 Z" fill="none"
          stroke="black" stroke-width="10" stroke-linecap="round" stroke-linejoin="miter"/>
      </svg>`);
    const set = (id, span, position, cap, opacity) => page.locator(id).evaluate((path, data) => {
      const [trim, cap, opacity] = data;
      path.style.strokeDasharray = trim.dasharray;
      path.style.strokeDashoffset = trim.dashoffset;
      path.style.visibility = trim.visibility;
      if (cap) path.setAttribute('stroke-linecap', cap);
      if (opacity !== undefined) path.setAttribute('stroke-opacity', opacity);
    }, [resolveTrim({
      strokeTrimEnd: span,
      strokeTrimOffset: position > 1 ? position - 1 : position,
    }), cap, opacity]);
    const isInk = ([r, g, b]) => Math.min(r, g, b) < 245;
    const expectInk = async (points, expected, name) => {
      assert.deepEqual((await readPixels(page, points)).map(isInk), expected, name);
    };
    for (const cap of ['round', 'butt', 'square']) {
      for (const span of [0, 0.001, 0.25, 0.5, 0.75, 0.99, 1]) {
        await set('#line', span, 0, cap);
        await expectInk([[40, 30], [159, 30], [279, 30]], [
          span > 0, span >= 0.5, span === 1 || (span === 0.99 && cap !== 'butt'),
        ], cap + ' forward ' + span);
        await set('#line', span, 1 - span, cap);
        await expectInk([[41, 30], [161, 30], [279, 30]], [
          span === 1 || (span === 0.99 && cap !== 'butt'), span >= 0.5, span > 0,
        ], cap + ' reverse ' + span);
      }
    }
    for (const offset of [0.8, -0.2, 1.8]) {
      await set('#line', 0.4, offset, 'round');
      await expectInk([[48, 30], [155, 30], [272, 30]], [true, false, true], 'wrapped window ' + offset);
    }
    await set('#line', 0, 0.5);
    await set('#closed', 0.25, 0);
    await set('#second', 0.5, 0);
    await expectInk([[160, 30], [160, 110], [160, 180], [64, 70], [265, 70]], [false, true, false, true, false], 'empty, closed and gradient contours');
    await set('#closed', 1, 0.5);
    await expectInk([[36, 106]], [true], 'full trim preserves miter join');
    await set('#line', 0.75, 0, 'round', 0.5);
    const halfInk = (await readPixels(page, [[100, 30]]))[0];
    assert.ok(Math.abs(halfInk[0] - 192) < 3, 'explicit stroke opacity remains independent');
  } finally {
    await page.close();
  }
}

async function checkEditor(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    await page.goto(origin + '/#playground');
    const board = page.locator('.artboard');
    const bounds = await board.boundingBox();
    assert.ok(bounds);
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const click = (dx, dy) => page.mouse.click(x + dx, y + dy);
    const layers = board.locator('[data-layer-kind="path"]');
    const overlay = kind => board.locator('[data-vector-overlay="' + kind + '"]');
    const anchors = kind => overlay(kind).locator('[data-vector-anchor]');
    const selected = () => page.locator('.layer-panel .layer-item.is-selected').getAttribute('data-layer-id');
    const geometry = () => layers.first().locator('svg path').first().getAttribute('d');
    async function clickAnchor(locator) {
      const box = await locator.boundingBox();
      assert.ok(box);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
    async function point(fraction) {
      return layers.first().locator('svg path').last().evaluate((path, fraction) => {
        const point = path.getPointAtLength(path.getTotalLength() * fraction).matrixTransform(path.getScreenCTM());
        return [point.x, point.y];
      }, fraction);
    }
    await page.keyboard.press('p');
    await click(-120, -50);
    await page.mouse.move(x - 60, y - 70);
    await page.mouse.down();
    await page.mouse.move(x - 30, y - 60);
    await page.mouse.up();
    await click(35, -50);
    await page.keyboard.press('v');
    assert.equal(await layers.count(), 1);
    assert.equal(await board.getAttribute('data-canvas-cursor'), 'select');
    const id = await layers.first().getAttribute('data-layer-id');
    const initial = await geometry();

    const location = await point(0.48);
    await page.mouse.dblclick(...location);
    await overlay('points').waitFor();
    assert.equal(await anchors('points').count(), 3);
    await clickAnchor(anchors('points').first());
    const first = await anchors('points').first().getAttribute('data-vector-anchor');
    await page.keyboard.press('p');
    assert.equal(await anchors('draft').last().getAttribute('data-vector-anchor'), first);
    await click(-160, -80);
    await page.keyboard.press('p');
    assert.equal(await layers.count(), 1);
    assert.equal(await layers.first().getAttribute('data-layer-id'), id);
    const extended = await geometry();
    assert.notEqual(extended, initial);
    assert.equal(await anchors('points').nth(1).getAttribute('data-vector-anchor'), first);
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await geometry(), initial);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.equal(await geometry(), extended);
    await clickAnchor(anchors('points').last());
    await page.keyboard.press('p');
    await click(75, -55);
    await page.keyboard.press('Backspace');
    assert.equal(await geometry(), extended);
    await page.keyboard.press('p');
    await click(70, -20);
    await page.keyboard.press('Enter');
    assert.notEqual(await geometry(), extended);
    await page.keyboard.press('Escape');
    const shared = await geometry();
    await button('Add state').click();
    assert.equal(await page.getByLabel('Path geometry scope').count(), 0);
    await button('Edit points').click();
    await clickAnchor(anchors('points').last());
    await page.keyboard.press('p');
    await click(95, -80);
    await page.keyboard.press('v');
    const overridden = await geometry();
    assert.notEqual(overridden, shared);
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await geometry(), shared);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.equal(await geometry(), overridden);
    await selectVariant(page, 'Default');
    assert.equal(await geometry(), shared);

    for (let depth = 0; depth < 3; depth++) {
      await page.keyboard.press('ControlOrMeta+g');
      const angle = page.getByLabel('Rotation', { exact: true });
      await angle.fill(depth === 1 ? '-15' : '10');
      await angle.press('Tab');
      const scale = page.getByLabel('Scale', { exact: true });
      await scale.fill(depth === 1 ? '1.05' : '0.9');
      await scale.blur();
    }
    const groups = await board.locator('[data-layer-kind="group"]').evaluateAll(groups => groups.map(group => group.dataset.layerId));
    assert.equal(groups.length, 3);
    await button('Zoom in').click();
    let nested = await point(0.54);
    await page.mouse.click(...nested);
    assert.equal(await selected(), groups[0]);
    await page.mouse.down();
    await page.mouse.move(nested[0] + 2, nested[1]);
    await page.mouse.up();
    nested = await point(0.54);
    for (const target of [...groups, id]) {
      await page.mouse.click(...nested);
      assert.equal(await selected(), target);
      assert.equal(await overlay('points').count(), 0);
    }
    await page.mouse.click(...nested);
    await overlay('points').waitFor();
    assert.equal(await anchors('points').count(), 5);
    await page.keyboard.press('Escape');
    await page.keyboard.down('Control');
    await page.mouse.click(...nested);
    await page.keyboard.up('Control');
    assert.equal(await selected(), id);
    await page.keyboard.press('h');
    const layerName = page.getByRole('textbox', { name: 'Vector layer name' });
    await layerName.press('End');
    await layerName.press('v');
    assert.match(await layerName.inputValue(), /v$/);
    assert.equal(await board.getAttribute('data-canvas-cursor'), 'pan');
    await layerName.fill('Vector path');
    await layerName.blur();
    await page.keyboard.press('v');
    assert.equal(await board.getAttribute('data-canvas-cursor'), 'select');

    for (const key of ['Escape', 'Backspace']) {
      await page.keyboard.press('p');
      await click(110, 50);
      await click(160, 70);
      await page.keyboard.press(key);
      assert.equal(await layers.count(), 1);
    }
    await page.keyboard.press('p');
    await click(110, 50);
    await click(160, 70);
    await button('Export code').click();
    await page.locator('.export-code-box code').waitFor();
    assert.equal(await layers.count(), 2);
    await page.waitForFunction(() => {
      const activeId = localStorage.getItem('cac.active-component-id.v1');
      const items = JSON.parse(localStorage.getItem('cac.saved-components.v1') ?? '[]');
      const saved = items.find(item => item.id === activeId);
      return saved?.project.layers.filter(layer => layer.kind === 'path').length === 2;
    });
    await page.reload();
    await layers.nth(1).waitFor();
    assert.equal(await layers.count(), 2);
  } finally {
    await context.close();
  }
}

async function checkHandwriting(browser, origin, baseline) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    const field = name => page.getByLabel(name, { exact: true });
    await page.goto(origin + '/#playground');
    const board = page.locator('.artboard');
    const box = await board.boundingBox();
    assert.ok(box);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.keyboard.press('p');
    // Author one connected path through the editor, with dragged handles for the loops.
    for (const [dx, dy, hx = 0, hy = 0] of [
      [-180, -56], [-180, 38], [-156, -2, 17, 0], [-143, 34],
      [-110, 5, 12, -14], [-124, -12, -13, 0], [-131, 19, 0, 14], [-104, 32, 14, 0],
      [-76, -65, 13, -8], [-73, -27, -5, 10], [-77, 28, 10, 15], [-54, 29],
      [-25, -65, 13, -8], [-22, -25, -8, 10], [-28, 24, 11, 15], [-3, 29],
      [25, -11, 19, 0], [51, 11, 0, 15], [30, 36, -15, 0], [13, 14, 0, -12], [28, -10],
      [67, 23, 18, 11], [105, 26],
    ]) {
      await page.mouse.move(x + dx, y + dy);
      await page.mouse.down();
      if (hx || hy) await page.mouse.move(x + dx + hx, y + dy + hy);
      await page.mouse.up();
    }
    await page.keyboard.press('Enter');
    await button('Select tool (V)').click();
    await field('Stroke hex value').fill('#81972a');
    await field('Stroke thickness').fill('10');
    await field('Stroke end').fill('0');
    await button('Add state').click();
    await field('Stroke end').fill('100');
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    const authoredState = page.locator('.graph-node').last();
    assert.equal(await authoredState.locator('path[pathLength="1"]').count(), 1);
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await page.locator('.graph-node').first().click();
    await button('Add interaction').click();
    await chooseField(field('Interaction trigger').last(), 'while-hovering');
    await chooseField(field('Destination state').last(), { label: 'State 2' });
    await chooseField(field('Transition easing').last(), { label: 'Ease in' });
    await field('Transition duration ms').last().fill('1000');
    await button('Preview').click();

    async function sample(target, trigger, selector, retract) {
      if (retract) await target.mouse.move(1, 1);
      else await trigger.hover({ position: { x: 8, y: 8 } });
      const handle = await target.waitForFunction(selector => {
        const path = document.querySelector(selector);
        if (!path) return false;
        const style = getComputedStyle(path);
        const span = parseFloat(style.strokeDasharray);
        if (span < 0.25 || span > 0.55) return false;
        const points = [0.1, 1, 0.65, 0.85].map(fraction => {
          const point = path.getPointAtLength(path.getTotalLength() * fraction).matrixTransform(path.getScreenCTM());
          return [point.x, point.y];
        });
        return { points, opacity: Number(style.strokeOpacity), span, dash: style.strokeDasharray };
      }, selector);
      const { points, opacity, span, dash } = await handle.jsonValue();
      const colors = await readPixels(target, points);
      const ink = ([r, g, b]) => g - b >= 20 && r - b >= 15;
      if (baseline) {
        assert.ok(opacity < 0.99, 'baseline animates a trim-only opacity guard');
        console.log('Baseline intermediate frame', retract ? 'retraction' : 'reveal', opacity, colors, colors.map(ink));
      } else {
        assert.equal(opacity, 1, 'trim leaves authored stroke opacity alone');
        const after = await target.locator(selector).evaluate(path => getComputedStyle(path).strokeDasharray);
        assert.deepEqual(colors.slice(0, 2).map(ink), [true, false],
          'visible ink with no detached terminal dot ' + JSON.stringify({ retract, span, dash, after, points, colors }));
      }
    }

    async function verify(target, trigger, selector) {
      await sample(target, trigger, selector, false);
      await target.waitForFunction(selector => {
        const style = getComputedStyle(document.querySelector(selector));
        return parseFloat(style.strokeDasharray) > 0.995;
      }, selector);
      await sample(target, trigger, selector, true);
    }
    await verify(page, board.locator('.preview-hit'), '.preview-hit path[pathLength="1"]');
    await button('Export code').click();
    for (const engine of baseline ? ['framer-motion'] : ['framer-motion', 'animejs', 'css']) {
      if (!baseline) await chooseExportProjectEngine(page, engine);
      const popup = context.waitForEvent('page');
      await launchExportFixture(page);
      const tab = await popup;
      await tab.bringToFront();
      await tab.locator('main path[pathLength="1"]').waitFor({ state: 'attached' });
      await verify(tab, tab.locator('main button'), 'main path[pathLength="1"]');
      await tab.close();
    }
    if (!baseline) {
      await page.keyboard.press('Escape');
      await button('Design').click();
      await page.getByRole('tab', { name: 'Design', exact: true }).click();
      await selectVariant(page, 'State 2');
      await field('Stroke opacity').fill('40');
      await button('Preview').click();
      await board.locator('.preview-hit').hover({ position: { x: 8, y: 8 } });
      await page.waitForFunction(() => {
        const stroke = document.querySelector('.preview-hit path[pathLength="1"]');
        const style = getComputedStyle(stroke);
        const span = parseFloat(style.strokeDasharray);
        return span > 0.15 && span < 0.85 && /^rgba\(/.test(style.stroke) && !style.stroke.endsWith(', 0.4)');
      });
      await page.mouse.move(1, 1);
      await board.locator('.preview-hit').hover({ position: { x: 8, y: 8 } });
      await page.waitForFunction(() => {
        const style = getComputedStyle(document.querySelector('.preview-hit path[pathLength="1"]'));
        return parseFloat(style.strokeDasharray) > 0.995 && style.stroke.endsWith(', 0.4)');
      });
      await page.mouse.move(1, 1);
      await page.waitForFunction(() => {
        const style = getComputedStyle(document.querySelector('.preview-hit path[pathLength="1"]'));
        return parseFloat(style.strokeDasharray) === 0 && style.visibility === 'hidden' && style.stroke === 'rgb(129, 151, 42)';
      });
    }
  } finally {
    await context.close();
  }
}

const baseline = process.env.CAC_TRIM_BASELINE_DIR;
const modules = baseline ? null : await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
const resolveTrim = modules && (await modules.ssrLoadModule('/src/playground/strokeTrim.ts')).resolveStrokeTrim;
const site = await preview({
  build: { outDir: baseline ?? process.env.CAC_REFINEMENT_DIST ?? 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      if (!baseline) {
        await checkTrimPixels(browser, resolveTrim);
        await checkEditor(browser, origin);
      }
      await checkHandwriting(browser, origin, Boolean(baseline));
      console.log((baseline ? 'Reproduced baseline handwriting in ' : 'Passed Batch 5.1 trim pixels, Pen continuation, tool completion, nested selection and exported handwriting in ') + engine.name());
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
  await modules?.close();
}
