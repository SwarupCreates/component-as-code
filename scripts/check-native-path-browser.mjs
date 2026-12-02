import assert from 'node:assert/strict';

export async function checkNativePaths(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    const board = page.locator('.artboard');
    const paths = board.locator('[data-layer-kind="path"] .shape-vector-surface > path');
    const overlay = kind => board.locator(`[data-vector-overlay="${kind}"]`);
    const center = async locator => {
      const box = await locator.boundingBox();
      assert.ok(box);
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const at = (locator, fraction) => locator.evaluate((el, t) => {
      const p = el.getPointAtLength(el.getTotalLength() * t).matrixTransform(el.getScreenCTM());
      return { x: p.x, y: p.y };
    }, fraction);
    const click = ({ x, y }) => page.mouse.click(x, y);
    const drag = async ({ x, y }, dx, dy) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 6 });
      await page.mouse.up();
    };
    const anchors = kind => overlay(kind).locator('[data-vector-anchor]');
    const cursor = mode => page.waitForFunction(mode => document.querySelector('.artboard').dataset.canvasCursor === mode, mode);
    const shapeCount = n => page.waitForFunction(n => document.querySelectorAll('.artboard [data-layer-kind=path]').length === n, n);
    await page.goto(origin + '/#playground');
    await board.waitFor();
    const box = await board.boundingBox();
    const p = (x, y) => ({ x: box.x + box.width / 2 + x, y: box.y + box.height / 2 + y });

    // A. Draw open ink using actual click, drag and finish gestures.
    await page.keyboard.press('p');
    await cursor('pen');
    await click(p(-140, -25));
    await drag(p(-60, -100), 35, 10);
    await page.mouse.move(p(25, -35).x, p(25, -35).y);
    assert.match(await overlay('draft').locator('.vector-editor-tail').getAttribute('d'), /C /);
    await click(p(30, -30));
    await page.keyboard.press('Enter');
    await shapeCount(1);
    const firstD = await paths.first().getAttribute('d');
    assert.match(firstD, /^M .* C /);
    assert.doesNotMatch(firstD, /Z/);
    assert.equal(await paths.first().getAttribute('fill'), 'none');
    assert.equal(await paths.first().getAttribute('stroke-width'), '3');
    await click(p(0, 20));
    await page.keyboard.press('Escape');
    await cursor('select');
    assert.equal(await overlay('draft').count(), 0);
    await shapeCount(1);

    const middle = await at(paths.first(), 0.55);
    await page.mouse.dblclick(middle.x, middle.y);
    await overlay('points').waitFor();
    const anchor = await center(anchors('points').nth(1));
    await click(anchor);
    assert.equal(await page.getByLabel('Handle mode').inputValue(), 'mirrored');
    const handle = await center(overlay('points').locator('[data-vector-handle="out"]'));
    await drag(handle, 15, -11);
    const editedD = await paths.first().getAttribute('d');
    assert.notEqual(editedD, firstD);
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await paths.first().getAttribute('d'), firstD);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.equal(await paths.first().getAttribute('d'), editedD);
    const segment = await at(paths.first(), 0.24);
    await page.mouse.move(segment.x, segment.y);
    await cursor('pen-add');
    await click(segment);
    assert.equal(await anchors('points').count(), 4);
    await page.keyboard.press('Delete');
    assert.equal(await anchors('points').count(), 3);
    await page.keyboard.press('Escape');

    // B. Close a second path with a curved edge and change its fill rule.
    await button('Pen Tool (P)').click();
    const start = p(65, 0);
    await click(start);
    await click(p(150, 15));
    await drag(p(130, 90), -26, 16);
    await page.mouse.move(start.x, start.y);
    await cursor('pen-close');
    await click(start);
    await shapeCount(2);
    assert.match(await paths.last().getAttribute('d'), /C .*Z$/);
    await page.getByLabel('Fill rule').selectOption('evenodd');
    await page.getByLabel('Stroke cap').selectOption('square');
    assert.equal(await paths.last().getAttribute('fill-rule'), 'evenodd');
    assert.equal(await paths.last().getAttribute('stroke-linecap'), 'square');
    await page.keyboard.press('Escape');

    // C. Enter two groups, apply group transforms, and edit the child at another zoom.
    const layerRows = page.locator('.layer-panel .layer-item .layer-row');
    await layerRows.first().click();
    await layerRows.nth(1).click({ modifiers: ['Shift'] });
    await page.keyboard.press('ControlOrMeta+g');
    await page.getByLabel('Rotation', { exact: true }).fill('22');
    await page.getByLabel('Scale', { exact: true }).fill('1.25');
    await page.getByLabel('Scale', { exact: true }).press('Tab');
    await page.keyboard.press('ControlOrMeta+g');
    await page.getByLabel('Rotation', { exact: true }).fill('-12');
    await page.getByLabel('Rotation', { exact: true }).press('Tab');
    await button('Zoom in').click();
    await button('Zoom in').click();
    await page.locator('.layer-panel .layer-item').nth(2).locator('.layer-row').click();
    await button('Edit points').click();
    const nestedAnchor = await center(anchors('points').first());
    await drag(nestedAnchor, 16, 10);
    const movedAnchor = await center(anchors('points').first());
    assert.ok(Math.hypot(movedAnchor.x - nestedAnchor.x - 16, movedAnchor.y - nestedAnchor.y - 10) < 2);
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+d');
    await shapeCount(3);
    await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press('ControlOrMeta+v');
    await shapeCount(4);
    await page.waitForFunction(() => {
      const active = localStorage.getItem('cac.active-component-id.v1');
      const entries = JSON.parse(localStorage.getItem('cac.saved-components.v1') ?? '[]');
      return entries.find(entry => entry.id === active)?.project.layers.filter(layer => layer.kind === 'path').length === 4;
    });
    await page.reload();
    await shapeCount(4);

    // D. Author a Hover state and exercise each real standalone exporter.
    const closedPath = board.locator('[data-layer-kind="path"] path[d$="Z"]').first();
    const closedId = await closedPath.evaluate(el => el.closest('[data-layer-id]').dataset.layerId);
    const closedD = await closedPath.getAttribute('d');
    await page.locator(`.layer-panel [data-layer-id="${closedId}"] .layer-row`).click();
    await button('Add state').click();
    await page.getByLabel('Fill hex value', { exact: true }).fill('#127647');
    await page.getByLabel('Stroke hex value', { exact: true }).fill('#025a80');
    await page.getByLabel('Layer opacity', { exact: true }).fill('63');
    await page.getByLabel('Rotation', { exact: true }).fill('12');
    await page.getByLabel('Rotation', { exact: true }).press('Tab');
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await page.locator('.state-inline-name-btn').click();
    await page.getByLabel('State name', { exact: true }).fill('Hover');
    await page.getByLabel('State name', { exact: true }).press('Enter');
    await page.getByRole('button', { name: /Edit Default interactions/ }).click();
    await button('Add interaction').click();
    await page.getByLabel('Interaction trigger').last().selectOption('while-hovering');
    await page.getByLabel('Destination state').last().selectOption({ label: 'Hover' });
    await button('Preview').click();
    assert.equal(await board.locator('[data-vector-overlay]').count(), 0);
    assert.equal(await button('Pen Tool (P)').count(), 0);
    assert.ok(await board.locator('.preview-hit svg path').count() >= 4);
    await board.locator('.preview-hit').hover();
    const styled = async target => target.waitForFunction(d => [...document.querySelectorAll('svg path')].some(path => {
      if (path.getAttribute('d') !== d) return false;
      const style = getComputedStyle(path);
      const parent = path.closest('svg').parentElement;
      return style.fill === 'rgb(18, 118, 71)' && style.stroke === 'rgb(2, 90, 128)' &&
        Math.abs(Number(getComputedStyle(parent).opacity) - 0.63) < 0.01 &&
        parent.style.transform.includes('rotate(12deg)');
    }), closedD);
    await styled(page);
    await button('Export code').click();
    const code = await page.locator('.export-code-box code').textContent();
    assert.match(code, /preserveAspectRatio="none"/);
    assert.doesNotMatch(code, /vector-editor-overlay|pointEdit|canvas-viewport/);
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await button('Export animation engine').click();
      await page.locator(`[data-engine-option="${engine}"]`).click();
      const popup = context.waitForEvent('page');
      await button('Preview in New Tab').click();
      const tab = await popup;
      await tab.bringToFront();
      await tab.locator('svg path').first().waitFor();
      assert.equal(await tab.locator('[data-vector-overlay]').count(), 0);
      await tab.locator('main button').hover();
      await styled(tab);
      await tab.close();
    }
    console.log('Passed: real Pen drawing, closure and cancellation, point and handle edits, history, nested zoom, clipboard, persistence and three-engine standalone parity.');
  } finally {
    await context.close();
  }
}
