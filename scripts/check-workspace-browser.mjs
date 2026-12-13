import { chooseField } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview } from 'vite';

const activeKey = 'cac.active-component-id.v1';
const savedKey = 'cac.saved-components.v1';
const panel = '.layer-panel .layer-item';
const activeProject = page => page.evaluate(({ activeKey, savedKey }) =>
  JSON.parse(localStorage.getItem(savedKey)).find(entry => entry.id === localStorage.getItem(activeKey)),
{ activeKey, savedKey });

async function rename(page, name) {
  await page.getByRole('button', { name: /File name:/ }).click();
  const title = page.getByLabel('Component file name', { exact: true });
  await title.fill(name);
  await title.press('Enter');
}

async function waitSaved(page) {
  await page.locator('.save-status[data-save-status="saved"]').waitFor({ state: 'attached' });
}

async function checkWorkspace(page, origin) {
  const button = name => page.getByRole('button', { name, exact: true });
  const myFiles = button('My Files');
  const board = page.locator('.artboard');
  const status = page.locator('.save-status');
  await page.goto(origin + '/#playground');
  await board.waitFor();
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'false');
  assert.equal(await status.getAttribute('data-save-status'), 'unsaved');
  assert.equal(await status.evaluate(el => el.tabIndex), -1);
  assert.equal(await page.locator('.empty-board-hint').count(), 0);
  await status.click();
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Tab');
  await myFiles.click();
  await page.getByText('Your saved projects will appear here.').waitFor();
  await myFiles.click();
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'false');

  await rename(page, 'Workspace A');
  await waitSaved(page);
  const pill = status.locator('.save-status-pill');
  assert.match(await pill.textContent(), /Saved$/);
  const a = (await activeProject(page)).id;
  await pill.waitFor({ state: 'detached' });
  await button('New component').click();
  await button('Create component').click();
  await rename(page, 'Workspace B');
  await waitSaved(page);
  const b = (await activeProject(page)).id;
  assert.notEqual(a, b);
  await myFiles.click();
  assert.equal(await button('Open Workspace B').getAttribute('aria-current'), 'true');
  await button('Open Workspace A').focus();
  await page.keyboard.press('Escape');
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'false');
  assert.equal(await myFiles.evaluate(el => document.activeElement === el), true);
  await myFiles.press('Enter');
  await page.locator('.inspector').getByRole('tab', { name: 'Prototype' }).click();
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('.inspector').getByRole('tab', { name: 'Prototype' }).getAttribute('aria-selected'), 'true');
  await page.locator('.inspector').getByRole('tab', { name: 'Design' }).click();
  await myFiles.click();
  await board.click({ position: { x: 40, y: 60 } });
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'false');
  await page.getByLabel('Board background hex value', { exact: true }).waitFor();
  assert.equal(await page.getByText(/Nothing selected/).count(), 0);

  // Hold animation frames across a title edit and switch, then replay stale callbacks.
  await myFiles.click();
  await page.evaluate(() => {
    const request = window.requestAnimationFrame;
    const queued = [];
    let id = 0;
    window.requestAnimationFrame = callback => { queued.push(callback); return --id; };
    window.stepSaveFrame = () => {
      for (const callback of queued.splice(0)) callback(performance.now());
    };
    window.releaseFrames = () => new Promise(resolve => {
      window.requestAnimationFrame = request;
      for (const callback of queued) request(callback);
      request(() => request(resolve));
    });
  });
  await rename(page, 'Workspace B latest');
  assert.equal(await status.getAttribute('data-save-status'), 'unsaved');
  await page.evaluate(() => window.stepSaveFrame());
  await page.locator('.save-status[data-save-status="saving"]').waitFor();
  assert.match(await pill.textContent(), /Saving$/);
  assert.equal(await pill.locator('.save-spinner').evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.equal((await activeProject(page)).project.fileName, 'Workspace B');
  await rename(page, 'Workspace B newest');
  assert.equal(await status.getAttribute('data-save-status'), 'unsaved');
  await page.evaluate(() => window.stepSaveFrame());
  await page.locator('.save-status[data-save-status="saving"]').waitFor();
  await button('Open Workspace A').dispatchEvent('click');
  await button('File name: Workspace A. Click to rename').waitFor();
  await page.evaluate(() => window.releaseFrames());
  await waitSaved(page);
  assert.equal(await pill.count(), 0);
  await myFiles.click();
  await button('Open Workspace B newest').click();
  await waitSaved(page);
  assert.equal((await activeProject(page)).id, b);
  await myFiles.click();
  assert.equal(await button('Open Workspace B newest').getAttribute('aria-current'), 'true');
  await button('Open Workspace A').click();

  await page.keyboard.press('p');
  const box = await board.boundingBox();
  await page.mouse.click(box.x + box.width / 2 - 50, box.y + box.height / 2 - 26);
  await page.mouse.click(box.x + box.width / 2 + 38, box.y + box.height / 2 + 32);
  await myFiles.click();
  await page.locator('[data-vector-overlay="draft"]').waitFor();
  await button('Open Workspace B newest').click();
  assert.equal(await page.locator(panel).count(), 0);
  assert.equal(await button('Undo (Ctrl+Z)').isDisabled(), true);
  await myFiles.click();
  await button('Open Workspace A').click();
  const path = page.locator(panel + '[data-layer-kind="path"]');
  await path.waitFor();
  assert.equal(await page.locator('[data-vector-overlay="draft"]').count(), 0);
  await page.keyboard.press('p');
  await page.mouse.click(box.x + box.width / 2 - 80, box.y + box.height / 2 - 55);
  await myFiles.click();
  await button('Open Workspace B newest').click();
  await myFiles.click();
  await button('Open Workspace A').click();
  assert.equal(await path.count(), 1);
  await path.locator('.layer-row').click();
  await button('Add state').click();
    assert.equal(await page.getByLabel('Path geometry scope').count(), 0);
  await button('Edit points').click();
  const anchor = await page.locator('[data-vector-overlay="points"] [data-vector-anchor]').first().boundingBox();
  assert.ok(anchor);
  await page.mouse.move(anchor.x + anchor.width / 2, anchor.y + anchor.height / 2);
  await page.mouse.down();
  await page.mouse.move(anchor.x + anchor.width / 2 + 23, anchor.y + anchor.height / 2 + 14, { steps: 6 });
  await page.mouse.up();
  await myFiles.click();
  await button('Open Workspace B newest').click();
  await myFiles.click();
  await button('Open Workspace A').click();
  const reopened = await activeProject(page);
  const vector = reopened.project.layers.find(layer => layer.kind === 'path');
  assert.equal(reopened.stateIndex, 1);
  assert.notDeepEqual(reopened.project.states[1].layers[vector.id].pathGeometry, vector.geometry);
  assert.equal(await page.locator('[data-vector-overlay="points"]').count(), 0);
  assert.equal(await button('Undo (Ctrl+Z)').isDisabled(), true);

  await page.evaluate(key => {
    window.originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Full', 'QuotaExceededError');
      return window.originalSetItem.call(this, name, value);
    };
  }, savedKey);
  await rename(page, 'Workspace A unsaved');
  await page.locator('.save-status[data-save-status="error"]').waitFor();
  assert.match(await pill.textContent(), /Save failed$/);
  assert.equal(await status.getByRole('status').textContent(), 'Save failed. Open My Files to retry.');
  await myFiles.click();
  await button('Open Workspace B newest').click();
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'true');
  await button('File name: Workspace A unsaved. Click to rename').waitFor();
  assert.match(await pill.textContent(), /Save failed$/);
  assert.equal((await activeProject(page)).project.fileName, 'Workspace A');
  await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
  await button('Retry local save').click();
  await waitSaved(page);
  assert.match(await pill.textContent(), /Saved$/);
  assert.equal((await activeProject(page)).project.fileName, 'Workspace A unsaved');
  await page.evaluate(({ savedKey, b }) => {
    const entries = JSON.parse(localStorage.getItem(savedKey));
    entries.find(entry => entry.id === b).project = null;
    localStorage.setItem(savedKey, JSON.stringify(entries));
  }, { savedKey, b });
  await button('Open Workspace B newest').click();
  await page.getByText(/This project is unavailable/).waitFor();
  assert.equal((await activeProject(page)).id, a);

  await button('Duplicate Workspace A unsaved').click();
  await button('File name: Workspace A unsaved Copy. Click to rename').waitFor();
  await myFiles.click();
  await button('Delete Workspace A unsaved Copy').click();
  assert.equal(await status.getAttribute('data-save-status'), 'unsaved');
  // Load many real project snapshots with stable IDs and verify contained scrolling at 375 px.
  await page.evaluate(({ savedKey, a }) => {
    const entries = JSON.parse(localStorage.getItem(savedKey));
    const source = entries.find(entry => entry.id === a);
    const copies = Array.from({ length: 24 }, (_, i) => ({
      ...source, id: 'fixture-' + i, project: { ...source.project, fileName: 'Fixture ' + i },
    }));
    localStorage.setItem(savedKey, JSON.stringify([...entries, ...copies]));
  }, { savedKey, a });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.reload();
  await myFiles.click();
  await button('Open Fixture 23').waitFor();
  const scroll = await page.locator('.my-files-scroll').evaluate(el => {
    el.scrollTop = el.scrollHeight;
    return { scrollTop: el.scrollTop, overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  assert.ok(scroll.scrollTop > 0);
  assert.equal(scroll.overflow, 0);
  await myFiles.click();
  assert.equal(await page.locator('.my-files-body').evaluate(el => el.getBoundingClientRect().height), 0);
  const fileName = page.getByRole('button', { name: /^File name:/ });
  const title = page.getByLabel('Component file name', { exact: true });
  await fileName.press('Enter');
  await title.fill('Cancelled title');
  await title.press('Escape');
  assert.match(await fileName.getAttribute('aria-label'), /Untitled/);
  assert.equal(await fileName.evaluate(el => document.activeElement === el), true);
  await fileName.tap();
  const longTitle = 'Workspace filename '.repeat(8).trim();
  await title.fill(longTitle);
  await title.press('Tab');
  await waitSaved(page);
  assert.equal((await activeProject(page)).project.fileName, longTitle);
  assert.equal(await fileName.locator('span').evaluate(el => el.scrollWidth > el.clientWidth), true);
  const bounds = await page.locator('.workbar-left').evaluate(bar => {
    const { left, right } = bar.getBoundingClientRect();
    return [...bar.children].every(el => {
      const box = el.getBoundingClientRect();
      return box.left >= left - 1 && box.right <= right + 1;
    });
  });
  assert.ok(bounds, 'Narrow workbar children should stay in their row');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await myFiles.waitFor();
  const heights = await myFiles.evaluate(async el => {
    const body = document.getElementById(el.getAttribute('aria-controls'));
    const start = performance.now();
    const frames = [body.getBoundingClientRect().height];
    el.click();
    while (performance.now() - start < 560) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      frames.push(body.getBoundingClientRect().height);
    }
    return frames;
  });
  assert.ok(heights.at(-1) > 100 && heights.some(value => value > 1 && value < heights.at(-1) - 1),
    `expected intermediate My Files spring heights, measured ${JSON.stringify(heights)}`);
  const mobilePrototype = page.locator('.inspector').getByRole('tab', { name: 'Prototype' });
  await mobilePrototype.click();
  assert.equal(await myFiles.getAttribute('aria-expanded'), 'false');
  assert.equal(await mobilePrototype.getAttribute('aria-selected'), 'true');
}

async function checkStacking(page, origin, resolveLayerTimings) {
  const button = name => page.getByRole('button', { name, exact: true });
  const row = name => page.locator(panel).filter({ has: button(name) });
  const rowIds = () => page.locator(panel).evaluateAll(rows => rows.map(row => row.dataset.layerId));
  const artwork = id => page.locator(`.artboard [data-layer-id="${id}"]`);
  const panelRow = id => page.locator(`${panel}[data-layer-id="${id}"]`);
  const names = () => page.locator(panel + ' .layer-name').allTextContents();
  async function clearCanvasSelection() {
    // WebKit automation can omit the first pointerdown after native HTML drag-and-drop.
    // Click empty canvas before sending the selection clicks.
    await page.locator('.artboard').click({ position: { x: 26, y: 42 } });
  }
  async function move(source, target, placement) {
    const rect = await target.boundingBox();
    const y = placement === 'above' ? 4 : placement === 'below' ? rect.height - 4 : rect.height / 2;
    await source.dragTo(target, { targetPosition: { x: 40, y } });
  }
  await page.goto(origin + '/#playground');
  for (const [name, color] of [['Back', '#c62828'], ['Middle', '#2e7d32'], ['Front', '#1565c0']]) {
    await button('Add shape').click();
    await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
    await button('Select shape Rounded square').click();
    await page.getByLabel('Fill hex value', { exact: true }).fill(color);
    await page.locator(panel + '.is-selected .layer-row').dblclick();
    const input = page.getByLabel('Layer name', { exact: true });
    await input.fill(name);
    await input.press('Enter');
  }
  assert.deepEqual(await names(), ['Front', 'Middle', 'Back']);
  const [front, middle, back] = await rowIds();
  await move(row('Back'), row('Front'), 'above');
  assert.deepEqual(await names(), ['Back', 'Front', 'Middle']);
  const top = await artwork(back).boundingBox();
  const x = top.x + top.width / 2;
  const y = top.y + top.height / 2;
  assert.deepEqual(await page.evaluate(({ x, y }) => {
    const hit = document.elementFromPoint(x, y)?.closest('.canvas-layer');
    return [hit?.dataset.layerId, getComputedStyle(hit.querySelector('.shape-surface')).backgroundColor];
  }, { x, y }), [back, 'rgb(198, 40, 40)']);
  await clearCanvasSelection();
  await artwork(back).click();
  assert.equal(await panelRow(back).locator('.layer-row').getAttribute('aria-pressed'), 'true');
  await move(row('Back'), row('Middle'), 'below');
  assert.deepEqual(await names(), ['Front', 'Middle', 'Back']);
  await page.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await names(), ['Back', 'Front', 'Middle']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  assert.deepEqual(await names(), ['Front', 'Middle', 'Back']);
  await waitSaved(page);
  await page.reload();
  await panelRow(front).waitFor();
  assert.deepEqual(await names(), ['Front', 'Middle', 'Back']);

  await row('Back').locator('.layer-row').click();
  await row('Middle').locator('.layer-row').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator(panel + '.is-selected').count(), 2);
  await page.keyboard.press('ControlOrMeta+g');
  const inner = await page.locator(panel + '.is-selected').getAttribute('data-layer-id');
  await page.getByLabel('Rotation', { exact: true }).fill('19');
  await page.getByLabel('Rotation', { exact: true }).blur();
  await page.keyboard.press('ControlOrMeta+g');
  const outer = await page.locator(panel + '.is-selected').getAttribute('data-layer-id');
  const before = await artwork(front).boundingBox();
  await move(panelRow(front), panelRow(inner), 'inside');
  await waitSaved(page);
  const after = await artwork(front).boundingBox();
  for (const dimension of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(before[dimension] - after[dimension]) < 1, `world ${dimension} changed`);
  }
  assert.deepEqual(await rowIds(), [outer, inner, front, middle, back]);
  await move(panelRow(back), panelRow(front), 'above');
  assert.deepEqual(await rowIds(), [outer, inner, back, front, middle]);
  await waitSaved(page);
  const nested = (await activeProject(page)).project;
  const config = { animation: 'smart-animate', durationMs: 200, easing: 'linear',
    layerTiming: { [inner]: { stagger: { intervalMs: 70 } }, [front]: { delayMs: 11 } } };
  const delay = (id, direction) => resolveLayerTimings(nested.layers, config, direction).get(id)?.motion.delayMs ?? 0;
  assert.deepEqual([middle, front, back].map(id => delay(id, 1)), [0, 81, 140]);
  assert.deepEqual([middle, front, back].map(id => delay(id, -1)), [140, 81, 0]);
  await clearCanvasSelection();
  const target = await artwork(back).boundingBox();
  const clickAtFront = () => page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
  await clickAtFront();
  assert.equal(await panelRow(outer).locator('.layer-row').getAttribute('aria-pressed'), 'true');
  await clickAtFront();
  assert.equal(await panelRow(inner).locator('.layer-row').getAttribute('aria-pressed'), 'true');
  await clickAtFront();
  assert.equal(await panelRow(back).locator('.layer-row').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await page.waitForFunction(count => document.querySelectorAll('.layer-panel .layer-item').length === count, 6);
  await page.keyboard.press('ControlOrMeta+z');
  await move(panelRow(back), page.locator('.root-row'), 'inside');
  assert.deepEqual(await rowIds(), [back, outer, inner, front, middle]);
  const released = await artwork(back).boundingBox();
  for (const dimension of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(target[dimension] - released[dimension]) < 1, `releasing changed world ${dimension}`);
  }
}

const modules = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
const { resolveLayerTimings } = await modules.ssrLoadModule('/src/playground/layerTiming.ts');
const site = await preview({
  build: { outDir: process.env.CAC_WORKSPACE_DIST ?? 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium && process.env.CAC_QA_CHROMIUM_CHANNEL
      ? { channel: process.env.CAC_QA_CHROMIUM_CHANNEL } : {});
    try {
      for (const check of [checkWorkspace, checkStacking]) {
        const context = await browser.newContext({
          viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', hasTouch: check === checkWorkspace,
        });
        await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
        try {
          await check(await context.newPage(), origin, resolveLayerTimings);
        } finally {
          await context.close();
        }
      }
      console.log('Passed My Files, save races and status, Pen and state isolation, responsive sidebar, stacking and nested drag/drop in ' + engine.name());
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
  await modules.close();
}
