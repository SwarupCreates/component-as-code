import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';

export async function checkPathMorph(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    const board = page.locator('.artboard');
    const drawing = board.locator('[data-layer-kind="path"] .shape-vector-surface > path').first();
    const state = name => chooseField(page.getByLabel('Design variant',{exact:true}), { label: name });
    const renameState = async name => {
      await page.locator('.state-inline-name-btn').click();
      await page.getByLabel('State name', { exact: true }).fill(name);
      await page.getByLabel('State name', { exact: true }).press('Enter');
    };
    await page.goto(origin + '/#playground');
    const box = await board.boundingBox();
    assert.ok(box);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.keyboard.press('p');
    await page.mouse.click(x - 100, y + 10);
    await page.mouse.move(x - 35, y - 40);
    await page.mouse.down();
    await page.mouse.move(x - 8, y - 50, { steps: 4 });
    await page.mouse.up();
    await page.mouse.click(x + 30, y);
    await page.keyboard.press('Enter');
    const base = await drawing.getAttribute('d');
    await button('Select tool (V)').click();
    await button('Add state').click();
    assert.equal(await page.getByLabel('Path geometry scope').count(), 0);
    await button('Edit points').click();
    if (process.env.CAC_QA_CAPTURE) await page.screenshot({ path: process.env.CAC_QA_CAPTURE + '/' + browser.browserType().name() + '-geometry.png' });
    const anchor = await board.locator('[data-vector-overlay="points"] [data-vector-anchor]').last().boundingBox();
    assert.ok(anchor);
    await page.mouse.move(anchor.x + anchor.width / 2, anchor.y + anchor.height / 2);
    await page.mouse.down();
    await page.mouse.move(anchor.x + anchor.width / 2 + 45, anchor.y + anchor.height / 2 + 50, { steps: 6 });
    await page.mouse.up();
    const changed = await drawing.getAttribute('d');
    assert.notEqual(changed, base);
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await drawing.getAttribute('d'), base);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.equal(await drawing.getAttribute('d'), changed);
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await renameState('Morph');
    await page.getByRole('tab', { name: 'Design', exact: true }).click();
    await state('Default');
    assert.equal(await drawing.getAttribute('d'), base);
    await state('Morph');
    assert.equal(await drawing.getAttribute('d'), changed);
    await page.waitForFunction(() => {
      const id = localStorage.getItem('cac.active-component-id.v1');
      const entries = JSON.parse(localStorage.getItem('cac.saved-components.v1') ?? '[]');
      return entries.find(entry => entry.id === id)?.project.states.some(item =>
        item.name === 'Morph' && Object.values(item.layers).some(layer => layer.pathGeometry),
      );
    });
    await page.reload();
    await state('Morph');
    await page.locator('.layer-panel .layer-item .layer-row').first().click();
    assert.equal(await drawing.getAttribute('d'), changed);
    assert.equal(await page.getByLabel('Path geometry scope').count(), 0);
    await button('Add state').click();
    assert.equal(await page.getByLabel('Path geometry scope').count(), 0);
    await button('Edit points').click();
    const midway = await drawing.evaluate(path => {
      const point = path.getPointAtLength(path.getTotalLength() * 0.18).matrixTransform(path.getScreenCTM());
      return { x: point.x, y: point.y };
    });
    await page.mouse.move(midway.x, midway.y);
    await page.waitForFunction(() => document.querySelector('.artboard').dataset.canvasCursor === 'pen-add');
    await page.mouse.click(midway.x, midway.y);
    await page.getByText(/Geometry switches instantly/).waitFor();
    const incompatible = await drawing.getAttribute('d');
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await renameState('Different topology');
    await page.locator('.graph-node').first().click();
    await button('Add interaction').click();
    await chooseField(page.getByLabel('Interaction trigger').last(), 'while-hovering');
    await chooseField(page.getByLabel('Destination state').last(), { label: 'Morph' });
    await page.locator('.proto-layer-timing summary').click();
    await chooseField(page.getByLabel('Layer motion easing'), 'linear');
    await page.getByRole('spinbutton', { name: 'Layer motion duration ms', exact: true }).fill('550');
    await button('Add interaction').click();
    await chooseField(page.getByLabel('Destination state').last(), { label: 'Different topology' });
    await button('Preview').click();

    const endpoints = [Number(base.match(/(-?[\d.]+)$/)[1]), Number(changed.match(/(-?[\d.]+)$/)[1])];
    assert.notEqual(endpoints[0], endpoints[1]);
    const progress = (target, phase) => target.waitForFunction(({ endpoints, phase, selector }) => {
      const d = document.querySelector(selector)?.getAttribute('d');
      if (!d) return false;
      const y = Number(d.match(/(-?[\d.]+)$/)?.[1]);
      const p = (y - endpoints[0]) / (endpoints[1] - endpoints[0]);
      if (phase === 'during') return p > 0.12 && p < 0.88;
      return Math.abs(p - (phase === 'start' ? 0 : 1)) < 0.005;
    }, { endpoints, phase, selector: target === page ? '.preview-hit .shape-vector-surface path' : 'main button svg path' });
    const exercise = async (target, activation, engine) => {
      await progress(target, 'start');
      await activation.hover();
      if (engine !== 'css') await progress(target, 'during');
      await progress(target, 'end');
      await target.mouse.move(1, 1);
      if (engine !== 'css') await progress(target, 'during');
      await progress(target, 'start');
      await activation.evaluate(element => element.click());
      await target.waitForFunction(({ selector, count }) => {
        const d = document.querySelector(selector)?.getAttribute('d') ?? '';
        return (d.match(/[LC]/g) ?? []).length === count;
      }, {
        selector: target === page ? '.preview-hit .shape-vector-surface path' : 'main button svg path',
        count: incompatible.match(/[LC]/g).length,
      }, { timeout: 450 });
    };
    await exercise(page, board.locator('.preview-hit'), 'framer-motion');
    await button('Export code').click();
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await chooseExportProjectEngine(page, engine);
      const popup = context.waitForEvent('page');
      await launchExportFixture(page);
      const tab = await popup;
      await tab.bringToFront();
      await exercise(tab, tab.locator('main button'), engine);
      await tab.close();
    }
    console.log('Passed state-specific Pen geometry, anchor drag, undo and redo, reload, topology diagnostics and forward/reverse morph exports.');
  } finally {
    await context.close();
  }
}
