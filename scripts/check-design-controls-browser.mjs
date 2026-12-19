import { selectVariant } from './variant-fixture.mjs';
import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import { chooseField, fieldValue } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

async function drag(page, locator, dx, dy) {
  const box = await locator.boundingBox();
  assert.ok(box);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}

async function checkGradients(context, origin) {
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const openPaint = async title => {
    const swatch = button(title + ' color');
    if (await swatch.getAttribute('aria-expanded') === 'false') await swatch.click();
  };
  const board = page.locator('.artboard');
  const rectangle = page.locator('.layer-item[data-layer-kind="shape"] .layer-row');
  const fill = board.locator('linearGradient');
  const stroke = board.locator('radialGradient');
  await page.goto(origin + '/#playground');
  // Wait for the entering workspace to be interactive before sending shortcuts.
  await board.click({ trial: true });
  const box = await board.boundingBox();
  assert.ok(box);
  await page.keyboard.press('r');
  await page.mouse.move(box.x + box.width / 2 - 90, box.y + box.height / 2 - 50);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 50);
  await page.mouse.up();
  await rectangle.waitFor();
  await openPaint('Fill');
  await button('Fill linear gradient').click();
  await field('Fill stop 1 hex value').fill('#000000');
  await field('Fill stop 1 opacity').fill('0');
  const strip = field('Fill stop track');
  const stripBox = await strip.boundingBox();
  await strip.click({ position: { x: stripBox.width / 2, y: stripBox.height / 2 } });
  await field('Fill stop 3 position').waitFor();
  assert.equal(await field('Fill stop 3 hex value').inputValue(), '#ffffff');
  assert.equal(Number(await field('Fill stop 3 opacity').inputValue()), 50);
  await drag(page, button('Fill stop 3'), 25, 0);
  assert.ok(Number(await field('Fill stop 3 position').inputValue()) > 55);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(Number(await field('Fill stop 3 position').inputValue()), 50);
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.ok(Number(await field('Fill stop 3 position').inputValue()) > 55);
  const thirdPosition = await field('Fill stop 3 position').inputValue();
  const third = button('Fill stop 3');
  const stopBox = await third.boundingBox();
  const cx = stopBox.x + stopBox.width / 2;
  const cy = stopBox.y + stopBox.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 20, cy, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await field('Fill stop 3 position').inputValue(), thirdPosition);
  assert.equal(await page.locator('.gradient-stop-marker button').count(), 3);
  await third.tap();
  assert.equal(await third.getAttribute('aria-pressed'), 'true');
  await button('Remove Fill stop 3').tap();
  assert.equal(await fill.locator('stop').count(), 2);
  await button('Fill stop 1').tap();
  assert.ok(await button('Remove Fill stop 1').isDisabled());
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await fill.locator('stop').count(), 3);
  assert.equal(await button('Remove Fill stop 1').isEnabled(), true);
  await button('Fill stop 3').press('Backspace');
  assert.equal(await fill.locator('stop').count(), 2);
  assert.equal(await rectangle.count(), 1);
  await button('Fill stop 1').press('Delete');
  assert.equal(await fill.locator('stop').count(), 2);
  assert.equal(await rectangle.count(), 1);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await fill.locator('stop').count(), 3);

  await rectangle.click();
  await page.keyboard.press('ControlOrMeta+g');
  const group = page.locator('.layer-item[data-layer-kind="group"] .layer-row');
  await group.waitFor();
  await field('Rotation').fill('28');
  await group.click();
  await page.keyboard.press('ControlOrMeta+g');
  await rectangle.click();
  await openPaint('Stroke');
  assert.equal(await button('Fill color').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('.unified-paint .spectrum-sv').count(), 1);
  await button('Stroke radial gradient').click();
  await field('Stroke stop 1 opacity').fill('70');
  await button('Add state').click();
  await rectangle.click();
  await button('Zoom in').click();
  await openPaint('Fill');
  await page.getByRole('button', { name: 'Fill gradient settings', exact: true }).click();
  const editFill = button('Edit fill gradient on canvas');
  if (await editFill.getAttribute('aria-pressed') !== 'true') await editFill.click();
  const xBefore = await fill.getAttribute('x2');
  const radius = await stroke.getAttribute('r');
  await drag(page, board.locator('[data-gradient-handle="end"]'), -38, -17);
  const xAfter = await fill.getAttribute('x2');
  assert.notEqual(xBefore, xAfter);
  assert.equal(await stroke.getAttribute('r'), radius);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await fill.getAttribute('x2'), xBefore);
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.equal(await fill.getAttribute('x2'), xAfter);
  const end = board.locator('[data-gradient-handle="end"]');
  const handle = await end.boundingBox();
  assert.ok(handle);
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x - 28, handle.y - 18, { steps: 6 });
  await page.waitForFunction(expected =>
    document.querySelector('.artboard linearGradient')?.getAttribute('x2') !== expected, xAfter);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await board.locator('[data-gradient-overlay]').count(), 0);
  assert.equal(await fill.getAttribute('x2'), xAfter);
  await page.reload();
  await rectangle.waitFor();
  await fill.waitFor({ state: 'attached' });
  assert.equal(await fill.getAttribute('x2'), xAfter);
  assert.equal(await fill.locator('stop').count(), 3);
  await button('Preview').click();
  await board.locator('.preview-hit linearGradient').waitFor({ state: 'attached' });
  await button('Export code').click();
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    await chooseExportProjectEngine(page, engine);
    const popup = context.waitForEvent('page');
    await launchExportFixture(page);
    const tab = await popup;
    await tab.bringToFront();
    try {
      await tab.locator('main button linearGradient').waitFor({ state: 'attached' });
      assert.equal(await tab.locator('main button linearGradient stop').count(), 3);
      assert.equal(await tab.locator('main button radialGradient').count(), 1);
      assert.equal(await tab.locator('[data-gradient-overlay]').count(), 0);
    } finally {
      await tab.close();
    }
  }
}

async function readStrokePixels(page, ink, distances) {
  const points = await ink.evaluate((path, distances) => distances.map(distance => {
    const { x, y } = path.getPointAtLength(distance).matrixTransform(path.getScreenCTM());
    return { x, y };
  }), distances);
  const x = Math.floor(Math.min(...points.map(point => point.x))) - 1;
  const y = Math.floor(Math.min(...points.map(point => point.y))) - 1;
  const width = Math.ceil(Math.max(...points.map(point => point.x)) - x) + 2;
  const height = Math.ceil(Math.max(...points.map(point => point.y)) - y) + 2;
  const data = (await page.screenshot({ clip: { x, y, width, height } })).toString('base64');
  return page.evaluate(async ({ data, points, x, y, width, height }) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return points.map(point => {
      const [r, g, b] = ctx.getImageData(Math.floor(point.x - x), Math.floor(point.y - y), 1, 1).data;
      return r > g + 70 && r > b + 70;
    });
  }, { data, points, x, y, width, height });
}

