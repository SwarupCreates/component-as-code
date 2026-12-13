import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { checkStrokeTrim } from './check-stroke-trim-browser.mjs';

const baseline = process.env.CAC_QA_BEFORE_DIR;
const evidence = process.env.CAC_QA_SCREENSHOTS;
if (evidence) await mkdir(evidence, { recursive: true });
const site = await preview({
  build: { outDir: baseline || 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
const origin = 'http://127.0.0.1:' + site.httpServer.address().port;

async function checkInspector(context, name) {
  const page = await context.newPage();
  const field = label => page.getByLabel(label, { exact: true });
  const button = name => page.getByRole('button', { name, exact: true });
  const inspector = page.locator('.inspector');
  const resize = width => inspector.evaluate((node, width) => {
    const workbench = node.closest('.workbody');
    if (width) workbench.style.gridTemplateColumns = `minmax(13rem, 16.75rem) minmax(0, 1fr) ${width}px`;
    else workbench.style.removeProperty('grid-template-columns');
  }, width);
  const contents = inspector.locator('.inspector-body');
  const board = page.locator('.artboard');
  const shapeRow = page.locator('.layer-panel [data-layer-kind="shape"] .layer-row');
  const capture = async (locator, label) => {
    if (!evidence) return;
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await locator.screenshot({
      path: join(evidence, [name, baseline ? 'before' : 'after', label].join('-') + '.png'),
      animations: 'disabled',
    });
  };
  async function positionSlider(slider, fraction) {
    await slider.scrollIntoViewIfNeeded();
    const box = await slider.boundingBox();
    assert.ok(box);
    const x = Math.round(box.x + box.width * fraction);
    const y = Math.round(box.y + box.height / 2);
    return { x, y };
  }
  async function moveSlider(slider, fraction, steps = 1) {
    const { x, y } = await positionSlider(slider, fraction);
    await page.mouse.move(x, y, { steps });
  }
  const numeric = label => field(label).inputValue().then(Number);
  const reached = (label, value, tolerance = 0) => page.waitForFunction(({ label, value, tolerance }) =>
    Math.abs(Number(document.querySelector(`input[aria-label="${label}"]`)?.value) - value) <= tolerance,
  { label, value, tolerance }, { timeout: 3000 }).catch(async error => {
    throw new Error(`${label}: expected ${value}, found ${await numeric(label)}`, { cause: error });
  });
  const enter = async (label, value) => {
    await field(label).fill(String(value));
    await field(label).press('Enter');
  };
  const alignedGeometry = new Map();
  async function checkRows(labels, dragLabel, values) {
    if (baseline) return;
    const measure = () => inspector.evaluate((node, labels) => {
      const bounds = node.getBoundingClientRect();
      return {
        width: bounds.width,
        rows: labels.map(label => {
          const value = node.querySelector(`[role="spinbutton"][aria-label="${label}"]`);
          const row = value.closest('.is-inline-scalar');
          const [icon, wrap, hitArea] = [...row.children].map(child => child.getBoundingClientRect());
          const rail = row.querySelector('.material-slider-track').getBoundingClientRect();
          const input = value.getBoundingClientRect();
          const unit = row.querySelector('.prop-unit').getBoundingClientRect();
          const editor = value.closest('.precision-scalar-content').getBoundingClientRect();
          const center = rect => (rect.top + rect.bottom) / 2;
          const sample = document.createElement('canvas').getContext('2d');
          sample.font = getComputedStyle(value).font;
          return {
            label,
            geometry: [icon.left, icon.right, hitArea.left, hitArea.right, rail.left, rail.right, wrap.left, wrap.right],
            inline: icon.right < wrap.left && wrap.right < hitArea.left &&
              Math.abs(center(hitArea) - center(icon)) < 1 && Math.abs(center(input) - center(hitArea)) < 1,
            fits: icon.left >= bounds.left && Math.abs(hitArea.right - row.getBoundingClientRect().right) <= 1 && hitArea.right <= bounds.right && rail.width > 60 && unit.right <= editor.right + 1,
            iconGap: input.left - icon.right,
            gap: rail.left - wrap.right,
            unitGap: unit.left - input.right,
            valueWidth: wrap.width,
            editorWidth: editor.width,
            editorContained: editor.left >= icon.left && editor.right <= hitArea.right + 1,
            valueFits: input.width + 1 >= sample.measureText(value.value).width,
            compact: !row.querySelector('.precision-steppers, .prop-num-label, .prop-mini-reset'),
          };
        }),
      };
    }, labels);
    const check = async (width, longValueLabel, expanded = false) => {
      const result = await measure();
      assert.equal(result.width, width);
      if (!alignedGeometry.has(width)) alignedGeometry.set(width, result.rows[0].geometry);
      const expected = alignedGeometry.get(width);
      for (const row of result.rows) {
        assert.ok(row.inline && row.fits && row.compact, width + ' px ' + JSON.stringify(row));
        assert.ok(row.iconGap >= 4 && row.iconGap <= 6, JSON.stringify(row));
        const editingLongValue = expanded && row.label === longValueLabel;
        assert.ok(Math.abs(row.valueWidth - 52) <= 1 && row.editorContained, JSON.stringify(row));
        assert.ok(row.unitGap >= 0 && row.unitGap <= 3, JSON.stringify(row));
        if (editingLongValue) assert.ok(row.editorWidth > row.valueWidth, JSON.stringify(row));
        else assert.ok(row.gap >= 6 && row.gap <= 8.1, JSON.stringify(row));
        assert.ok(row.geometry.every((coordinate, index) => Math.abs(coordinate - expected[index]) <= 1),
          width + ' px ' + row.label + ' geometry ' + row.geometry + ' expected ' + expected);
        assert.equal(row.valueFits, editingLongValue || row.label !== longValueLabel, width + ' px ' + row.label + ' value fit');
      }
    };
    const slider = field(dragLabel + ' slider');
    const rail = slider.locator('..').locator('.material-slider-track');
    const before = await numeric(dragLabel);
    const min = Number(await slider.getAttribute('min'));
    const max = Number(await slider.getAttribute('max'));
    for (const width of [240, 260, 280, 300, 320, 375]) {
      await resize(width);
      await slider.scrollIntoViewIfNeeded();
      await check(width);
      await field(dragLabel).focus();
      await check(width);
      const box = await rail.boundingBox();
      const y = Math.round(box.y + box.height / 2);
      await page.mouse.move(Math.floor(box.x), y);
      await check(width);
      await page.mouse.down();
      try {
        for (const sample of values) {
          const position = box.x + box.width * (sample - min) / (max - min);
          const x = sample === min ? Math.floor(position) : sample === max ? Math.ceil(position) : Math.round(position);
          await page.mouse.move(x, y);
          const expected = Math.round(Math.min(max, Math.max(min, min + (x - box.x) / box.width * (max - min))));
          await reached(dragLabel, expected);
          await check(width);
          if (width === 300 && dragLabel === 'Layer opacity' && sample === 78) {
            await capture(inspector.locator('.dimensions-controls'), 'opacity-drag');
          }
        }
      } finally {
        await page.mouse.up();
      }
      await check(width);
      if (width === 300 && dragLabel === 'Layer opacity') {
        for (const sample of values) {
          await enter(dragLabel, sample);
          await field(dragLabel).blur();
          assert.equal(await numeric(dragLabel), sample);
          await check(width);
          if (sample === 78) await capture(inspector.locator('.dimensions-controls'), 'opacity-78');
        }
      }
      if (labels.includes('Stroke thickness')) {
        const fieldLabel = 'Stroke thickness';
        const thickness = field(fieldLabel);
        const long = '123456789012.34';
        await enter(fieldLabel, long);
        await thickness.blur();
        assert.match(await thickness.getAttribute('title'), /123456789012\.34 px/);
        await check(width, fieldLabel);
        await thickness.focus();
        await thickness.press('End');
        assert.equal(await thickness.inputValue(), long);
        await check(width, fieldLabel, true);
        if (width === 300) await capture(thickness.locator('xpath=../../../..'), 'expanded-thickness');
        await enter(fieldLabel, 18.25);
      }
    }
    await enter(dragLabel, before);
    await resize();
  }
  const height = async (name, locator) => {
    console.log((baseline ? 'Before ' : 'After ') + name + ': ' + Math.round((await locator.boundingBox()).height) + ' px');
  };
  const scalarGeometry = field => field.evaluate(input => {
    const row = input.closest('.is-inline-scalar');
    const value = input.closest('.prop-num-wrap');
    const rail = row.querySelector('.material-slider-track');
    const unit = row.querySelector('.prop-unit');
    return {
      columns: getComputedStyle(row).gridTemplateColumns,
      railWidth: rail.getBoundingClientRect().width,
      gap: rail.getBoundingClientRect().left - value.getBoundingClientRect().right,
      trailingSpace: value.getBoundingClientRect().right - unit.getBoundingClientRect().right,
      valuePadding: getComputedStyle(value).paddingInline,
      valueMargin: getComputedStyle(value).marginInline,
      railMargin: getComputedStyle(rail).marginInline,
      inputWidth: input.clientWidth,
      inputScrollWidth: input.scrollWidth,
    };
  });

  await page.goto(origin + '/#playground');
  await board.waitFor();
  const bounds = await board.boundingBox();
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  await page.keyboard.press('r');
  await page.mouse.move(cx - 100, cy - 60);
  await page.mouse.down();
  await page.mouse.move(cx + 100, cy + 60);
  await page.mouse.up();
  await button('Select tool (V)').click();
  await shapeRow.click();
  await field('Corner radius').scrollIntoViewIfNeeded();
  await capture(contents, 'shape');
  await height(name + ' dimensions and appearance', inspector.locator('.dimensions-controls'));
  console.log(name, baseline ? 'before' : 'after', 'scalar grid', await scalarGeometry(field('Corner radius')));
  const stroke = field('Stroke thickness').locator('xpath=ancestor::div[contains(@class,"prop-group")][1]');
  assert.equal(await numeric('Stroke thickness'), 2);
  await capture(stroke, 'stroke-thickness');
  if (evidence) {
    await enter('Stroke thickness', 18.25);
    await field('Stroke thickness').blur();
    await capture(stroke, 'stroke-decimal');
    console.log(name, baseline ? 'before' : 'after', 'decimal scalar', await scalarGeometry(field('Stroke thickness')));
  }

  if (!baseline) {
    const radius = field('Corner radius slider');
    const opacity = field('Layer opacity slider');
    const thickness = field('Stroke thickness slider');
    const surface = board.locator('.shape-surface');
    const layer = board.locator('.canvas-layer[data-layer-kind="shape"]');
    assert.equal(Number(await radius.getAttribute('max')), Math.min(await numeric('W'), await numeric('H')) / 2);
    const initialRadius = await numeric('Corner radius');
    await moveSlider(radius, 0.06);
    await page.mouse.down();
    const trackDuringDrag = await radius.boundingBox();
    await moveSlider(radius, 0.71, 8);
    const box = await radius.boundingBox();
    const { x } = await positionSlider(radius, 0.71);
    const changedRadius = Math.round((x - box.x - 2) / (box.width - 4) * Number(await radius.getAttribute('max')));
    await reached('Corner radius', changedRadius);
    assert.ok(Math.abs(box.width - trackDuringDrag.width) < 1, 'Slider width must stay stable across digit changes during a drag');
    assert.ok(await radius.locator('..').locator('.material-slider-value').isVisible());
    assert.ok(changedRadius > initialRadius);
    assert.equal(await surface.evaluate(node => parseFloat(node.style.borderRadius)), changedRadius);
    await page.mouse.up();
    await reached('Corner radius', changedRadius);
    await button('Undo (Ctrl+Z)').click();
    await reached('Corner radius', initialRadius);
    await button('Redo (Ctrl+Shift+Z)').click();
    await reached('Corner radius', changedRadius);
    await moveSlider(radius, 0.22);
    await page.mouse.down();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await reached('Corner radius', changedRadius);
    await opacity.press('Home');
    assert.equal(await layer.evaluate(node => Number(node.style.opacity)), 0);
    await opacity.press('Shift+ArrowRight');
    assert.equal(await numeric('Layer opacity'), 10);
    await opacity.press('Alt+ArrowRight');
    assert.equal(await numeric('Layer opacity'), 10.1);
    await opacity.press('PageUp');
    assert.equal(await numeric('Layer opacity'), 20.1);
    await enter('Layer opacity', 82.75);
    assert.equal(await layer.evaluate(node => Number(node.style.opacity)), 0.8275);
    if (name === 'chromium') {
      const cdp = await context.newCDPSession(page);
      const point = await positionSlider(opacity, 0.83);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      const to = await positionSlider(opacity, 0.58);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] });
      await reached('Layer opacity', 58, 1);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await button('Undo (Ctrl+Z)').click();
      await reached('Layer opacity', 82.75);
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mousePressed', pointerType: 'pen', button: 'left', buttons: 1, ...point, clickCount: 1,
      });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', pointerType: 'pen', buttons: 1, ...to });
      await reached('Layer opacity', 58, 1);
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased', pointerType: 'pen', button: 'left', ...to, clickCount: 1,
      });
      await button('Undo (Ctrl+Z)').click();
      await reached('Layer opacity', 82.75);
      await cdp.detach();
    } else {
      await opacity.locator('..').tap();
      assert.ok(Math.abs(await numeric('Layer opacity') - 50) <= 1);
      await button('Undo (Ctrl+Z)').click();
      await reached('Layer opacity', 82.75);
    }
    await thickness.press('Home');
    await thickness.press('ArrowRight');
    assert.equal(await numeric('Stroke thickness'), 0.5);
    assert.equal(await surface.evaluate(node => parseFloat(node.style.borderWidth)), 0.5);
    await enter('Stroke thickness', 42.75);
    assert.equal(await numeric('Stroke thickness'), 42.75);
    assert.equal(await thickness.getAttribute('aria-valuetext'), '42.75 px');
    assert.equal(await thickness.inputValue(), '24');
    assert.equal(await surface.evaluate(node => parseFloat(node.style.borderWidth)), 42.75);
    await thickness.press('ArrowRight');
    assert.equal(await numeric('Stroke thickness'), 42.75);
    await enter('Corner radius', 4);
    assert.equal(await surface.evaluate(node => parseFloat(node.style.borderRadius)), 4);
    await enter('Corner radius', 48);
    assert.equal(await surface.evaluate(node => parseFloat(node.style.borderRadius)), 48);
    await enter('Stroke thickness', 18.25);
    assert.equal(await surface.evaluate(node => parseFloat(node.style.borderWidth)), 18.25);
    await checkRows(['Corner radius', 'Layer opacity', 'Stroke thickness'], 'Layer opacity', [0, 9, 78, 100]);
    await enter('Stroke thickness', 42.75);
    await button('Add state').click();
    await shapeRow.click();
    await opacity.press('Home');
    await enter('Layer opacity', '');
    assert.equal(await numeric('Layer opacity'), 82.75);
    await page.waitForFunction(() => Object.keys(localStorage).some(key =>
      localStorage.getItem(key).includes('"strokeWidth":42.75')));
    await page.reload();
    await shapeRow.click();
    assert.equal(await numeric('Stroke thickness'), 42.75);
    assert.equal(await numeric('Layer opacity'), 82.75);
  }

  const fill = button('Fill color');
  if (await fill.getAttribute('aria-expanded') === 'false') await fill.click();
  await button('Fill linear gradient').click();
  await enter('Fill stop 1 hex value', '#ab09ef');
  await enter('Fill stop 1 opacity', 0);
  await button('Fill stop 2 color').click();
  assert.equal(await field('Fill stop 1 hex value').inputValue(), '#ab09ef');
  assert.equal(await numeric('Fill stop 2 position'), 100);
  assert.equal(await numeric('Fill stop 2 opacity'), 100);
  const selected = inspector.locator('.gradient-stop-row.is-selected');
  assert.equal(await selected.count(), 1);

  if (!baseline) {
    for (const width of [240, 260, 280, 300, 320, 375]) {
      await resize(width);
      const metrics = await selected.evaluate(row => {
        const round = Math.round;
        const rect = selector => row.querySelector(selector).getBoundingClientRect();
        const bounds = row.getBoundingClientRect();
        const hex = rect('.hex-field');
        const opacity = rect('.prop-num-field:nth-last-child(2)');
        const remove = rect('.gradient-row-remove');
        const painted = getComputedStyle(row).backgroundColor;
        return {
          width: round(row.closest('.inspector').getBoundingClientRect().width),
          rightGap: round(bounds.right - remove.right),
          deleteGap: round(remove.left - opacity.right),
          hexWidth: round(hex.width),
          overflow: row.scrollWidth - row.clientWidth,
          painted,
        };
      });
      assert.equal(metrics.width, width);
      assert.ok(metrics.rightGap <= 5 && metrics.deleteGap <= 5 && metrics.deleteGap >= 0, JSON.stringify(metrics));
      assert.ok(metrics.hexWidth >= 87 && metrics.overflow <= 1, JSON.stringify(metrics));
      assert.notEqual(metrics.painted, 'rgba(0, 0, 0, 0)');
    }
  }
  await resize(375);
  await selected.scrollIntoViewIfNeeded();
  await capture(contents, 'gradient-wide-light');
  await resize(240);
  await capture(contents, 'gradient-narrow-light');
  if (!baseline) {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await capture(contents, 'gradient-narrow-dark');
    await button('Personalize theme').click();
    await button('Create custom theme').click();
    await field('Theme name').fill('Slider review');
    await field('Primary seed hex value').fill('#473fad');
    await field('Primary seed hex value').press('Enter');
    await button('Apply').click();
    await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
    await button('Close personalization panel').click();
    await capture(contents, 'gradient-narrow-custom');
    await resize();
    for (const width of [240, 260, 280, 300, 320, 375]) {
      await page.setViewportSize({ width, height: 720 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, width + ' px viewport overflows by ' + overflow);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await resize();
  await page.mouse.move(cx + 120, cy + 90);
  await page.keyboard.press('p');
  await page.mouse.click(cx - 70, cy + 75);
  await page.mouse.click(cx + 110, cy + 90);
  await page.keyboard.press('Enter');
  await button('Select tool (V)').click();
  const trim = inspector.locator('.prop-group').filter({ has: page.getByRole('heading', { name: 'Stroke trim' }) });
  await trim.scrollIntoViewIfNeeded();
  await height(name + ' stroke trim', trim);
  await capture(trim, 'stroke-trim');
  if (!baseline) {
    await field('Stroke offset slider').press('Home');
    await checkRows(['Stroke start', 'Stroke end', 'Stroke offset'], 'Stroke offset', [-100, -9, 0, 48, 100]);
    const direction = inspector.getByRole('group', { name: 'Stroke direction' });
    const [group, forward, reverse] = await Promise.all([
      direction.boundingBox(), direction.getByRole('button', { name: 'Forward' }).boundingBox(),
      direction.getByRole('button', { name: 'Reverse' }).boundingBox(),
    ]);
    assert.ok(Math.abs(forward.width - reverse.width) < 1);
    assert.ok(group.width - forward.width - reverse.width < 12);
    await direction.getByRole('button', { name: 'Forward' }).press('ArrowRight');
    assert.equal(await direction.getByRole('button', { name: 'Reverse' }).getAttribute('aria-pressed'), 'true');
    assert.equal(await inspector.getByText('Edited', { exact: true }).count(), 0);
    assert.equal(await inspector.getByRole('button', { name: /^Reset/ }).count(), 0);
  }
}

try {
  for (const engine of [chromium, webkit]) {
    const channel = engine === chromium ? process.env.CAC_QA_CHROMIUM_CHANNEL : undefined;
    const browser = await engine.launch(channel ? { channel } : {});
    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 }, hasTouch: true, reducedMotion: 'reduce',
      });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      try {
        await checkInspector(context, engine.name());
      } finally {
        await context.close();
      }
      if (!baseline) await checkStrokeTrim(browser, origin);
      console.log('Passed ' + (baseline ? 'baseline captures' : 'R5B inspector and trim Preview/export') + ' in ' + engine.name());
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
}
