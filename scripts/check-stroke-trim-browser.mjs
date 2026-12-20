import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';

export async function checkStrokeTrim(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    const numericField = name => page.getByRole('spinbutton', { name, exact: true });
    const board = page.locator('.artboard');
    const trim = 'path[pathLength="1"]';
    await page.goto(origin + '/#playground');
    await page.locator('.artboard').waitFor();
    await page.locator('.cac-startup').waitFor({state:'hidden'});
    const bounds = await board.boundingBox();
    assert.ok(bounds);
    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;

    // Two real Pen strokes form a handwritten "hi" mark.
    await page.keyboard.press('p');
    await page.mouse.click(centerX - 110, centerY - 65);
    await page.mouse.click(centerX - 110, centerY + 45);
    await page.mouse.move(centerX - 70, centerY);
    await page.mouse.down();
    await page.mouse.move(centerX - 47, centerY - 12);
    await page.mouse.up();
    await page.mouse.click(centerX - 36, centerY + 45);
    await page.keyboard.press('Enter');
    await numericField('Stroke end').fill('0');
    await page.mouse.click(centerX + 20, centerY);
    await page.mouse.click(centerX + 16, centerY + 41);
    await page.keyboard.press('Enter');
    await numericField('Stroke end').fill('0');
    await button('Select tool (V)').click();
    assert.equal(await board.locator(trim).count(), 2);
    assert.deepEqual(await board.locator(trim).evaluateAll(paths => paths.map(path => getComputedStyle(path).visibility)), ['hidden', 'hidden']);

    const ids = await board.locator('[data-layer-kind="path"]').evaluateAll(layers => layers.map(layer => layer.dataset.layerId));
    const strokeRow = id => page.locator(`.layer-panel [data-layer-id="${id}"] .layer-row`);
    await strokeRow(ids[0]).click();
    await strokeRow(ids[1]).click({ modifiers: ['Shift'] });
    await page.keyboard.press('ControlOrMeta+g');
    await strokeRow(ids[1]).click();
    await page.getByRole('group', { name: 'Stroke direction' }).getByRole('button', { name: 'Reverse' }).click();
    await button('Add state').click();
    for (const id of ids) {
      await strokeRow(id).click();
      await numericField('Stroke end').fill('100');
    }
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await page.locator('.state-inline-name-btn').click();
    await page.getByLabel('State name', { exact: true }).fill('Written');
    await page.getByLabel('State name', { exact: true }).press('Enter');
    await page.locator('.graph-node').first().click();
    await button('Add interaction').click();
    await chooseField(page.getByLabel('Interaction trigger').last(), 'while-hovering');
    await chooseField(page.getByLabel('Destination state').last(), { label: 'Written' });
    await page.locator('.layer-panel [data-layer-kind="group"] .layer-row').click();
    await page.locator('.proto-layer-timing summary').click();
    await page.getByRole('spinbutton', { name: 'Child stagger ms', exact: true }).fill('500');
    await strokeRow(ids[0]).click();
    await page.locator('.proto-layer-timing summary').click();
    await chooseField(page.getByLabel('Layer motion easing'), 'linear');
    await page.getByRole('spinbutton', { name: 'Layer motion duration ms', exact: true }).fill('220');
    await strokeRow(ids[1]).click();
    await page.locator('.proto-layer-timing summary').click();
    await chooseField(page.getByLabel('Layer motion easing'), 'linear');
    await page.getByRole('spinbutton', { name: 'Layer motion duration ms', exact: true }).fill('250');
    await button('Preview').click();

    const expectTrim = (target, stage) => target.waitForFunction(({ stage, trim }) => {
      const paths = [...document.querySelectorAll(trim)];
      if (paths.length !== 2) return false;
      const styles = paths.map(path => getComputedStyle(path));
      const lengths = styles.map(style => parseFloat(style.strokeDasharray));
      const hidden = styles.map(style => style.visibility === 'hidden');
      if (!styles.every(style => style.strokeOpacity === '1')) return false;
      if (stage === 'hidden') return hidden.every(Boolean);
      if (stage === 'partial-first') return lengths.some((length, i) => length > 0.1 && length < 0.95 && hidden[1 - i]);
      if (stage === 'partial-reverse') return lengths[1] > 0.1 && lengths[1] < 0.95 &&
        parseFloat(styles[1].strokeDashoffset) < -0.02 && lengths[0] > 0.99;
      return lengths.every(length => length > 0.99) && hidden.every(value => !value);
    }, { stage, trim: target === page ? '.preview-hit ' + trim : 'main ' + trim }, { timeout: 3000 }).catch(async error => {
      const samples = await target.locator(target === page ? '.preview-hit ' + trim : 'main ' + trim)
        .evaluateAll(paths => paths.map(path => [
          getComputedStyle(path).strokeDasharray, getComputedStyle(path).strokeOpacity,
          getComputedStyle(path).strokeDashoffset, path.style.transition,
        ]));
      throw new Error('Stroke trim ' + stage + ': ' + JSON.stringify(samples), { cause: error });
    });

    await expectTrim(page, 'hidden');
    await board.locator('.preview-hit').hover();
    await expectTrim(page, 'partial-first');
    await expectTrim(page, 'complete');
    await page.mouse.move(1, 1);
    await expectTrim(page, 'partial-reverse');
    await expectTrim(page, 'hidden');
    await button('Export code').click();
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await chooseExportProjectEngine(page, engine);
      const popup = context.waitForEvent('page');
      await launchExportFixture(page);
      const tab = await popup;
      await tab.bringToFront();
      await expectTrim(tab, 'hidden');
      await tab.locator('main button').hover();
      await expectTrim(tab, 'partial-first');
      await expectTrim(tab, 'complete');
      await tab.mouse.move(1, 1);
      await expectTrim(tab, 'partial-reverse');
      await expectTrim(tab, 'hidden');
      await tab.close();
    }
    console.log('Passed authoring two Pen strokes, sequential reveal with group staggering and independent durations, reverse drawing and retraction in all three exports.');
  } finally {
    await context.close();
  }
}