async function checkStrokePatterns(context, origin) {
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const board = page.locator('.artboard');
  await page.goto(origin + '/#playground');
  await board.waitFor();
  const box = await board.boundingBox();
  assert.ok(box);
  await page.keyboard.press('p');
  const x = box.x + box.width / 2 - 100;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x + 200, y);
  await page.keyboard.press('Enter');
  await button('Select tool (V)').click();
  await field('Stroke hex value').fill('#dd1111');
  await field('Stroke thickness').fill('8');
  await chooseField(field('Stroke cap'), 'butt');
  await chooseField(field('Stroke style'), 'dashed');
  await field('Dash length').fill('12');
  await field('Gap length').fill('12');
  await field('Stroke end').fill('40');
  const ink = board.locator('.shape-decorative-stroke');
  await ink.waitFor({ state: 'attached' });
  assert.equal(await ink.evaluate(path => getComputedStyle(path).strokeDasharray), '12px, 12px');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 18, 30, 102]), [true, false, true, false]);
  await chooseField(field('Stroke style'), 'dotted');
  assert.equal(await fieldValue(field('Stroke cap')), 'round');
  assert.equal(await field('Stroke cap').getByRole('button', { disabled: true }).count(), 3);
  assert.deepEqual(await readStrokePixels(page, ink, [13, 18, 25, 102]), [true, false, true, false]);
  await chooseField(field('Stroke style'), 'solid');
  assert.equal(await fieldValue(field('Stroke cap')), 'butt');
  await chooseField(field('Stroke style'), 'dashed');
  const direction = page.getByRole('group', { name: 'Stroke direction' });
  await direction.getByRole('button', { name: 'Reverse' }).click();
  assert.deepEqual(await readStrokePixels(page, ink, [78, 126, 138, 150]), [false, true, false, true]);
  await direction.getByRole('button', { name: 'Forward' }).click();
  await field('Stroke offset slider').press('Home');
  assert.equal(Number(await field('Stroke offset').inputValue()), -100);
  await field('Stroke offset slider').press('End');
  assert.equal(Number(await field('Stroke offset').inputValue()), 100);
  await field('Stroke offset slider').press('PageDown');
  await field('Stroke offset slider').press('PageDown');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 18, 78, 174]), [true, false, false, true]);
  await field('Stroke offset').fill('-20');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 18, 78, 174]), [true, false, false, true]);
  await field('Stroke end slider').press('Home');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 30, 174]), [false, false, false]);
  await field('Stroke offset').fill('0');
  await field('Stroke end').fill('40');
  await field('Stroke start slider').press('End');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 30, 50]), [false, false, false]);
  await field('Stroke start slider').press('Home');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 18, 30, 102]), [true, false, true, false]);
  await button('Add state').click();
  await page.locator('.layer-item[data-layer-kind="path"] .layer-row').click();
  await field('Stroke end').fill('100');
  await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
  await page.locator('.state-inline-name-btn').click();
  await field('State name').fill('Revealed');
  await field('State name').press('Enter');
  await page.locator('.graph-node').first().click();
  await button('Add interaction').click();
  await chooseField(field('Interaction trigger').last(), 'while-hovering');
  await chooseField(field('Destination state').last(), { label: 'Revealed' });
  await chooseField(field('Transition easing').last(), 'linear');
  await field('Transition duration ms').last().fill('1500');
  const verifyAnimatedPattern = async (target, trigger, selector, engine) => {
    const path = target.locator(selector + ' .shape-decorative-stroke');
    await path.waitFor({ state: 'attached' });
    assert.deepEqual(await readStrokePixels(target, path, [6, 18, 30, 102]), [true, false, true, false], engine);
    await trigger.hover({ position: { x: 8, y: 4 } });
    await target.waitForFunction(selector => {
      const dash = parseFloat(getComputedStyle(document.querySelector(selector + ' .shape-trim-stroke')).strokeDasharray);
      return dash > 0.6 && dash < 0.8;
    }, selector);
    assert.deepEqual(await readStrokePixels(target, path, [6, 18, 102, 198]), [true, false, true, false], engine + ' intermediate');
    await target.mouse.move(14, 14);
    await target.waitForFunction(selector =>
      parseFloat(getComputedStyle(document.querySelector(selector + ' .shape-trim-stroke')).strokeDasharray) < 0.405, selector);
    assert.deepEqual(await readStrokePixels(target, path, [6, 18, 30, 102]), [true, false, true, false], engine + ' interrupted return');
  };
  await button('Preview').click();
  await verifyAnimatedPattern(page, board.locator('.preview-hit'), '.artboard .preview-hit', 'Live Preview');
  await button('Export code').click();
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    await chooseExportProjectEngine(page, engine);
    const popup = context.waitForEvent('page');
    await launchExportFixture(page);
    const tab = await popup;
    await tab.bringToFront();
    try {
      await verifyAnimatedPattern(tab, tab.locator('main button'), 'main button', engine);
    } finally {
      await tab.close();
    }
  }
}

async function checkAlignment(context, origin) {
  const page = await context.newPage();
  const board = page.locator('.artboard');
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const rows = page.locator('.layer-item[data-layer-kind="shape"] .layer-row');
  await page.goto(origin + '/#playground');
  await board.waitFor();
  const box = await board.boundingBox();
  assert.ok(box);
  for (const [offsetX, offsetY, width, height] of [[-170, -40, 60, 40], [-30, 10, 90, 40], [115, -20, 45, 70]]) {
    await page.keyboard.press('r');
    const x = box.x + box.width / 2 + offsetX;
    const y = box.y + box.height / 2 + offsetY;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + width, y + height);
    await page.mouse.up();
  }
  assert.equal(await rows.count(), 3);
  const bounds = async () => {
    await board.evaluate(async element => {
      await new Promise(resolve => requestAnimationFrame(resolve));
      await Promise.allSettled(element.getAnimations({ subtree: true })
        .filter(animation => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map(animation => animation.finished));
    });
    const boxes = await board.locator('.canvas-layer[data-layer-kind="shape"]').evaluateAll(nodes => nodes.map(node => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return { left, right, top, bottom };
    }));
    return boxes.sort((a, b) => a.left - b.left);
  };
  const before = await bounds();
  await rows.first().click();
  await rows.last().click({ modifiers: ['Shift'] });
  assert.equal(await fieldValue(field('Alignment reference')), 'selection');
  await button('Distribute horizontal gaps').click();
  const spaced = await bounds();
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.08, `${a} != ${b}`);
  near(spaced[0].left, before[0].left);
  near(spaced[2].right, before[2].right);
  near(spaced[1].left - spaced[0].right, spaced[2].left - spaced[1].right);
  await button('Align top').click();
  const aligned = await bounds();
  near(aligned[0].top, aligned[1].top);
  near(aligned[1].top, aligned[2].top);
  await button('Rotate clockwise 90°').click();
  const rotated = await bounds();
  near(Math.max(...rotated.map(b => b.right)) - Math.min(...rotated.map(b => b.left)),
    Math.max(...aligned.map(b => b.bottom)) - Math.min(...aligned.map(b => b.top)));
  near(Math.max(...rotated.map(b => b.bottom)) - Math.min(...rotated.map(b => b.top)),
    aligned[2].right - aligned[0].left);
  await button('Undo (Ctrl+Z)').click();
  await button('Undo (Ctrl+Z)').click();
  near((await bounds())[1].top, spaced[1].top);
  await rows.first().click();
  await rows.nth(1).click({ modifiers: ['Shift'] });
  await page.keyboard.press('ControlOrMeta+g');
  await field('Rotation').fill('30');
  await rows.first().click();
  assert.equal(await fieldValue(field('Alignment reference')), 'parent');
  await chooseField(field('Alignment reference'), 'root');
  const top = Math.min(...(await bounds()).map(item => item.top));
  await button('Align top').click();
  near(Math.min(...(await bounds()).map(item => item.top)), top);
}

