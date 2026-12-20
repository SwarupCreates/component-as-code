import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import { chooseField, fieldValue } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';

export async function checkNativePaths(browser, origin, { layerTiming = false } = {}) {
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
    const geometry = () => paths.evaluateAll(elements => elements.map(path => [
      path.closest('[data-layer-id]').dataset.layerId, path.getAttribute('d'),
    ]));
    const cursor = mode => page.waitForFunction(mode => document.querySelector('.artboard').dataset.canvasCursor === mode, mode);
    const shapeCount = n => page.waitForFunction(n => document.querySelectorAll('.artboard [data-layer-kind=path]').length === n, n);
    await page.goto(origin + '/#playground');
    await page.locator('.artboard').waitFor();
    await page.locator('.cac-startup').waitFor({state:'hidden'});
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
    await page.keyboard.press('p');
    await cursor('pen');
    await page.keyboard.press('v');
    await cursor('select');

    const middle = await at(paths.first(), 0.55);
    await page.mouse.dblclick(middle.x, middle.y);
    await overlay('points').waitFor();
    const anchor = await center(anchors('points').nth(1));
    await click(anchor);
    assert.equal(await fieldValue(page.getByLabel('Handle mode')), 'mirrored');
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

    await page.getByLabel('Stroke cap').getByLabel('Square').click();
    assert.equal(await paths.first().getAttribute('stroke-linecap'), 'square');

    // B. Close a curved path and verify paint controls and shape-preserving insertion.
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
    await page.getByLabel('Fill hex value', { exact: true }).fill('#a84471');
    await chooseField(page.getByLabel('Fill rule'), 'evenodd');
    assert.equal(await page.getByLabel('Stroke cap').count(), 0);
    await page.getByLabel('Stroke join').getByLabel('Bevel').click();
    assert.equal(await paths.last().evaluate(path => getComputedStyle(path).fill), 'rgb(168, 68, 113)');
    assert.equal(await paths.last().getAttribute('fill-rule'), 'evenodd');
    assert.equal(await paths.last().getAttribute('stroke-linejoin'), 'bevel');
    await button('Edit points').click();
    const fractions = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
    const outline = await Promise.all(fractions.map(fraction => at(paths.last(), fraction)));
    const previousAnchors = await anchors('points').evaluateAll(elements => elements.map(el => el.dataset.vectorAnchor));
    await page.mouse.move(outline[2].x, outline[2].y);
    await cursor('pen-add');
    await click(outline[2]);
    assert.equal(await anchors('points').count(), 4);
    for (const [index, fraction] of fractions.entries()) {
      const point = await at(paths.last(), fraction);
      assert.ok(Math.hypot(point.x - outline[index].x, point.y - outline[index].y) < 0.5,
        'Inserting an anchor should preserve the rendered outline');
    }
    const newAnchorId = await anchors('points').evaluateAll((elements, ids) =>
      elements.map(el => el.dataset.vectorAnchor).find(id => !ids.includes(id)), previousAnchors);
    const newAnchor = await center(overlay('points').locator(`[data-vector-anchor="${newAnchorId}"]`));
    await page.keyboard.down('Alt');
    await page.mouse.move(newAnchor.x + 1, newAnchor.y);
    await cursor('pen-remove');
    await click(newAnchor);
    await page.keyboard.up('Alt');
    assert.equal(await anchors('points').count(), 3);
    await page.keyboard.press('Escape');

    // C. Enter two groups, apply group transforms, and edit the child at another zoom.
    const firstPathIds = await board.locator('[data-layer-kind="path"]').evaluateAll(layers => layers.slice(0, 2).map(layer => layer.dataset.layerId));
    await page.locator(`.layer-panel [data-layer-id="${firstPathIds[0]}"] .layer-row`).click();
    await page.locator(`.layer-panel [data-layer-id="${firstPathIds[1]}"] .layer-row`).click({ modifiers: ['Shift'] });
    await page.keyboard.press('ControlOrMeta+g');
    await page.getByLabel('Rotation', { exact: true }).fill('22');
    await page.getByLabel('Scale', { exact: true }).fill('1.25');
    await page.getByLabel('Scale', { exact: true }).blur();
    await page.keyboard.press('ControlOrMeta+g');
    await page.getByLabel('Rotation', { exact: true }).fill('-12');
    await page.getByLabel('Rotation', { exact: true }).press('Tab');
    if (layerTiming) {
      const pathHit = await at(paths.first(), 0.45);
      await page.mouse.dblclick(pathHit.x, pathHit.y);
      await board.locator('.is-entered-group').waitFor();
      const entered = await board.locator('.is-entered-group').getAttribute('data-layer-id');
      assert.equal(await page.locator('.layer-panel .layer-item.is-selected').getAttribute('data-layer-id'),
        await board.locator('[data-layer-kind="group"][data-layer-id="' + entered + '"] > [data-layer-kind="group"]').getAttribute('data-layer-id'));
    }
    await button('Zoom in').click();
    await button('Zoom in').click();
    await page.locator('.layer-panel .layer-item').nth(2).locator('.layer-row').click();
    await button('Edit points').click();
    const nestedAnchor = await center(anchors('points').first());
    const beforeNestedEdit = await geometry();
    await drag(nestedAnchor, 16, 10);
    const movedAnchor = await center(anchors('points').first());
    assert.ok(Math.hypot(movedAnchor.x - nestedAnchor.x - 16, movedAnchor.y - nestedAnchor.y - 10) < 2);
    assert.notDeepEqual(await geometry(), beforeNestedEdit);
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
    const beforeReload = await geometry();
    await page.reload();
    await shapeCount(4);
    assert.deepEqual(await geometry(), beforeReload);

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
    await page.locator('.graph-node').first().click();
    await button('Add interaction').click();
    await chooseField(page.getByLabel('Interaction trigger').last(), 'while-hovering');
    await chooseField(page.getByLabel('Destination state').last(), { label: 'Hover' });
    if (layerTiming) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const groupRows = page.locator('.layer-panel [data-layer-kind="group"] .layer-row');
      await groupRows.first().click();
      await page.locator('.proto-layer-timing summary').click();
      await page.getByRole('spinbutton', { name: 'Child stagger ms', exact: true }).fill('125');
      await chooseField(page.getByLabel('Child stagger order'), 'reverse');
      await page.getByRole('spinbutton', { name: 'Child stagger ms', exact: true }).fill('');
      await page.getByRole('spinbutton', { name: 'Child stagger ms', exact: true }).press('Enter');
      assert.equal(await page.getByRole('spinbutton', { name: 'Child stagger ms', exact: true }).inputValue(), '');
      await page.getByRole('spinbutton', { name: 'Child stagger ms', exact: true }).fill('100');
      await groupRows.nth(1).click();
      await page.locator('.proto-layer-timing summary').click();
      await page.getByRole('spinbutton', { name: 'Child stagger ms', exact: true }).fill('45');
      await page.locator('.layer-panel [data-layer-id="' + closedId + '"] .layer-row').click();
      await page.locator('.proto-layer-timing summary').click();
      const layerDelay = page.getByRole('spinbutton', { name: 'Layer motion delay ms', exact: true });
      await layerDelay.fill('650');
      await layerDelay.fill('');
      await layerDelay.press('Enter');
      assert.equal(await layerDelay.inputValue(), '');
      await layerDelay.fill('650');
      await chooseField(page.getByLabel('Layer motion easing'), 'linear');
      await page.getByRole('spinbutton', { name: 'Layer motion duration ms', exact: true }).fill('120');
      await chooseField(page.getByLabel('Layer opacity easing'), 'linear');
      await page.getByRole('spinbutton', { name: 'Layer opacity duration ms', exact: true }).fill('40');
      await page.getByRole('spinbutton', { name: 'Layer opacity delay ms', exact: true }).fill('0');
      await page.getByRole('spinbutton', { name: 'Layer opacity delay ms', exact: true }).press('Tab');
      await page.waitForFunction(id => {
        const active = localStorage.getItem('cac.active-component-id.v1');
        const entries = JSON.parse(localStorage.getItem('cac.saved-components.v1') ?? '[]');
        const project = entries.find(entry => entry.id === active)?.project;
        return project?.interactionGraph?.connections.some(rule => {
          if (rule.sourceVariantId !== project.states.find(state => state.isBase)?.id) return false;
          const timing = rule.transition.layerTiming;
          return timing?.[id]?.delayMs === 650 && timing[id].opacity?.delayMs === 0 &&
            Object.values(timing).filter(entry => entry.stagger?.intervalMs > 0).length === 2;
        });
      }, closedId);
    }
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
    const opacityLeadsRotation = async target => target.waitForFunction(d => [...document.querySelectorAll('svg path')].some(path => {
      if (path.getAttribute('d') !== d) return false;
      const parent = path.closest('svg').parentElement;
      const style = getComputedStyle(parent);
      const transform = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
      const rotation = Math.atan2(transform.b, transform.a) * 180 / Math.PI;
      return Math.abs(Number(style.opacity) - 0.63) < 0.01 && Math.abs(rotation) < 1;
    }), closedD, { timeout: 450 });
    const staysAtDefault = target => target.evaluate(async d => {
      // Wait longer than the canceled forward animation, then check its delayed rotation never won.
      await new Promise(resolve => setTimeout(resolve, 825));
      return [...document.querySelectorAll('svg path')].some(path => {
        if (path.getAttribute('d') !== d) return false;
        const style = getComputedStyle(path.closest('svg').parentElement);
        const transform = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
        return Math.abs(Number(style.opacity) - 1) < 0.01 && Math.abs(transform.b) < 0.02;
      });
    }, closedD);
    if (layerTiming) await opacityLeadsRotation(page);
    await styled(page);
    await button('Export code').click();
    await page.locator('.export-code-box code').filter({hasText:'preserveAspectRatio'}).waitFor();
    const code = await page.locator('.export-code-box code').textContent();
    assert.match(code, /preserveAspectRatio="none"/);
    assert.doesNotMatch(code, /vector-editor-overlay|pointEdit|canvas-viewport/);
    if (layerTiming) assert.match(code, /"layerTiming"/);
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await chooseExportProjectEngine(page, engine);
      const popup = context.waitForEvent('page');
      await launchExportFixture(page);
      const tab = await popup;
      if (layerTiming) await tab.emulateMedia({ reducedMotion: 'no-preference' });
      await tab.bringToFront();
      await tab.locator('svg path').first().waitFor();
      assert.equal(await tab.locator('[data-vector-overlay]').count(), 0);
      await tab.locator('main button').hover();
      if (layerTiming) {
        try {
          await opacityLeadsRotation(tab);
          await tab.mouse.move(1, 1);
          assert.equal(await staysAtDefault(tab), true, 'Interrupted hover must discard the pending rotation');
          await tab.locator('main button').hover();
        } catch (error) {
          const observed = await tab.evaluate(d => [...document.querySelectorAll('svg path')]
            .filter(path => path.getAttribute('d') === d)
            .map(path => {
              const parent = path.closest('svg').parentElement;
              return [getComputedStyle(parent).opacity, parent.style.transform];
            }), closedD);
          throw new Error('Standalone opacity timing in ' + engine + ' (' + browser.browserType().name() + '): ' +
            JSON.stringify(observed), { cause: error });
        }
      }
      await styled(tab);
      await tab.close();
      await page.keyboard.press('Escape');
      await board.locator('.preview-hit').hover();
      if (layerTiming) await opacityLeadsRotation(page);
      await styled(page);
      await button('Export code').click();
    }
    console.log('Passed: real Pen drawing, closure and cancellation, point and handle edits, history, nested zoom, clipboard, persistence and three-engine standalone parity.');
  } finally {
    await context.close();
  }
}
