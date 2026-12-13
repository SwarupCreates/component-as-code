import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

const widths = [240, 260, 280, 300, 320, 375];
const captures = process.env.CAC_QA_CAPTURE;
if (captures) await mkdir(captures, { recursive: true });

async function check(page, origin, engine) {
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const board = page.locator('.artboard');
  const inspector = page.locator('.inspector');
  const shot = (locator, name) => captures && locator.screenshot({
    path: join(captures, engine + '-' + name + '.png'), animations: 'disabled',
  });
  const layout = () => page.evaluate(() => {
    const dock = document.querySelector('.variant-picker').getBoundingClientRect();
    const toolbar = document.querySelector('.editor-floating-toolbar').getBoundingClientRect();
    const board = document.querySelector('.artboard').getBoundingClientRect();
    return {
      vw: innerWidth, vh: innerHeight,
      sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
      dock: dock.bottom, toolbar: toolbar.bottom, board: board.height,
      offenders: document.documentElement.scrollWidth > innerWidth ? [...document.querySelectorAll('body *')]
        .filter(node => node.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 20).map(node => [node.tagName, String(node.className), Math.round(node.getBoundingClientRect().right)]) : [],
    };
  });

  await page.goto(origin + '/#playground');
  await board.waitFor();
  assert.equal(await button('Text Tool (T)').locator('svg[data-symbol="title"] path').count(), 1);
  for (const width of [...widths, 768, 960, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: width <= 960 ? 667 : 900 });
    const result = await layout();
    assert.ok(result.sw <= width && result.sh <= result.vh && result.dock <= result.vh &&
      result.toolbar <= result.vh && result.board > 100, JSON.stringify(result));
    if (width === 240) await shot(page, 'playground-240');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await board.click({ position: { x: 45, y: 60 } });
  for (const color of ['#eeede7', '#ffffff', '#111111', '#650d21', '#808080', '#1651fe', '#ffeb00', '#ead9fb']) {
    if (color !== '#eeede7') {
      await field('Board background hex value').fill(color);
      await field('Board background hex value').press('Enter');
    }
    const colors = await board.evaluate(node => {
      const css = getComputedStyle(node);
      const ink = css.getPropertyValue('--board-ink').trim();
      const boardColor = css.getPropertyValue('--board-background').trim();
      const luminance = hex => [1, 3, 5].map((i, j) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][j];
      }).reduce((sum, v) => sum + v, 0);
      const l = [luminance(ink), luminance(boardColor)].sort((a, b) => b - a);
      return { ink, boardColor, contrast: (l[0] + .05) / (l[1] + .05), cursor: css.cursor };
    });
    assert.equal(colors.boardColor, color);
    assert.ok(colors.contrast >= 4.49 && colors.cursor.includes(encodeURIComponent(colors.ink)), JSON.stringify(colors));
    console.log(engine, color, colors.ink, colors.contrast.toFixed(2));
    if (color === '#650d21') {
      await button('Personalize theme').click();
      await button('Dark theme').click();
      await button('Close personalization panel').click();
      assert.equal(await board.evaluate(node => getComputedStyle(node).cursor), colors.cursor);
      await button('Personalize theme').click();
      await button('Create custom theme').click();
      await field('Theme name').fill('Contrast QA');
      await field('Primary seed hex value').fill('#473fad');
      await field('Primary seed hex value').press('Enter');
      await button('Apply').click();
      await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
      await button('Close personalization panel').click();
      assert.equal(await board.evaluate(node => getComputedStyle(node).cursor), colors.cursor);
      await button('Text Tool (T)').click();
      await board.click({ position: { x: 120, y: 130 } });
      const editor = field('Canvas text');
      await editor.fill('Text editing');
      assert.equal(await editor.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)');
      await shot(board, 'custom-dark-red-text');
      await editor.fill('');
      await editor.press('Escape');
      await board.click({ position: { x: 45, y: 60 } });
      await button('Personalize theme').click();
      await button('Light theme').click();
      await button('Close personalization panel').click();
    }
  }

  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await button('Select shape Rectangle').click();
  const position = field('X').locator('xpath=../../..');
  for (const width of widths) {
    await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
    const measure = await position.evaluate(node => ({
      width: node.getBoundingClientRect().width,
      inspector: node.closest('.inspector').getBoundingClientRect().width,
      columns: getComputedStyle(node.closest('.precision-grid')).gridTemplateColumns,
    }));
    assert.equal(measure.inspector, width);
    console.log(engine, 'position', measure);
  }
  await inspector.evaluate(node => node.style.removeProperty('width'));
  for (const width of [1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(Math.abs((await field('X').boundingBox()).y - (await field('Y').boundingBox()).y) < 1);
    const opacity = await field('Layer opacity').boundingBox();
    const track = await field('Layer opacity slider').boundingBox();
    assert.ok(Math.abs(track.y + track.height / 2 - opacity.y - opacity.height / 2) < 1);
    assert.ok(opacity.x + opacity.width <= track.x);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [label, value] of [['X', '-1234.56'], ['W', '148'], ['Scale', '1.25'], ['Layer opacity', '100']]) {
    const input = field(label);
    await input.fill(value);
    await input.press('Enter');
    const spacing = await input.evaluate(node => {
      const style = getComputedStyle(node);
      const sample = document.createElement('span');
      sample.style.cssText = 'position:fixed;visibility:hidden;white-space:pre;inline-size:max-content';
      sample.style.fontFamily = style.fontFamily;
      sample.style.fontSize = style.fontSize;
      sample.style.fontWeight = style.fontWeight;
      sample.style.fontStyle = style.fontStyle;
      sample.style.fontVariantNumeric = style.fontVariantNumeric;
      sample.style.fontVariationSettings = style.fontVariationSettings;
      sample.style.letterSpacing = style.letterSpacing;
      sample.textContent = node.value;
      document.body.append(sample);
      const renderedWidth = sample.getBoundingClientRect().width;
      sample.remove();
      const valueRect = node.getBoundingClientRect();
      const unit = node.closest('.prop-num-wrap').querySelector('.prop-unit').getBoundingClientRect();
      return { gap: unit.left - valueRect.left - renderedWidth, input: valueRect.width, renderedWidth, value: node.value };
    });
    assert.ok(spacing.gap >= -1 && spacing.gap <= 6, label + ' visible number-to-unit spacing ' + JSON.stringify(spacing));
  }
  await button('Center (0, 0)').click();
  await shot(field('Rotation').locator('xpath=../../../..'), 'transform');
  await field('Stroke thickness').fill('14');
  await field('Stroke thickness').press('Enter');
  const joinControl = page.getByRole('group', { name: 'Stroke join', exact: true });
  const shape = board.locator('[data-layer-kind="shape"] .shape-surface');
  assert.equal(await page.getByRole('group', { name: 'Stroke cap', exact: true }).count(), 0);
  for (const join of ['Bevel', 'Round', 'Miter']) {
    await joinControl.getByRole('button', { name: join, exact: true }).click();
    if (join === 'Miter') assert.equal(await shape.evaluate(el => el.localName), 'div');
    else assert.equal(await shape.locator('path').getAttribute('stroke-linejoin'), join.toLowerCase());
    await shot(shape, 'rectangle-' + join.toLowerCase());
  }
  await joinControl.getByRole('button', { name: 'Round', exact: true }).click();
  await button('Add state').click();
  await page.locator('.layer-item[data-layer-kind="shape"] .layer-row').click();
  await joinControl.getByRole('button', { name: 'Bevel', exact: true }).click();
  assert.equal(await shape.locator('path').getAttribute('stroke-linejoin'), 'bevel');
  assert.equal(await button('Reset Stroke join to Default').count(), 0);
  await joinControl.getByRole('button', { name: 'Round', exact: true }).click();
  assert.equal(await shape.locator('path').getAttribute('stroke-linejoin'), 'round');
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await shape.locator('path').getAttribute('stroke-linejoin'), 'bevel');
  await button('Redo (Ctrl+Shift+Z)').click();
  assert.equal(await shape.locator('path').getAttribute('stroke-linejoin'), 'round');
  await button('Preview').click();
  const previewStroke = board.locator('.preview-hit .shape-vector-surface path[stroke-linejoin="round"]');
  await previewStroke.waitFor({ state: 'attached' });
  await button('Design').click();
  for (const animationEngine of ['framer-motion', 'animejs', 'css']) {
    await button('Export code').click();
    await chooseExportProjectEngine(page, animationEngine);
    const popup = page.context().waitForEvent('page');
    await launchExportFixture(page);
    const generated = await popup;
    await generated.locator('main path[stroke-linejoin="round"]').waitFor({ state: 'attached' });
    await generated.close();
    await page.keyboard.press('Escape');
  }
  await page.locator('.layer-item[data-layer-kind="shape"] .layer-row').click();
  await button('Fill color').click();
  await button('Fill linear gradient').click();
  const fill = inspector.locator('.unified-paint').first();
  const gap = await fill.evaluate(node => {
    const bottom = Math.max(...['.spectrum-hue', '.spectrum-hue-thumb'].map(selector =>
      node.querySelector(selector).getBoundingClientRect().bottom));
    return node.querySelector('.gradient-stop-strip').getBoundingClientRect().top - bottom;
  });
  assert.ok(gap >= 8 && gap <= 14, 'Hue to stop track clearance: ' + gap);
  console.log(engine, 'hue to stop track', gap);
  await shot(fill, 'gradient-spacing');
  await button('Import SVG').click();
  await field('Raw SVG markup').fill('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 50"><rect width="80" height="50" fill="#ad2453"/></svg>');
  await button('Add SVG to canvas').click();
  await inspector.getByRole('button', { name: /fill\) swatch/i }).first().click();
  const slider = inspector.locator('.selection-colors-group').getByRole('slider', { name: /opacity slider/i });
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  await page.mouse.move(box.x + box.width * .9, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .26, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  assert.ok(Number(await slider.inputValue()) < 50);
  await shot(slider.locator('..'), 'material-slider');
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await slider.inputValue(), '100');
  await slider.press('ArrowLeft');
  assert.equal(await slider.inputValue(), '99');
  await slider.locator('..').tap({ position: { x: box.width * .6, y: box.height / 2 } });
  assert.ok(Math.abs(Number(await slider.inputValue()) - 60) <= 2);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await slider.inputValue(), '99');
  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await button('Select shape Hexagon').click();
  await field('Stroke thickness').fill('12');
  await field('Stroke thickness').press('Enter');
  await joinControl.getByRole('button', { name: 'Bevel', exact: true }).click();
  const polygonStroke = board.locator('[data-layer-kind="shape"] .shape-surface path[stroke-linejoin="bevel"]');
  assert.equal(await polygonStroke.count(), 1);
  await page.waitForFunction(() => localStorage.getItem('cac.saved-components.v1')?.includes('"strokeLinejoin":"bevel"'));
  await page.reload();
  await polygonStroke.waitFor({ state: 'attached' });

}

const site = await preview({
  build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true, reducedMotion: 'reduce' });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(6500);
      await check(page, origin, engine.name());
      console.log('Passed UI-QA-R2 interface and canvas checks in ' + engine.name());
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
}