async function checkOrientation(context, origin) {
  const page = await context.newPage();
  const board = page.locator('.artboard');
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const group = page.locator('.layer-item[data-layer-kind="group"] .layer-row').first();
  const pathRow = page.locator('.layer-item[data-layer-kind="path"] .layer-row');
  const source = board.locator('[data-layer-kind="path"] .shape-vector-surface path').first();
  const readPoint = locator => locator.evaluate(async path => {
    await new Promise(resolve => requestAnimationFrame(resolve));
    await Promise.allSettled(path.closest('.artboard')?.getAnimations({ subtree: true })
      .filter(anim => anim.effect?.getComputedTiming().endTime !== Infinity).map(anim => anim.finished) ?? []);
    const { x, y } = path.getPointAtLength(0).matrixTransform(path.getScreenCTM());
    return { x, y };
  });
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.25, `${a} != ${b}`);
  await page.goto(origin + '/#playground');
  await board.waitFor();
  const box = await board.boundingBox();
  assert.ok(box);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.keyboard.press('p');
  await page.mouse.click(x - 70, y - 35);
  await page.mouse.click(x + 35, y - 7);
  await page.mouse.click(x - 24, y + 62);
  await page.keyboard.press('Enter');
  await button('Select tool (V)').click();
  await button('Import SVG').click();
  await field('Raw SVG markup').fill('<svg viewBox="0 0 80 60"><path d="M0 0L80 10 24 60Z" fill="teal"/></svg>');
  await button('Add SVG to canvas').click();
  await field('X').fill('100');
  await page.locator('.layer-item[data-layer-kind="icon"] .layer-row').click();
  await pathRow.click({ modifiers: ['Shift'] });
  await page.keyboard.press('ControlOrMeta+g');
  await page.keyboard.press('ControlOrMeta+g');
  await field('Rotation').fill('28');
  await field('Rotation').press('Enter');
  const before = await readPoint(source);
  const pivot = await board.locator('.canvas-layer.is-group').first().boundingBox();
  assert.ok(pivot);
  await button('Flip horizontal').click();
  const mirrored = await readPoint(source);
  near(mirrored.x, pivot.x * 2 + pivot.width - before.x);
  near(mirrored.y, before.y);
  await button('Undo (Ctrl+Z)').click();
  near((await readPoint(source)).x, before.x);
  await button('Redo (Ctrl+Shift+Z)').click();
  near((await readPoint(source)).x, mirrored.x);
  await page.keyboard.press('ControlOrMeta+Shift+g');
  const lifted = await readPoint(source);
  near(lifted.x, mirrored.x);
  near(lifted.y, mirrored.y);
  await pathRow.click();
  await button('Edit points').click();
  const anchor = board.locator('[data-vector-overlay="points"] [data-vector-anchor]').first();
  const anchorBox = await anchor.boundingBox();
  assert.ok(anchorBox);
  near(anchorBox.x + anchorBox.width / 2, lifted.x);
  near(anchorBox.y + anchorBox.height / 2, lifted.y);
  await drag(page, anchor, 13, -9);
  near((await readPoint(source)).x, lifted.x + 13);
  near((await readPoint(source)).y, lifted.y - 9);
  await page.keyboard.press('Escape');
  await group.click();
  await button('Add state').click();
  await group.click();
  const statePoint = await readPoint(source);
  await button('Rotate clockwise 90°').click();
  assert.ok(Math.abs((await readPoint(source)).x - statePoint.x) > 10);
  await button('Rotate counterclockwise 90°').click();
  near((await readPoint(source)).x, statePoint.x);
  await button('Flip vertical').click();
  const vertical = await readPoint(source);
  assert.ok(Math.abs(vertical.y - statePoint.y) > 10);
  const beforeReloadBoard = await board.boundingBox();
  await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
  await page.locator('.state-inline-name-btn').click();
  await field('State name').fill('Flipped');
  await field('State name').press('Enter');
  await page.locator('.graph-node').first().click();
  await button('Add interaction').click();
  await chooseField(field('Interaction trigger').last(), 'while-hovering');
  await chooseField(field('Destination state').last(), { label: 'Flipped' });
  await selectVariant(page, 'Flipped', 'Prototype');
  await page.reload();
  await group.waitFor();
  const reloaded = await readPoint(source);
  const afterReloadBoard = await board.boundingBox();
  near(reloaded.y - afterReloadBoard.y, vertical.y - beforeReloadBoard.y);
  const verifyReflection = async (target, trigger, selector) => {
    async function waitForSign(sign) {
      await target.waitForFunction(({ selector, sign }) => {
        const node = document.querySelector(selector + ' [data-artwork-reflection]');
        if (!node) return false;
        const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform);
        return matrix.a * matrix.d - matrix.b * matrix.c === sign;
      }, { selector, sign });
    }
    await waitForSign(-1);
    await trigger.hover({ position: { x: 8, y: 8 } });
    await waitForSign(1);
    await target.mouse.move(14, 14);
    await waitForSign(-1);
    await trigger.hover({ position: { x: 8, y: 8 } });
    await waitForSign(1);
  };
  await button('Preview').click();
  await verifyReflection(page, board.locator('.preview-hit'), '.artboard .preview-hit');
  await button('Export code').click();
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    await chooseExportProjectEngine(page, engine);
    const popup = context.waitForEvent('page');
    await launchExportFixture(page);
    const tab = await popup;
    await tab.bringToFront();
    try {
      await verifyReflection(tab, tab.locator('main button'), 'main button');
    } finally {
      await tab.close();
    }
  }
}

