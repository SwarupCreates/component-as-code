import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

// Compare original vector bounds against the preview and exports in their own
// coordinate spaces. Reduced motion makes settled geometry deterministic.
function sampleArtwork(root, { reference, frame }) {
  const referenceSvg = reference ? root : null;
  const origin = reference ? null : root.getBoundingClientRect();
  const scene = root.children[frame];
  const cards = [...scene.children];
  return cards.flatMap(provider => {
    const cover = reference ? provider.firstElementChild : provider.children[0].querySelector('svg rect, svg path');
    const mark = reference ? provider.lastElementChild : provider.children[1].querySelector('svg');
    return [cover, mark].map(node => {
      const bounds = reference || node === cover
        ? node.getBBox()
        : { x: node.viewBox.baseVal.x, y: node.viewBox.baseVal.y, width: node.viewBox.baseVal.width, height: node.viewBox.baseVal.height };
      const matrix = reference ? referenceSvg.getCTM().inverse().multiply(node.getCTM()) : node.getScreenCTM();
      const center = new DOMPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2).matrixTransform(matrix);
      const paint = getComputedStyle(node === cover ? node : node.querySelector('path'));
      const color = value => value.startsWith('url(') ? 'gradient' : value;
      return [
        center.x - (reference ? 118 : origin.x),
        center.y - (reference ? 61.5 : origin.y),
        Math.atan2(matrix.b, matrix.a) * 180 / Math.PI,
        bounds.width * Math.hypot(matrix.a, matrix.b),
        color(paint.fill),
        color(paint.stroke),
      ];
    });
  });
}

async function checkParity(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    await page.goto(origin + '/#library');
    const ref = page.getByRole('button', { name: /Cloud provider cards/ });
    const reference = ref.locator('svg');
    const frame = (root, index, authored = false) => root.evaluate(sampleArtwork, { reference: authored, frame: index });
    const visible = (root, index) => root.locator(':scope > :nth-child(' + (index + 1) + ')').evaluate(el =>
      Math.abs(Number(getComputedStyle(el).opacity) - 1) < 0.001);
    const awaitFrame = async (root, index) => {
      for (let attempt = 0; attempt < 60; attempt++) {
        if (await visible(root, index)) return;
        await root.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      }
      assert.fail('Scene ' + index + ' did not become visible');
    };
    const compare = async (root, index, label) => {
      await awaitFrame(root, index);
      const actual = await frame(root, index);
      assert.equal(actual.length, expected[index].length);
      actual.forEach((values, layer) => values.forEach((value, axis) => {
        const target = expected[index][layer][axis];
        const detail = label + ' scene ' + index + ' layer ' + layer + ' field ' + axis;
        if (typeof value === 'number') assert.ok(Math.abs(value - target) < 0.6, detail + ': ' + value + ' vs ' + target);
        else assert.equal(value, target, detail);
      }));
    };
    await reference.waitFor();
    await awaitFrame(reference, 0);
    const expected = [await frame(reference, 0, true)];
    await ref.hover({ position: { x: 10, y: 10 } });
    await awaitFrame(reference, 1);
    expected.push(await frame(reference, 1, true));
    await page.locator('.lib-card').filter({ hasText: 'Cloud Stack' }).getByRole('button', { name: /Inspect & code/i }).click();
    const hitScene = await page.locator('.artboard [data-layer-id="cs-gcp-outline-card"]').evaluate(card => {
      const bounds = card.getBoundingClientRect();
      return document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
        ?.closest('[data-layer-id="cs-outline"], [data-layer-id="cs-brand"]')?.getAttribute('data-layer-id');
    });
    assert.equal(hitScene, 'cs-outline', 'The invisible scene must not intercept canvas selection');
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    const previewButton = page.getByRole('button', { name: 'Interact with component preview' });
    const previewRoot = previewButton.locator('.composition-root');
    await compare(previewRoot, 0, 'Playground');
    await previewButton.hover({ position: { x: 10, y: 10 } });
    await compare(previewRoot, 1, 'Playground');
    await page.mouse.move(15, 15, { steps: 4 });
    await compare(previewRoot, 0, 'Playground return');

    // With motion enabled, the outgoing scene must finish fading before the
    // incoming scene reaches full opacity, in both directions.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const fade = incoming => page.waitForFunction(index => {
      const scenes = document.querySelector('.preview-hit .composition-root')?.children;
      if (!scenes?.[index] || !scenes[1 - index]) return false;
      const into = Number(getComputedStyle(scenes[index]).opacity);
      const out = Number(getComputedStyle(scenes[1 - index]).opacity);
      return out < 0.03 && into > 0.15 && into < 0.9;
    }, incoming, { timeout: 2600 });
    await previewButton.hover({ position: { x: 10, y: 10 } });
    await fade(1);
    await compare(previewRoot, 1, 'Playground animated entrance');
    await page.mouse.move(15, 15, { steps: 4 });
    await fade(0);
    await compare(previewRoot, 0, 'Playground animated return');
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const modalButton = name => page.getByRole('button', { name, exact: true });
    await modalButton('Export code').click();
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await modalButton('Export animation engine').click();
      await page.locator('[data-engine-option="' + engine + '"]').click();
      const newTab = context.waitForEvent('page');
      await modalButton('Preview in New Tab').click();
      const tab = await newTab;
      try {
        await tab.bringToFront();
        const button = tab.locator('main button');
        const root = button.locator(engine === 'animejs' ? ':scope > span > span' : ':scope > span');
        await compare(root, 0, engine);
        await button.hover({ position: { x: 10, y: 10 } });
        await compare(root, 1, engine);
        assert.equal(await button.locator('linearGradient').count(), 2);
        await tab.mouse.move(15, 15, { steps: 4 });
        await compare(root, 0, engine + ' return');
      } finally {
        await tab.close();
      }
    }
  } finally {
    await context.close();
  }
}

const site = await preview({ preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      await checkParity(browser, origin);
      console.log('Passed CloudStack reference geometry and three-engine standalone parity in ' + engine.name());
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
}
