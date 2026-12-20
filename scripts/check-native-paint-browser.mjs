import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';

export async function checkNativePaint(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    const board = page.locator('.artboard');
    const button = name => page.getByRole('button', { name, exact: true });
    const field = name => page.getByLabel(name, { exact: true });
    const openPaint = async title => {
      const swatch = button(title + ' color');
      if (await swatch.getAttribute('aria-expanded') === 'false') await swatch.click();
    };
    const state = name => page.locator('.graph-node').filter({ hasText: name });
    const pathRow = page.locator('.layer-item[data-layer-kind="path"] .layer-row').first();
    const groups = page.locator('.layer-item[data-layer-kind="group"] .layer-row');
    await page.goto(origin + '/#playground');
    await page.locator('.artboard').waitFor();
    await page.locator('.cac-startup').waitFor({state:'hidden'});
    await board.waitFor();
    const box = await board.boundingBox();
    assert.ok(box);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.keyboard.press('p');
    await page.mouse.click(x - 75, y - 45);
    await page.mouse.move(x + 65, y - 35);
    await page.mouse.down();
    await page.mouse.move(x + 84, y + 5, { steps: 5 });
    await page.mouse.up();
    await page.mouse.click(x + 5, y + 57);
    await page.mouse.click(x - 75, y - 45);
    await button('Select tool (V)').click();
    await openPaint('Fill');
    await button('Fill linear gradient').click();
    await field('Fill stop 1 hex value').fill('#ff0000');
    await openPaint('Stroke');
    await button('Stroke radial gradient').click();
    await field('Stroke stop 1 hex value').fill('#224488');
    await field('Stroke end').fill('20');
    assert.equal(await board.locator('linearGradient').count(), 1);
    assert.equal(await board.locator('radialGradient').count(), 1);
    const initialX = Number(await board.locator('linearGradient').getAttribute('x2'));
    const geometryHeight = () => board.locator('path[pathLength="1"]').evaluate(el => el.getBBox().height);
    const initialHeight = await geometryHeight();
    assert.equal(await board.locator('path[pathLength="1"]').evaluate(el => parseFloat(getComputedStyle(el).strokeDasharray)), 0.2);
    await pathRow.click();
    await page.keyboard.press('ControlOrMeta+g');
    await page.keyboard.press('ControlOrMeta+g');
    assert.equal(await groups.count(), 2);
    await button('Add state').click();
    await pathRow.click();
    assert.equal(await page.getByLabel('Path geometry scope').count(), 0);
    await button('Edit points').click();
    const anchor = await board.locator('[data-vector-overlay="points"] [data-vector-anchor]').last().boundingBox();
    assert.ok(anchor);
    await page.mouse.move(anchor.x + anchor.width / 2, anchor.y + anchor.height / 2);
    await page.mouse.down();
    await page.mouse.move(anchor.x + anchor.width / 2 + 30, anchor.y + anchor.height / 2 + 35, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.press('Escape');
    await openPaint('Fill');
    await field('Fill stop 1 hex value').fill('#0000ff');
    await field('Fill stop 1 opacity').fill('45');
    await page.getByRole('button', { name: 'Fill gradient settings', exact: true }).click();
    await field('Fill gradient x2').fill('65');
    await openPaint('Stroke');
    await page.getByRole('button', { name: 'Stroke gradient settings', exact: true }).click();
    await field('Stroke gradient cx').fill('20');
    await field('Stroke start').fill('10');
    await field('Stroke end').fill('80');
    await field('Stroke offset').fill('15');
    await field('Stroke thickness').fill('9');
    await field('Layer opacity').fill('70');
    await field('Rotation').fill('18');
    await field('Scale').fill('1.2');
    const paintedHeight = await geometryHeight();
    assert.ok(Math.abs(paintedHeight - initialHeight) > 15);
    await groups.first().click();
    await field('Layer opacity').fill('85');
    await field('X').fill('24');
    await groups.nth(1).click();
    await field('Layer opacity').fill('75');
    await field('Y').fill('15');
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await page.locator('.state-inline-name-btn').click();
    await field('State name').fill('Painted');
    await field('State name').press('Enter');
    await state('Painted').locator('linearGradient').first().waitFor({ state: 'attached' });
    await page.getByRole('tab', { name: 'Design', exact: true }).click();
    await button('Add state').click();
    await pathRow.click();
    await openPaint('Fill');
    await button('Fill radial gradient').click();
    await field('Fill stop track').click();
    await button('Set Stroke to none').click();
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await page.locator('.state-inline-name-btn').click();
    await field('State name').fill('Crossfade');
    await field('State name').press('Enter');
    await page.locator('.graph-node').first().click();
    await button('Add interaction').click();
    await chooseField(field('Interaction trigger').last(), 'while-hovering');
    await chooseField(field('Destination state').last(), { label: 'Painted' });
    for (const group of [groups.first(), groups.nth(1)]) {
      await group.click();
      await page.locator('.proto-layer-timing summary').click();
      await field('Child stagger ms').fill('100');
      await chooseField(field('Layer opacity easing'), 'linear');
      await field('Layer opacity duration ms').fill('160');
    }
    await pathRow.click();
    await page.locator('.proto-layer-timing summary').click();
    await chooseField(field('Layer motion easing'), 'linear');
    await field('Layer motion duration ms').fill('550');
    await field('Layer motion delay ms').fill('80');
    await button('Add interaction').click();
    await chooseField(field('Destination state').last(), { label: 'Crossfade' });
    await chooseField(field('Transition easing').last(), 'linear');
    await field('Transition duration ms').last().fill('550');
    await button('Preview').click();

    const sample = (target, phase, engine) => target.waitForFunction(({ selector, phase, engine, initialX, initialHeight, paintedHeight }) => {
      const svg = document.querySelector(selector);
      const linear = svg?.querySelector('linearGradient');
      const stop = linear?.querySelector('stop');
      const stroke = svg?.querySelector('path[pathLength="1"]');
      const visual = svg?.querySelector('use[fill^="url"]');
      if (!linear || !stop || !stroke || !visual) return false;
      const style = getComputedStyle(stop);
      const dash = parseFloat(getComputedStyle(stroke).strokeDasharray);
      const opacity = Number(style.stopOpacity);
      const width = parseFloat(getComputedStyle(stroke).strokeWidth);
      const offset = parseFloat(getComputedStyle(stroke).strokeDashoffset);
      const x2 = Number(linear.getAttribute('x2'));
      const radialX = Number(svg.querySelector('radialGradient[id$="-stroke-radial-2"]')?.getAttribute('cx'));
      const parent = svg.parentElement;
      const layerStyle = getComputedStyle(parent);
      const layer = Number(layerStyle.opacity);
      const outer = Number(getComputedStyle(parent.parentElement.parentElement).opacity);
      const inner = Number(getComputedStyle(parent.parentElement).opacity);
      const height = stroke.getBBox().height;
      const morph = (height - initialHeight) / (paintedHeight - initialHeight);
      const transform = new DOMMatrix(layerStyle.transform === 'none' ? undefined : layerStyle.transform);
      const rotation = Math.atan2(transform.b, transform.a) * 180 / Math.PI;
      if (phase === 'during') return dash > 0.23 && dash < 0.67 && opacity > 0.48 && opacity < 0.97 &&
        style.stopColor !== 'rgb(255, 0, 0)' && style.stopColor !== 'rgb(0, 0, 255)' &&
        width > 3 && width < 8.9 && (engine === 'css' ||
          x2 > initialX * 0.3 && x2 < initialX - 2 && radialX < -2 && radialX > -initialX * 0.6 && morph > 0.05 && morph < 0.95);
      if (phase === 'painted') return Math.abs(dash - 0.7) < 0.015 && Math.abs(opacity - 0.45) < 0.015 &&
        style.stopColor === 'rgb(0, 0, 255)' && Math.abs(width - 9) < 0.05 &&
        Math.abs(offset + 0.25) < 0.02 && Math.abs(height - paintedHeight) < 1 &&
        Math.abs(rotation - 18) < 0.5 && Math.abs(Math.hypot(transform.a, transform.b) - 1.2) < 0.02 &&
        Math.abs(layer - 0.7) < 0.015 && Math.abs(inner - 0.75) < 0.015 && Math.abs(outer - 0.85) < 0.015;
      return Math.abs(dash - 0.2) < 0.015 && opacity > 0.99 && style.stopColor === 'rgb(255, 0, 0)' && layer > 0.99;
    }, { selector: target === page ? '.preview-hit .shape-vector-surface' : 'main button svg', phase, engine, initialX, initialHeight, paintedHeight }, { timeout: 4500 }).catch(async error => {
      const svg = target.locator(target === page ? '.preview-hit .shape-vector-surface' : 'main button svg').first();
      const details = await svg.evaluate(el => {
        const stop = getComputedStyle(el.querySelector('linearGradient stop'));
        const stroke = getComputedStyle(el.querySelector('path[pathLength="1"]'));
        return [stop.stopColor, stop.stopOpacity, stroke.strokeDasharray, stroke.strokeWidth, getComputedStyle(el.parentElement).opacity];
      });
      throw new Error(engine + ' ' + phase + ' ' + JSON.stringify(details), { cause: error });
    });
    const verify = async (target, trigger, engine) => {
      await sample(target, 'base', engine);
      await trigger.hover({ position: { x: 8, y: 8 } });
      await sample(target, 'during', engine);
      await sample(target, 'painted', engine);
      await target.mouse.move(16, 16, { steps: 4 });
      await sample(target, 'base', engine);
      await trigger.hover({ position: { x: 8, y: 8 } });
      await sample(target, 'during', engine);
      await target.mouse.move(16, 16, { steps: 4 });
      await sample(target, 'base', engine);
      await trigger.evaluate(element => element.click());
      await target.waitForFunction(selector => {
        const svg = document.querySelector(selector);
        const tracks = [...(svg?.querySelectorAll('use[fill^="url"]') ?? [])];
        const linear = tracks.find(use => use.getAttribute('fill').includes('fill-linear-2'));
        const radial = tracks.find(use => use.getAttribute('fill').includes('fill-radial-3'));
        if (!linear || !radial) return false;
        const a = Number(getComputedStyle(linear.parentElement).opacity);
        const b = Number(getComputedStyle(radial.parentElement).opacity);
        return a > 0.1 && a < 0.9 && b > 0.1 && b < 0.9;
      }, target === page ? '.preview-hit .shape-vector-surface' : 'main button svg', { timeout: 3000 });
    };
    await verify(page, board.locator('.preview-hit'), 'framer-motion');
    await button('Export code').click();
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await chooseExportProjectEngine(page, engine);
      const popup = context.waitForEvent('page');
      await launchExportFixture(page);
      const tab = await popup;
      await tab.bringToFront();
      try {
        await verify(tab, tab.locator('main button'), engine);
      } finally {
        await tab.close();
      }
    }
    console.log('Passed native gradient geometry and stop interpolation, combined trim and morph, nested opacity and interruption across all export engines in ' + browser.browserType().name());
  } finally {
    await context.close();
  }
}