async function checkPrecisionInspector(context, origin) {
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByRole('spinbutton', { name, exact: true });
  const read = async name => Number(await field(name).inputValue());
  const enter = async (name, text) => {
    await field(name).fill(text);
    await field(name).press('Enter');
  };
  const row = kind => page.locator(`.layer-item[data-layer-kind="${kind}"] .layer-row`);
  const inspector = page.locator('.inspector');
  const board = page.locator('.artboard');
  const screenshots = process.env.CAC_PRECISION_SCREENSHOTS;
  const capture = async kind => {
    if (!screenshots || context.browser().browserType().name() !== 'chromium') return;
    await mkdir(screenshots, { recursive: true });
    await inspector.locator('.inspector-body').evaluate(body => {
      if (body.contains(document.activeElement)) document.activeElement.blur();
      body.scrollTop = 0;
    });
    await inspector.screenshot({ path: join(screenshots, 'precision-' + kind + '.png'), animations: 'disabled' });
  };
  const checkWidths = async kind => {
    for (const width of [240, 260, 280, 320, 375]) {
      await inspector.evaluate((element, width) => { element.style.width = width + 'px'; }, width);
      const layout = await inspector.evaluate(element => {
        const box = element.getBoundingClientRect();
        const body = element.querySelector('.inspector-body');
        const fields = [...element.querySelectorAll('.is-precision .prop-num-wrap')];
        const measure = document.createElement('canvas').getContext('2d');
        const samples = { X: '-99.99', Y: '-99.99', W: '639.99', H: '639.99', Rotation: '-179.99', Scale: '2.49', 'Layer opacity': '100' };
        return {
          width: box.width,
          overflow: body.scrollWidth - body.clientWidth,
          escaped: fields.flatMap(field => {
            const frame = field.getBoundingClientRect();
            const input = field.querySelector('input');
            const name = input.getAttribute('aria-label');
            measure.font = getComputedStyle(input).font;
            const valueWidth = measure.measureText(samples[name] ?? input.value).width;
            const controls = [...field.querySelectorAll('input, button, .symbol, .prop-unit')];
            if (frame.left < box.left || frame.right > box.right ||
              controls.some(control => {
                const rect = control.getBoundingClientRect();
                return rect.left < frame.left || rect.right > frame.right ||
                  rect.top < frame.top || rect.bottom > frame.bottom;
              }) || input.clientWidth < valueWidth) {
              return [name];
            }
            return [];
          }),
        };
      });
      assert.equal(layout.width, width);
      assert.ok(layout.overflow <= 1, `${kind} at ${width}px overflows by ${layout.overflow}px`);
      assert.deepEqual(layout.escaped, [], `${kind} at ${width}px`);
    }
    await inspector.evaluate(element => { element.style.width = '320px'; });
    await capture(kind);
    await inspector.evaluate(element => { element.style.removeProperty('width'); });
  };

  await page.goto(origin + '/#playground');
  await board.waitFor();
  await page.getByRole('heading', { name: 'Component Root' }).waitFor();
  await enter('X', '-15.5');
  assert.equal(await read('X'), -15.5);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await read('X'), 0);
  const { x, y, width, height } = await board.boundingBox();
  const cx = x + width / 2;
  const cy = y + height / 2;
  await page.keyboard.press('r');
  await page.mouse.move(cx - 110, cy - 40);
  await page.mouse.down();
  await page.mouse.move(cx - 10, cy + 50);
  await page.mouse.up();
  await row('shape').click();

  const oldX = await read('X');
  await field('X').fill('-');
  assert.equal(await field('X').inputValue(), '-');
  await field('X').pressSequentially('24.5');
  assert.equal(await field('X').inputValue(), '-24.5');
  await field('X').press('Enter');
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await read('X'), oldX);
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.equal(await read('X'), -24.5);
  await field('X').fill('100');
  await field('X').press('Escape');
  assert.equal(await read('X'), -24.5);
  await field('X').fill('90');
  await field('X').press('ControlOrMeta+a');
  await field('X').press('Delete');
  await field('X').press('Escape');
  assert.equal(await row('shape').count(), 1);
  assert.equal(await read('X'), -24.5);

  await enter('Y', '-.75');
  assert.equal(await read('Y'), -.75);
  await enter('W', '3');
  assert.equal(await read('W'), 16);
  await enter('W', '100');
  await enter('Rotation', '-27.25');
  await field('Rotation').press('ArrowUp');
  assert.equal(await read('Rotation'), -26.25);
  await button('Decrease Rotation').click();
  assert.equal(await read('Rotation'), -27.25);
  await field('Scale').fill('.');
  assert.equal(await field('Scale').inputValue(), '.');
  await field('Scale').pressSequentially('85');
  await field('Scale').press('Enter');
  assert.equal(await read('Scale'), .85);
  await button('Increase Scale').press('Enter');
  assert.equal(await read('Scale'), .86);
  await enter('Scale', 'invalid');
  assert.equal(await read('Scale'), .86);
  await enter('Layer opacity', '-12');
  assert.equal(await read('Layer opacity'), 0);
  await enter('Layer opacity', '115');
  assert.equal(await read('Layer opacity'), 100);
  await enter('Layer opacity', '70');
  assert.equal(await board.locator('[data-layer-kind="shape"]').evaluate(node => Number(getComputedStyle(node).opacity)), .7);

  await field('Rotation').focus();
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowDown');
  await page.keyboard.up('ArrowDown');
  assert.equal(await read('Rotation'), -30.25);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await read('Rotation'), -27.25);

  await button('Add state').click();
  await row('shape').click();
  assert.equal(await read('Rotation'), -27.25);
  assert.equal(await button('Reset Rotation to Default').count(), 0);
  const normalHeight = (await field('Rotation').locator('xpath=../..').boundingBox()).height;
  await field('Rotation').clear();
  await enter('Rotation', '-27.25');
  assert.equal(await button('Reset Rotation to Default').count(), 0);
  await field('Rotation').fill('');
  await field('Rotation').press('Enter');
  assert.equal(await button('Reset Rotation to Default').count(), 0);
  await enter('Rotation', '-45.5');
  assert.equal(await button('Reset Rotation to Default').count(), 0);
  const overrideLayout = await field('Rotation').locator('xpath=../..').evaluate(wrap => ({
    height: wrap.getBoundingClientRect().height,
    order: Array.from(wrap.children, child => child.className || child.nodeName),
  }));
  assert.equal(overrideLayout.height, normalHeight);
  assert.deepEqual(overrideLayout.order, ['precision-scrub', 'precision-value', 'prop-unit', 'precision-steppers']);
  await checkWidths('shape');
  await field('Rotation').fill('');
  await field('Rotation').press('Enter');
  assert.equal(await read('Rotation'), -27.25);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await read('Rotation'), -45.5);
  await selectVariant(page, 'Default');
  await row('shape').click();
  assert.equal(await read('Rotation'), -27.25);

  await page.keyboard.press('p');
  await page.mouse.click(cx + 45, cy - 38);
  await page.mouse.click(cx + 125, cy - 8);
  await page.mouse.click(cx + 73, cy + 56);
  await page.keyboard.press('Enter');
  await button('Select tool (V)').click();
  await row('path').click();
  await enter('Rotation', '-12.5');
  await checkWidths('path');
  await row('shape').click({ modifiers: ['Shift'] });
  assert.equal(await field('Rotation').getAttribute('placeholder'), 'Mixed');
  const mixedScrub = button('Scrub Rotation');
  await mixedScrub.scrollIntoViewIfNeeded();
  await drag(page, mixedScrub, 20, 0);
  assert.equal(await field('Rotation').getAttribute('placeholder'), null);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await field('Rotation').getAttribute('placeholder'), 'Mixed');
  await enter('Rotation', '-16.5');
  assert.equal(await read('Rotation'), -16.5);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await field('Rotation').getAttribute('placeholder'), 'Mixed');
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.equal(await read('Rotation'), -16.5);
  await button('Group').click();
  await row('group').first().click();
  await page.keyboard.press('ControlOrMeta+g');
  await row('group').first().click();
  await button('Flip horizontal').click();
  await enter('Rotation', '-11.5');
  await enter('Scale', '1.24');
  await checkWidths('group');

  await page.getByRole('button', { name: /File name:/ }).click();
  const title = page.getByLabel('Component file name', { exact: true });
  await title.fill('Precision fixture');
  await title.press('Enter');
  await row('group').first().click();
  await field('Scale').fill('1.26');
  await button('New component').click();
  await button('Create component').click();
  await button('My Files').click();
  await button('Open Precision fixture').click();
  await row('group').first().click();
  assert.equal(await read('Scale'), 1.26);
  await page.reload();
  await row('group').first().click();
  assert.equal(await read('Rotation'), -11.5);
  assert.equal(await read('Scale'), 1.26);
}

