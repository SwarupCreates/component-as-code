import { selectVariant } from './variant-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';

const font = process.env.CAC_QA_ROBOTO_FLEX_TTF;
assert.ok(font, 'Set CAC_QA_ROBOTO_FLEX_TTF to the reference font');
const output = process.env.CAC_QA_CAPTURE;
if (output) await mkdir(output, { recursive: true });
const origin = process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317';
const storageKey = 'cac.saved-components.v1';
const axisRuns = values => values.map((axes, index) => ({
  id: 'letter-' + index, start: index, end: index + 1, style: { axes },
}));
const transition = { animation: 'smart-animate', easing: 'linear', durationMs: 1400 };
const state = (id, name, interactions, layers, isBase = false) => ({
  id, name, interactions, layers, isBase, root: { x: 0, y: 0, rotation: 0, scale: 1 },
});
const interaction = (trigger, destinationStateId) => ({
  id: trigger + destinationStateId, trigger, action: 'change-to', destinationStateId, transition,
});
const hover = axisRuns([{ wght: 860, wdth: 142 }, { wght: 250, wdth: 54 }, { slnt: -10 }]);
const pressed = axisRuns([{ wght: 310, wdth: 64 }, { wght: 740, wdth: 135 }, { wght: 620, slnt: -4 }]);
const project = {
  fileName: 'State Typography Fixture', motionEngine: 'framer-motion',
  layers: [{ id: 'cac', name: 'CAC', kind: 'text', visible: true, text: 'CAC',
    font: { family: 'Roboto Flex', weight: 400, style: 'normal', metadata: {
      variants: [{ style: 'normal', weight: 400 }], scripts: ['Latin'], axes: [
        { tag: 'wght', min: 100, max: 1000, initial: 400 },
        { tag: 'wdth', min: 25, max: 151, initial: 100 },
        { tag: 'slnt', min: -10, max: 0, initial: 0 },
      ],
    } },
    typography: { size: 84, lineHeight: 1.25, wrap: true, align: 'center', letterSpacing: 0, sizing: 'auto-width' } },
  { id: 'nested', name: 'Rotated and reflected', kind: 'group', visible: true, childrenIds: ['wrapped'] },
  { id: 'wrapped', name: 'Auto height', kind: 'text', visible: true, parentId: 'nested', text: 'Wrapped text across multiple lines',
    typography: { size: 18, lineHeight: 1.25, wrap: true, align: 'start', letterSpacing: 0, sizing: 'auto-height' } },
  { id: 'fixed', name: 'Fixed', kind: 'text', visible: true, text: 'Fixed frame',
    typography: { size: 20, lineHeight: 1.25, wrap: true, align: 'start', letterSpacing: 0, sizing: 'fixed' } }],
  states: [
    state('rest', 'Default', [interaction('while-hovering', 'hover')], {
      cac: { width: 220, height: 120 },
      nested: { width: 160, height: 120, x: -230, rotation: 17, flipX: true },
      wrapped: { width: 142, height: 30 },
      fixed: { width: 116, height: 70, x: 210 },
    }, true),
    state('hover', 'Hover', [interaction('while-pressing', 'pressed'), interaction('mouse-leave', 'rest')], {
      cac: { x: 25, rotation: 12, scale: 1.12, opacity: 0.8, textRuns: hover, textTypography: { size: 106 } },
      wrapped: { textTypography: { size: 35 } },
      fixed: { textTypography: { size: 40 } },
    }),
    state('pressed', 'Pressed', [], { cac: { textRuns: pressed, textTypography: { size: 92 } } }),
  ],
};

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, reducedMotion: 'no-preference' });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    await context.route('**/fonts/authored-roboto-flex.ttf', route => route.fulfill({ path: font, contentType: 'font/ttf' }));
    await context.addInitScript(({ key, project }) => {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, JSON.stringify([{ id: 'a3-fixture', project, updatedAt: 1 }]));
      localStorage.setItem('cac.active-component-id.v1', 'a3-fixture');
    }, { key: storageKey, project });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const button = name => page.getByRole('button', { name, exact: true });
    const waitAxis = (axis, min, max) => page.waitForFunction(({ axis, min, max }) => {
      const node = document.querySelector('.preview-hit [data-text-run="segment-0"]');
      if (!node) return false;
      const value = Number(getComputedStyle(node).fontVariationSettings.split(', ').find(item => item.startsWith('"' + axis + '" '))?.split(' ').at(-1));
      return min <= value && value <= max;
    }, { axis, min, max });
    const storeProject = () => page.evaluate(key => JSON.parse(localStorage.getItem(key))[0].project, storageKey);
    await page.goto(origin + '/#playground');
    const artwork = page.locator('.artboard [data-layer-id="cac"] [data-native-text]');
    await selectVariant(page, 'Hover');
    assert.equal(await artwork.evaluate(node => getComputedStyle(node).fontSize), '106px');
    await artwork.dblclick();
    const editor = page.getByRole('textbox', { name: 'Canvas text' });
    await editor.evaluate(node => {
      node.focus();
      const letter = node.querySelector('[data-text-run]').firstChild;
      node.ownerDocument.getSelection().setBaseAndExtent(letter, 0, letter, 1);
    });
    await button('Type settings').click();
    const weight = page.getByRole('spinbutton', { name: 'Weight', exact: true });
    await weight.fill('900');
    await weight.press('Enter');
    await button('Close type settings').click();
    await editor.press('Control+Enter');
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))[0].project.states[1].layers.cac.textRuns[0].style.axes.wght === 900, storageKey);
    assert.equal((await storeProject()).layers[0].runs, undefined);
    assert.equal((await storeProject()).states[2].layers.cac.textRuns[0].style.axes.wght, 310);
    await page.getByRole('spinbutton', { name: 'Font size', exact: true }).fill('');
    await page.getByRole('spinbutton', { name: 'Font size', exact: true }).press('Enter');
    assert.equal(await artwork.evaluate(node => getComputedStyle(node).fontSize), '84px');
    await button('Undo (Ctrl+Z)').click();
    assert.equal(await artwork.evaluate(node => getComputedStyle(node).fontSize), '106px');
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))[0].project.states[1].layers.cac.textTypography?.size === 106, storageKey);
    const saved = await storeProject();
    await selectVariant(page, 'Default');
    assert.equal(await artwork.evaluate(node => getComputedStyle(node).fontSize), '84px');
    await button('Preview').click();
    const hit = page.locator('.preview-hit');
    const letters = hit.locator('[data-native-text]').filter({ hasText: /^CAC$/ });
    const measured = name => hit.locator('[data-native-text]').filter({ hasText: name })
      .evaluate(node => [node.offsetWidth, node.offsetHeight, Number.parseFloat(getComputedStyle(node).fontSize)]);
    const raster = async name => {
      const path = output ? join(output, engine.name() + '-' + name + '.png') : undefined;
      return letters.screenshot({ path });
    };
    await waitAxis('wght', 400, 400);
    const restRaster = await raster('default');
    const restWidth = (await letters.boundingBox()).width;
    const restWrapped = await measured('Wrapped text');
    const restFixed = await measured('Fixed frame');
    const box = await hit.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await waitAxis('wght', 510, 680);
    const intermediate = await raster('intermediate');
    await waitAxis('wght', 900, 900);
    const hoverRaster = await raster('hover');
    const hoverWrapped = await measured('Wrapped text');
    const hoverFixed = await measured('Fixed frame');
    assert.equal(hoverWrapped[0], restWrapped[0]);
    assert.ok(hoverWrapped[1] > restWrapped[1]);
    assert.deepEqual(hoverFixed.slice(0, 2), restFixed.slice(0, 2));
    assert.equal(hoverFixed[2], 40);
    assert.ok(!intermediate.equals(restRaster) && !intermediate.equals(hoverRaster));
    assert.ok((await letters.boundingBox()).width > restWidth + 10);
    assert.deepEqual(await letters.locator('[data-text-run]').allTextContents(), ['C', 'A', 'C']);
    await page.mouse.down();
    await waitAxis('wght', 310, 310);
    const pressRaster = await raster('pressed');
    assert.ok(!hoverRaster.equals(pressRaster));
    await page.mouse.up();
    await waitAxis('wght', 430, 700);
    const reverse = await raster('reverse');
    assert.ok(!reverse.equals(pressRaster) && !reverse.equals(hoverRaster));
    await page.mouse.move(5, 5);
    await waitAxis('wght', 400, 400);
    assert.deepEqual(await storeProject(), saved);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await waitAxis('wght', 900, 900);
    assert.equal(await letters.evaluate(node => getComputedStyle(node).transitionDuration), '0s');
    await button('Export code').click();
    await page.getByText('State typography is available in Playground Preview. This export uses the shared text styles.', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(engine.name() + ': state authoring, inheritance, CAC variable glyph rasters, reverse, interrupted motion and reduced motion passed');
  } finally {
    await browser.close();
  }
}
