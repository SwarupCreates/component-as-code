import assert from 'node:assert/strict';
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
  const board = page.locator('.artboard');
  const rectangle = page.locator('.layer-item[data-layer-kind="shape"] .layer-row');
  const fill = board.locator('linearGradient');
  const stroke = board.locator('radialGradient');
  await page.goto(origin + '/#playground');
  await board.waitFor();
  const box = await board.boundingBox();
  assert.ok(box);
  await page.keyboard.press('r');
  await page.mouse.move(box.x + box.width / 2 - 90, box.y + box.height / 2 - 50);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 50);
  await page.mouse.up();
  await rectangle.waitFor();
  await field('Fill paint type').selectOption('linear');
  await field('Fill stop 1 color').fill('#000000');
  await field('Fill stop 1 opacity').fill('0');
  const strip = page.getByRole('group', { name: 'Fill gradient stops' });
  const stripBox = await strip.boundingBox();
  await strip.click({ position: { x: stripBox.width / 2, y: stripBox.height / 2 } });
  await field('Fill stop 3 position').waitFor();
  assert.equal(await field('Fill stop 3 color').inputValue(), '#ffffff');
  assert.equal(Number(await field('Fill stop 3 opacity').inputValue()), 50);
  await drag(page, button('Fill stop 3'), 25, 0);
  assert.ok(Number(await field('Fill stop 3 position').inputValue()) > 55);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(Number(await field('Fill stop 3 position').inputValue()), 50);
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.ok(Number(await field('Fill stop 3 position').inputValue()) > 55);

  await rectangle.click();
  await page.keyboard.press('ControlOrMeta+g');
  const group = page.locator('.layer-item[data-layer-kind="group"] .layer-row');
  await group.waitFor();
  await field('Rotation').fill('28');
  await group.click();
  await page.keyboard.press('ControlOrMeta+g');
  await rectangle.click();
  await field('Stroke paint type').selectOption('radial');
  await field('Stroke stop 1 opacity').fill('70');
  await button('Add state').click();
  await rectangle.click();
  await button('Zoom in').click();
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
    await button('Export animation engine').click();
    await page.locator('[data-engine-option="' + engine + '"]').click();
    const popup = context.waitForEvent('page');
    await button('Preview in New Tab').click();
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
  await field('Stroke cap').selectOption('butt');
  await field('Stroke style').selectOption('dashed');
  await field('Dash length').fill('12');
  await field('Gap length').fill('12');
  await field('Stroke end').fill('40');
  const ink = board.locator('.shape-decorative-stroke');
  await ink.waitFor({ state: 'attached' });
  assert.equal(await ink.evaluate(path => getComputedStyle(path).strokeDasharray), '12px, 12px');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 18, 30, 102]), [true, false, true, false]);
  await field('Stroke style').selectOption('dotted');
  assert.equal(await field('Stroke cap').inputValue(), 'round');
  assert.ok(await field('Stroke cap').isDisabled());
  assert.deepEqual(await readStrokePixels(page, ink, [13, 18, 25, 102]), [true, false, true, false]);
  await field('Stroke style').selectOption('solid');
  assert.equal(await field('Stroke cap').inputValue(), 'butt');
  await field('Stroke style').selectOption('dashed');
  await field('Stroke direction').selectOption('reverse');
  assert.deepEqual(await readStrokePixels(page, ink, [78, 126, 138, 150]), [false, true, false, true]);
  await field('Stroke direction').selectOption('forward');
  await field('Stroke offset').fill('80');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 18, 78, 174]), [true, false, false, true]);
  await field('Stroke end').fill('0');
  assert.deepEqual(await readStrokePixels(page, ink, [6, 30, 174]), [false, false, false]);
  await field('Stroke offset').fill('0');
  await field('Stroke end').fill('40');
  await button('Add state').click();
  await page.locator('.layer-item[data-layer-kind="path"] .layer-row').click();
  await field('Stroke end').fill('100');
  await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
  await page.locator('.state-inline-name-btn').click();
  await field('State name').fill('Revealed');
  await field('State name').press('Enter');
  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await button('Add interaction').click();
  await field('Interaction trigger').last().selectOption('while-hovering');
  await field('Destination state').last().selectOption({ label: 'Revealed' });
  await field('Transition easing').last().selectOption('linear');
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
    await button('Export animation engine').click();
    await page.locator('[data-engine-option="' + engine + '"]').click();
    const popup = context.waitForEvent('page');
    await button('Preview in New Tab').click();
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
  assert.equal(await field('Alignment reference').inputValue(), 'selection');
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
  assert.equal(await field('Alignment reference').inputValue(), 'parent');
  await field('Alignment reference').selectOption('root');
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
  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await button('Add interaction').click();
  await field('Interaction trigger').last().selectOption('while-hovering');
  await field('Destination state').last().selectOption({ label: 'Flipped' });
  await page.locator('.state-option').filter({ hasText: 'Flipped' }).click();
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
    await button('Export animation engine').click();
    await page.locator('[data-engine-option="' + engine + '"]').click();
    const popup = context.waitForEvent('page');
    await button('Preview in New Tab').click();
    const tab = await popup;
    await tab.bringToFront();
    try {
      await verifyReflection(tab, tab.locator('main button'), 'main button');
    } finally {
      await tab.close();
    }
  }
}

async function checkCompactInspector(context, origin) {
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(origin + '/#playground');
  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await button('Select shape Rectangle').click();
  await page.getByLabel('Fill paint type', { exact: true }).selectOption('linear');
  await page.getByLabel('Stroke thickness', { exact: true }).fill('5');
  await page.getByLabel('Stroke style', { exact: true }).selectOption('dotted');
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
  await button('Apply').click();
  await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
  await button('Dark theme').click();
  await button('Close personalization panel').click();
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

const site = await preview({ preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const fixtures = [
        [checkGradients, 'shape gradient authoring, nested canvas editing, undo/redo, persistence and three-engine export'],
        [checkStrokePatterns, 'decorative stroke and independent trim pixel checks'],
        [checkAlignment, 'alignment and distribution geometry, references and undo'],
        [checkOrientation, 'nested reflection, point editing, rotation, reload and standalone export'],
        [checkCompactInspector, '375 px layout, official glyphs, keyboard focus and built-in/custom themes'],
      ];
      assert.ok(!process.argv[2] || fixtures.some(([check]) => check.name === process.argv[2]), 'Unknown design-control fixture');
      for (const [check, label] of fixtures) {
        if (process.argv[2] && process.argv[2] !== check.name) continue;
        const context = await browser.newContext({
          viewport: { width: 1440, height: 900 },
          reducedMotion: check === checkGradients || check === checkCompactInspector ? 'reduce' : 'no-preference',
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