async function checkPrecisionScrub(context, origin) {
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  const field = label => page.getByRole('spinbutton', { name: label, exact: true });
  const read = async label => Number(await field(label).inputValue());
  const saved = () => page.locator('.save-status[data-save-status="saved"]').waitFor({ state: 'attached' });
  const reached = (label, value) => page.waitForFunction(({ label, value }) =>
    Number(document.querySelector(`input[aria-label="${label}"]`)?.value) === value, { label, value });
  const stored = () => page.evaluate(() => localStorage.getItem('cac.saved-components.v1'));
  const shape = page.locator('.layer-item[data-layer-kind="shape"] .layer-row').first();
  async function begin(label) {
    const handle = button('Scrub ' + label);
    await handle.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await handle.boundingBox();
    await handle.evaluate(node => node.addEventListener('pointerdown', event => {
      node.dataset.testPointer = String(event.pointerId);
    }, { once: true }));
    const point = { x: x + width / 2, y: y + height / 2 };
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    return { ...point, handle };
  }
  const move = (point, dx) => page.mouse.move(point.x + dx, point.y, { steps: 5 });
  await page.goto(origin + '/#playground');
  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await button('Select shape Rectangle').click();
  await shape.click();
  const shapeType = page.getByRole('combobox', { name: 'Shape type' });
  await chooseField(shapeType, 'star-5');
  await field('Star points').fill('99.3');
  await field('Star points').press('Enter');
  assert.equal(await read('Star points'), 12);
  const points = await begin('Star points');
  await move(points, -40);
  await page.mouse.up();
  assert.equal(await read('Star points'), 3);
  await chooseField(shapeType, { label: 'Rectangle' });
  await saved();
  const original = await read('X');
  const persisted = await stored();
  let point = await begin('X');
  await move(point, 20);
  await reached('X', original + 10);
  await page.keyboard.press('Delete');
  assert.equal(await shape.count(), 1);
  assert.equal(await stored(), persisted);
  await move(point, 36);
  await page.mouse.up();
  assert.equal(await read('X'), original + 18);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await read('X'), original);
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.equal(await read('X'), original + 18);
  for (const [modifier, expected] of [['Shift', -50], ['Alt', -0.5]]) {
    point = await begin('X');
    await page.keyboard.down(modifier);
    await move(point, -10);
    await page.keyboard.up(modifier);
    await reached('X', original + 18 + expected);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await reached('X', original + 18);
  }
  for (const cancel of ['pointercancel', 'lostpointercapture', 'blur']) {
    point = await begin('X');
    await move(point, 20);
    await reached('X', original + 28);
    if (cancel === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    else await point.handle.evaluate((node, event) => {
      const pointerId = Number(node.dataset.testPointer);
      if (event === 'lostpointercapture') node.releasePointerCapture(pointerId);
      else node.dispatchEvent(new PointerEvent(event, { pointerId, bubbles: true }));
    }, cancel);
    await page.mouse.up();
    await reached('X', original + 18);
  }
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await read('X'), original, 'canceled gestures must not add history');
  if (context.browser().browserType().name() === 'chromium') {
    const cdp = await context.newCDPSession(page);
    const handle = button('Scrub X');
    await page.setViewportSize({ width: 1440, height: 680 });
    await handle.scrollIntoViewIfNeeded();
    const box = await handle.boundingBox();
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 26, y }] });
    await reached('X', original + 13);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await button('Undo (Ctrl+Z)').click();
    assert.equal(await read('X'), original);
    const panel = page.locator('.inspector-body');
    const scroll = await panel.evaluate(node => node.scrollTop);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 1, y: y - 64 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 1, y: y - 95 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(before => document.querySelector('.inspector-body').scrollTop > before, scroll);
    assert.equal(await read('X'), original);
    await handle.scrollIntoViewIfNeeded();
    const penBox = await handle.boundingBox();
    const penX = Math.round(penBox.x + penBox.width / 2);
    const penY = Math.round(penBox.y + penBox.height / 2);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', pointerType: 'pen', button: 'left', buttons: 1, x: penX, y: penY, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', pointerType: 'pen', button: 'left', buttons: 1, x: penX + 18, y: penY });
    await reached('X', original + 9);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', pointerType: 'pen', button: 'left', x: penX + 18, y: penY, clickCount: 1 });
    await button('Undo (Ctrl+Z)').click();
    assert.equal(await read('X'), original);
    await page.setViewportSize({ width: 1440, height: 900 });
    await cdp.detach();
  } else {
    await button('Scrub X').tap();
    assert.equal(await read('X'), original);
  }
  await button('Add state').click();
  await shape.click();
  const inherited = await read('Rotation');
  point = await begin('Rotation');
  await move(point, -24);
  await page.mouse.up();
  assert.equal(await read('Rotation'), inherited - 12);
  await field('Rotation').fill('');
  await field('Rotation').press('Enter');
  assert.equal(await read('Rotation'), inherited);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await read('Rotation'), inherited - 12);
  point = await begin('Rotation');
  await move(point, -24);
  await selectVariant(page, 'Default');
  await page.mouse.up();
  assert.equal(await read('Rotation'), inherited);
  await selectVariant(page, 'State 2');
  assert.equal(await read('Rotation'), inherited - 12);
  await saved();
  await page.reload();
  await shape.click();
  assert.equal(await read('Rotation'), inherited - 12);
  for (const label of ['X', 'Y']) {
    await field(label).fill('25');
    await field(label).press('Enter');
  }
  const center = button('Center (0, 0)');
  assert.equal(await center.getAttribute('title'), 'Center (0, 0)');
  assert.equal(await center.locator('[data-symbol="center_focus_strong"]').count(), 1);
  await center.press('Enter');
  assert.equal(await read('X'), 0);
  assert.equal(await read('Y'), 0);
  point = await begin('Rotation');
  await move(point, -20);
  const previousId = await page.evaluate(() => localStorage.getItem('cac.active-component-id.v1'));
  await button('New component').dispatchEvent('click');
  await page.mouse.up();
  await button('Create component').click();
  assert.equal(await page.locator('.layer-item').count(), 0);
  const previous = JSON.parse(await stored()).find(entry => entry.id === previousId);
  assert.equal(Object.values(previous.project.states[1].layers)[0].rotation, inherited - 12);
}

async function checkBoardBackground(context, origin) {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      async writeText(value) { window.copiedHex = value; },
    } });
  });
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  const board = page.locator('.artboard');
  const inspector = page.locator('.inspector');
  const control = inspector.locator('.board-background-control');
  const field = page.getByLabel('Board background hex value', { exact: true });
  const background = () => board.evaluate(node => getComputedStyle(node).backgroundColor);
  const ink = () => board.locator('.origin-label').evaluate(node => getComputedStyle(node).color);
  const paper = 'rgb(238, 237, 231)';
  const checkModes = async expected => {
    const mode = page.getByRole('group', { name: 'Editor mode' });
    for (const name of ['Preview', 'Design']) {
      const frames = await mode.getByRole('button', { name, exact: true }).evaluate(async node => {
        const board = document.querySelector('.artboard');
        const sample = () => getComputedStyle(board).backgroundColor;
        const colors = [sample()];
        node.click();
        for (let i = 0; i < 4; i++) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          colors.push(sample());
        }
        return colors;
      });
      assert.deepEqual(frames, Array(5).fill(expected), name);
      assert.equal(await board.locator('.cartesian-overlay').isVisible(), name === 'Design');
    }
  };
  const clearSelection = async () => {
    await board.click({ position: { x: 45, y: 60 } });
    await field.waitFor();
    await control.locator('.spectrum-sv').waitFor();
    assert.equal(await control.locator('summary').count(), 0);
    assert.equal(await page.getByText(/Nothing selected|Empty drawing board/).count(), 0);
  };
  const edit = async color => {
    await field.fill(color);
    await field.press('Enter');
  };
  const waitSavedColor = color => page.waitForFunction(color => {
    const active = localStorage.getItem('cac.active-component-id.v1');
    const entries = JSON.parse(localStorage.getItem('cac.saved-components.v1') ?? '[]');
    return entries.find(entry => entry.id === active)?.project?.boardBackground === color;
  }, color);
  const screenshots = process.env.CAC_WORKSPACE_SCREENSHOTS;
  const capture = async name => {
    if (!screenshots || context.browser().browserType().name() !== 'chromium') return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, name + '.png'), animations: 'disabled' });
  };

  await page.goto(origin + '/#playground');
  await page.getByRole('heading', { name: 'Component Root' }).waitFor();
  assert.equal(await control.count(), 0);
  await clearSelection();
  const initial = await background();
  assert.equal(initial, paper);
  assert.ok(await button('Reset to default background').isDisabled());
  await checkModes(paper);
  await capture('workspace-light');
  await edit('#142539');
  await waitSavedColor('#142539');
  await button('Copy Board background HEX').tap();
  assert.equal(await page.evaluate(() => window.copiedHex), '#142539');
  assert.equal(await background(), 'rgb(20, 37, 57)');
  await checkModes('rgb(20, 37, 57)');
  const darkInk = await ink();
  assert.notEqual(darkInk, initial);
  assert.ok(await board.evaluate(node => {
    const c = getComputedStyle(node).getPropertyValue('--board-ink').trim();
    return [1, 3, 5].every(i => parseInt(c.slice(i, i + 2), 16) >= 160);
  }));
  const darkGrid = await board.evaluate(node => getComputedStyle(node).backgroundImage);
  const darkAxis = await board.locator('.axis-x').evaluate(node => getComputedStyle(node).backgroundColor);
  for (const width of [240, 260, 280, 320, 375]) {
    await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
    const escaped = await inspector.evaluate((inspector, width) => {
      if (Math.abs(inspector.getBoundingClientRect().width - width) > 1) return -1;
      const element = inspector.querySelector('.board-background-control');
      const { left, right } = element.getBoundingClientRect();
      return [...element.querySelectorAll('input, button, [role="slider"]')].filter(node => {
        const box = node.getBoundingClientRect();
        return box.left < left - 1 || box.right > right + 1;
      }).length;
    }, width);
    assert.equal(escaped, 0, width + ' px');
  }
  await inspector.evaluate(node => { node.style.removeProperty('width'); });
  const closeoutScreenshots = process.env.CAC_R6_SCREENSHOTS;
  if (closeoutScreenshots && context.browser().browserType().name() === 'chromium') {
    await mkdir(closeoutScreenshots, { recursive: true });
    await page.screenshot({ path: join(closeoutScreenshots, 'board-custom.png'), animations: 'disabled' });
  }
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await background(), initial);
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.equal(await background(), 'rgb(20, 37, 57)');
  await page.getByRole('button', { name: /^File name:/ }).click();
  await page.getByLabel('Component file name').fill('Dark board fixture');
  await page.getByLabel('Component file name').press('Enter');
  await button('New component').click();
  await button('Create component').click();
  assert.equal(await background(), initial);
  await clearSelection();
  await edit('#efd9a7');
  await waitSavedColor('#efd9a7');
  assert.ok(await board.evaluate(node => {
    const c = getComputedStyle(node).getPropertyValue('--board-ink').trim();
    return [1, 3, 5].every(i => parseInt(c.slice(i, i + 2), 16) < 100);
  }));
  assert.notEqual(await ink(), darkInk);
  assert.notEqual(await board.evaluate(node => getComputedStyle(node).backgroundImage), darkGrid);
  assert.notEqual(await board.locator('.axis-x').evaluate(node => getComputedStyle(node).backgroundColor), darkAxis);
  await button('My Files').click();
  await button('Open Dark board fixture').click();
  assert.equal(await background(), 'rgb(20, 37, 57)');
  await page.reload();
  await board.waitFor();
  assert.equal(await background(), 'rgb(20, 37, 57)');

  await button('Personalize theme').click();
  await button('Midnight').click();
  await button('Dark theme').click();
  await button('Close personalization panel').click();
  assert.equal(await background(), 'rgb(20, 37, 57)');
  await clearSelection();
  await button('Reset to default background').click();
  const themeDefault = await background();
  assert.equal(themeDefault, paper);
  await checkModes(paper);
  await page.waitForFunction(() => {
    const active = localStorage.getItem('cac.active-component-id.v1');
    const entries = JSON.parse(localStorage.getItem('cac.saved-components.v1'));
    return !Object.hasOwn(entries.find(entry => entry.id === active).project, 'boardBackground');
  });
  await capture('workspace-dark');

  await button('Personalize theme').click();
  for (const palette of ['Autumn', 'Winter', 'Spring', 'Summer', 'Blossom', 'Midnight']) {
    await button(palette).click();
    assert.equal(await background(), paper, palette);
  }
  await button('System theme').click();
  await page.emulateMedia({ colorScheme: 'dark' });
  assert.equal(await background(), paper);
  await button('Create custom theme').click();
  await page.getByLabel('Theme name').fill('Workspace Indigo');
  await page.getByLabel('Primary seed hex value').fill('#4338ca');
  await page.getByLabel('Primary seed hex value').press('Enter');
  await button('Apply').click();
  await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
  await button('Light theme').click();
  await button('Close personalization panel').click();
  await checkModes(paper);
  await edit('#142539');
  await waitSavedColor('#142539');
  const savedTrack = page.locator('.save-status[data-save-status="saved"] .save-status-track');
  const savedWidth = (await savedTrack.boundingBox()).width;
  await capture('workspace-custom');
  await page.waitForFunction(width => {
    const current = document.querySelector('.save-status-track')?.getBoundingClientRect().width;
    return current > 1 && current < width - 1;
  }, savedWidth);
  await page.locator('.save-status-pill.is-saved').waitFor({ state: 'detached' });
  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await button('Select shape Rectangle').click();
  assert.equal(await control.count(), 0);
  await button('Export code').click();
  const code = await page.getByRole('dialog').locator('code').textContent();
  assert.doesNotMatch(code, /142539|boardBackground|board-background/);
}

async function checkCompactInspector(context, origin) {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      async writeText(value) {
        if (window.refuseHexCopy) throw new Error('Clipboard denied');
        window.copiedHex = value;
      },
    } });
  });
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(origin + '/#playground');
  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await button('Select shape Rectangle').click();
  await button('Fill color').click();
  await button('Fill solid').click();
  await page.getByLabel('Fill hex value', { exact: true }).fill('#176cbc');
  const paint = page.locator('.unified-paint').first();
  const screenshots = process.env.CAC_PICKER_SCREENSHOTS;
  const capture = async name => {
    if (!screenshots || context.browser().browserType().name() !== 'chromium') return;
    await mkdir(screenshots, { recursive: true });
    await paint.screenshot({ path: join(screenshots, name + '.png'), animations: 'disabled' });
  };
  await capture('01-solid-picker');
  await button('Fill linear gradient').click();
  const stopTrack = page.getByLabel('Fill stop track', { exact: true });
  assert.ok(await stopTrack.evaluate(node => {
    const height = node.getBoundingClientRect().height;
    return height >= 8 && height <= 12;
  }));
  await stopTrack.click();
  await stopTrack.click();
  const thirdStop = button('Fill stop 3');
  const fourthStop = button('Fill stop 4');
  assert.notEqual((await thirdStop.boundingBox()).y, (await fourthStop.boundingBox()).y);
  await thirdStop.click();
  await page.getByLabel('Fill stop 3 hex value', { exact: true }).fill('#ad57ae');
  assert.equal(await paint.locator('.gradient-stop-row.is-selected').getByLabel('Fill stop 3 opacity', { exact: true }).count(), 1);
  assert.equal(await paint.locator('.spectrum-picker').count(), 1);
  const spectrum = paint.locator('.spectrum-picker');
  await spectrum.evaluate(node => { node.dataset.fixtureIdentity = 'shared'; });
  await button('Fill stop 4 color').click();
  await paint.getByLabel('Fill stop 4 saturation and brightness', { exact: true }).waitFor();
  await button('Fill stop 3 color').click();
  assert.equal(await spectrum.getAttribute('data-fixture-identity'), 'shared');
  await paint.getByLabel('Fill stop 3 saturation and brightness', { exact: true }).waitFor();
  await page.locator('.save-status[data-save-status="saved"]').waitFor({ state: 'attached' });
  const project = () => page.evaluate(() => localStorage.getItem('cac.saved-components.v1'));
  const before = await project();
  const copy = button('Copy Fill stop 3 HEX');
  await copy.scrollIntoViewIfNeeded();
  const copySize = await copy.boundingBox();
  await copy.click();
  await copy.locator('[data-symbol="check"]').waitFor();
  assert.equal(await page.evaluate(() => window.copiedHex), '#ad57ae');
  assert.deepEqual(await copy.boundingBox(), copySize);
  assert.equal(await project(), before);
  assert.equal(await page.locator('.save-status[data-save-status="saved"]').count(), 1);
  await page.evaluate(() => { window.refuseHexCopy = true; });
  await copy.press('Enter');
  await copy.locator('[data-symbol="error"]').waitFor();
  assert.match(await copy.locator('..').getByRole('status').textContent(), /Clipboard access is unavailable/);
  await fourthStop.press('Delete');
  await capture('02-linear-picker');
  await button('Fill radial gradient').click();
  await capture('03-radial-picker');
  assert.equal(await paint.locator('.swatch-picker-btn').count(), 4);
  assert.equal(await paint.locator('input[type="color"], fieldset').count(), 0);
  await button('Add Fill stop').click();
  assert.equal(await paint.locator('.gradient-stop-row').count(), 4);
  await button('Remove Fill stop 4').click();
  await page.getByRole('button', { name: 'Fill gradient settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Fill gradient settings' });
  await settings.getByLabel('Fill gradient cx', { exact: true }).waitFor();
  assert.equal(await settings.evaluate(node => node.scrollWidth - node.clientWidth), 0);
  await page.keyboard.press('Escape');
  await settings.waitFor({ state: 'hidden' });
  assert.equal(await button('Fill gradient settings').getAttribute('aria-expanded'), 'false');
  assert.equal(await button('Fill color').getAttribute('aria-expanded'), 'true');
  const inspector = page.locator('.inspector');
  for (const width of [240, 260, 280, 300, 320, 375]) {
    await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
    const layout = await paint.evaluate(node => {
      const { left, right } = node.getBoundingClientRect();
      const escaped = [...node.querySelectorAll('input, button, summary, [role="slider"]')].filter(child => {
        const box = child.getBoundingClientRect();
        return box.width && (box.left < left - 0.5 || box.right > right + 0.5);
      }).map(child => child.getAttribute('aria-label') ?? child.textContent);
      const renderedWidth = field => {
        const style = getComputedStyle(field);
        const sample = document.createElement('span');
        sample.style.cssText = 'position:fixed;visibility:hidden;white-space:pre;inline-size:max-content';
        for (const property of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariantNumeric', 'fontVariationSettings', 'letterSpacing']) {
          sample.style[property] = style[property];
        }
        sample.textContent = field.value;
        document.body.append(sample);
        const width = sample.getBoundingClientRect().width;
        sample.remove();
        return width;
      };
      const hexClips = [...node.querySelectorAll('.gradient-stop-row .hex-input')].filter(field => {
        const style = getComputedStyle(field);
        const content = field.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return renderedWidth(field) > content + 0.5;
      }).length;
      const percentFields = [...node.querySelectorAll('.gradient-stop-row input[role="spinbutton"]')];
      const percentClips = percentFields.flatMap(field => {
        const textWidth = renderedWidth(field);
        const unit = field.closest('.prop-num-wrap').querySelector('.precision-scrub');
        const inputBox = field.getBoundingClientRect();
        const gap = unit.getBoundingClientRect().left - inputBox.left - textWidth;
        return textWidth > inputBox.width + 1 || gap > 4
          ? [{ value: field.value, textWidth, inputWidth: inputBox.width, gap }] : [];
      });
      const fullPercentExamples = percentFields.filter(field => field.value === '100').map(field => field.getAttribute('aria-label'));
      return { overflow: node.scrollWidth - node.clientWidth, escaped, hexClips, percentClips, fullPercentExamples };
    });
    assert.ok(layout.overflow <= 1, width + ' px ' + JSON.stringify(layout));
    assert.deepEqual(layout.escaped, [], width + ' px');
    assert.equal(layout.hexClips, 0, width + ' px gradient HEX input must fit the full value');
    assert.deepEqual(layout.percentClips, [], width + ' px gradient percentage should fit');
    assert.ok(layout.fullPercentExamples.some(label => label.endsWith('position')));
    assert.ok(layout.fullPercentExamples.some(label => label.endsWith('opacity')));
    if (width === 240) await capture('04-narrow-picker');
  }
  await inspector.evaluate(node => { node.style.removeProperty('width'); });
  await page.getByLabel('Stroke thickness', { exact: true }).fill('5');
  await chooseField(page.getByLabel('Stroke style', { exact: true }), 'dotted');
  assert.equal(await page.locator('.artboard mask').count(), 0);
  const align = button('Align left');
  const glyph = align.locator('[data-symbol="align_horizontal_left"]');
  const glyphFits = () => glyph.evaluate(async element => {
    await document.fonts.ready;
    return element.getBoundingClientRect().width <= parseFloat(getComputedStyle(element).fontSize) * 1.35;
  });
  assert.ok(await glyphFits());
  await page.getByLabel('Alignment reference', { exact: true }).press('Tab');
  assert.ok(await align.evaluate(el => el === document.activeElement));
  assert.equal(await glyph.evaluate(el => getComputedStyle(el).getPropertyValue('--symbol-fill').trim()), '1');
  await button('Personalize theme').click();
  for (const theme of ['Autumn', 'Winter', 'Spring', 'Summer', 'Blossom', 'Midnight']) {
    await button(theme).click();
    assert.ok(await glyphFits(), theme);
  }
  await button('Create custom theme').click();
  await page.getByLabel('Theme name').fill('Inspector Indigo');
  await page.getByLabel('Primary seed hex value').fill('#4338ca');
  await page.getByLabel('Primary seed hex value').press('Enter');
  await page.evaluate(() => { window.refuseHexCopy = false; });
  await button('Copy Primary seed HEX').click();
  assert.equal(await page.evaluate(() => window.copiedHex), '#4338ca');
  await button('Apply').click();
  await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
  await capture('05-custom-picker');
  await button('Dark theme').click();
  await button('Close personalization panel').click();
  await capture('05-dark-picker');
  await page.setViewportSize({ width: 375, height: 667 });
  await align.scrollIntoViewIfNeeded();
  const layout = await page.locator('.inspector').evaluate(element => {
    const overflow = document.documentElement.scrollWidth - innerWidth;
    const controls = [...element.querySelectorAll('.layout-actions, .color-hex-row')];
    const inspectorBox = element.getBoundingClientRect();
    const escapedStops = [...element.querySelectorAll('.gradient-stop-handle')].filter(stop => {
      const box = stop.getBoundingClientRect();
      return box.left < inspectorBox.left || box.right > inspectorBox.right;
    });
    return {
      overflow,
      clipped: controls.filter(control => control.scrollWidth > control.clientWidth + 2).map(control => control.className),
      escapedStops: escapedStops.length,
      overflowing: [...document.querySelectorAll('.playground-shell, .inspector, .inspector *, .canvas-stage-shell, .editor-floating-toolbar')]
        .filter(node => node.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 12).map(node => [String(node.className), node.getBoundingClientRect().right]),
    };
  });
  assert.ok(layout.overflow <= 1, JSON.stringify(layout));
  assert.deepEqual(layout.clipped, []);
  assert.equal(layout.escapedStops, 0);
  assert.ok(await glyphFits());
}

async function checkMaterialControls(context, origin) {
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(origin + '/#playground');
  await button('Icons').click();
  const dialog = page.getByRole('dialog');
  const fill = dialog.getByRole('combobox', { name: 'Fill style' });
  await fill.tap();
  await dialog.getByRole('option', { name: 'Filled' }).tap();
  assert.equal(await fieldValue(fill), 'filled');
  assert.ok(await fill.evaluate(el => document.activeElement === el));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });

  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await button('Select shape Rectangle').click();
  await button('Add state').click();
  await page.getByRole('tab', { name: 'Prototype' }).click();
  await page.locator('.graph-node').first().click();
  await button('Add interaction').click();
  const inspector = page.locator('.inspector');
  const trigger = page.getByRole('combobox', { name: 'Interaction trigger' }).last();
  const easing = page.getByRole('combobox', { name: 'Transition easing' }).last();
  await trigger.press('ArrowDown');
  await trigger.press('End');
  const selectedBefore = await fieldValue(trigger);
  await trigger.press('Escape');
  assert.equal(await fieldValue(trigger), selectedBefore);
  assert.ok(await trigger.evaluate(el => document.activeElement === el));
  await trigger.press('m');
  const active = await trigger.getAttribute('aria-activedescendant');
  assert.match(await page.locator('[id=' + JSON.stringify(active) + ']').textContent(), /mouse/i);
  await trigger.press('Home');
  await trigger.press('Space');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  await trigger.tap();
  await page.locator('.graph-board').tap({ position: { x: 35, y: 60 } });
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  await page.locator('.layer-item[data-layer-kind="shape"] .layer-row').click();
  await page.locator('.proto-layer-timing summary').click();
  for (const label of ['Layer motion delay ms', 'Layer opacity delay ms']) {
    const delay = page.getByRole('spinbutton', { name: label, exact: true });
    assert.equal(await delay.inputValue(), '');
    assert.match(await delay.getAttribute('aria-valuetext'), /Inherited/);
    const handle = button('Scrub ' + label);
    await handle.scrollIntoViewIfNeeded();
    await drag(page, handle, 12, 0);
    await page.waitForFunction(label => document.querySelector(`input[aria-label="${label}"]`)?.value === '150', label);
    await delay.fill('');
    await delay.press('Enter');
    assert.equal(await delay.inputValue(), '');
  }

  for (const width of [240, 260, 280, 320, 375]) {
    await inspector.evaluate((element, width) => {
      element.closest('.workbody').style.gridTemplateColumns = `16.75rem minmax(0, 1fr) ${width}px`;
    }, width);
    const layout = await inspector.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const fields = [...element.querySelectorAll('.material-select, .prop-num-wrap, .proto-text-input')];
      return {
        width: rect.width,
        outside: fields.filter(field => {
          const box = field.getBoundingClientRect();
          return box.width && (box.left < rect.left - 1 || box.right > rect.right + 1);
        }).length,
      };
    });
    assert.deepEqual(layout, { width, outside: 0 });
  }
  await easing.press('End');
  const menu = page.getByRole('listbox', { name: 'Transition easing options' });
  const bounds = await menu.boundingBox();
  assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 1440 && bounds.y + bounds.height <= 900);
  const screenshots = process.env.CAC_PICKER_SCREENSHOTS;
  if (screenshots && context.browser().browserType().name() === 'chromium') {
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, 'prototype-easing.png'), animations: 'disabled' });
  }
  await easing.press('Enter');
  assert.equal(await fieldValue(easing), 'custom-spring');
  await page.getByLabel('Spring stiffness', { exact: true }).fill('310');
  await page.getByLabel('Spring stiffness', { exact: true }).blur();
  const mass = page.getByRole('spinbutton', { name: 'Spring mass' });
  const massBefore = Number(await mass.inputValue());
  const scrubMass = button('Scrub Spring mass');
  await scrubMass.scrollIntoViewIfNeeded();
  await drag(page, scrubMass, 20, 0);
  await page.waitForFunction(expected => Number(document.querySelector('input[aria-label="Spring mass"]').value) === expected, massBefore + 1);
  await chooseField(easing, 'custom-bezier');
  await button('Edit Bézier coordinates').click();
  const y1 = page.getByRole('spinbutton', { name: 'Bézier Y1', exact: true });
  await y1.fill('3');
  await y1.press('Enter');
  assert.equal(await y1.inputValue(), '1.8');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await page.locator('.artboard.is-preview').waitFor();
}

const site = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium && process.env.CAC_QA_CHROMIUM_CHANNEL
      ? { channel: process.env.CAC_QA_CHROMIUM_CHANNEL } : {});
    try {
      const fixtures = [
        [checkGradients, 'shape gradient authoring, nested canvas editing, undo/redo, persistence and three-engine export'],
        [checkStrokePatterns, 'decorative stroke and independent trim pixel checks'],
        [checkAlignment, 'alignment and distribution geometry, references and undo'],
        [checkOrientation, 'nested reflection, point editing, rotation, reload and standalone export'],
        [checkPrecisionInspector, 'precision typing, steppers, history, selection, narrow layout and persistence'],
        [checkPrecisionScrub, 'precision scrubbing, modifiers, history, cancellation and state and project isolation'],
        [checkBoardBackground, 'project board background, theme reset, contrasting grid, storage and export isolation'],
        [checkCompactInspector, '375 px layout, official glyphs, keyboard focus and built-in/custom themes'],
        [checkMaterialControls, 'anchored Material controls, touch, keyboard, modal and Prototype containment'],
      ];
      assert.ok(!process.argv[2] || fixtures.some(([check]) => check.name === process.argv[2]), 'Unknown design-control fixture');
      for (const [check, label] of fixtures) {
        if (process.argv[2] && process.argv[2] !== check.name) continue;
        const context = await browser.newContext({
          viewport: { width: 1440, height: 900 },
          hasTouch: [checkGradients, checkBoardBackground, checkMaterialControls, checkPrecisionScrub].includes(check),
          reducedMotion: [checkGradients, checkCompactInspector, checkPrecisionInspector, checkMaterialControls, checkPrecisionScrub].includes(check) ? 'reduce' : 'no-preference',
        });
        await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
        try {
          await check(context, origin);
          console.log('Passed ' + label + ' in ' + engine.name());
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
}
