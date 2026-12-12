import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

function createReport() {
  const frames = new Map();
  let maxDifference = 0;
  return {
    compare(actual, expected) {
      maxDifference = Math.max(maxDifference, ...actual.flatMap((row, index) =>
        row.slice(0, 5).map((value, axis) => Math.abs(value - expected[index][axis])),
      ));
    },
    async capture(label, side, locator) {
      const row = frames.get(label) ?? {};
      row[side] = (await locator.screenshot({ animations: 'allow', scale: 'css' })).toString('base64');
      frames.set(label, row);
    },
    async write() {
      const output = path.resolve('docs/cloudstack-comparison.html');
      await mkdir(path.dirname(output), { recursive: true });
      const rows = Array.from(frames, ([title, variants]) =>
        '<tr><th scope="row">' + title + '</th>' + ['Reference', 'Playground'].map(side =>
          '<td><img alt="' + side + ' showing ' + title + '" src="data:image/png;base64,' + variants[side] + '"></td>',
        ).join('') + '</tr>',
      ).join('\n');
      await writeFile(output, '<!doctype html><html lang="en"><meta charset="utf-8"><title>CloudStack comparison</title>' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<style>body{margin:2rem auto;padding:0 1rem;max-width:65rem;font:1rem system-ui;background:#eeede7;color:#17171c}table{width:100%;border-collapse:collapse}th,td{padding:.75rem;text-align:left;border-bottom:1px solid #bcb8b1}img{display:block;max-width:100%;height:auto}</style>' +
        '<h1>CloudStack comparison</h1><p>Chromium captures of the Library reference and the editable Playground project. ' +
        'The two views use different framing and backgrounds. Intermediate captures sample the incoming artwork during its fade. ' +
        'The settled comparison checks geometry numerically and compares computed fill and stroke. ' +
        'Maximum numeric difference across the checked Chromium frames was ' + maxDifference.toFixed(3) + ' SVG units or degrees, with a tolerance of 0.6.</p>' +
        '<table><thead><tr><th scope="col">Frame</th><th scope="col">Handcrafted reference</th><th scope="col">Editable CAC project</th></tr></thead><tbody>' +
        rows + '</tbody></table></html>');
      console.log('Wrote ' + output);
    },
  };
}

// Compare original vector bounds against the preview and exports in their own
// coordinate spaces after the artwork has settled.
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
        bounds.height * Math.hypot(matrix.c, matrix.d),
        color(paint.fill),
        color(paint.stroke),
      ];
    });
  });
}

async function checkParity(browser, origin, report) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  try {
    const page = await context.newPage();
    await page.goto(origin + '/#library');
    const leaveArtwork = () => page.locator('.topbar').hover({ position: { x: 12, y: 12 } });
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
      report?.compare(actual, expected[index]);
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
    await report?.capture('Collapsed', 'Reference', ref);
    await ref.hover({ position: { x: 10, y: 10 } });
    await awaitFrame(reference, 1);
    expected.push(await frame(reference, 1, true));
    await report?.capture('Expanded', 'Reference', ref);
    const sampleFade = (root, incoming) => root.evaluate(async (el, index) => {
      for (let attempt = 0; attempt < 150; attempt++) {
        const into = Number(getComputedStyle(el.children[index]).opacity);
        const out = Number(getComputedStyle(el.children[1 - index]).opacity);
        if (out < 0.03 && into > 0.15 && into < 0.9) return true;
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      return false;
    }, incoming);
    await leaveArtwork();
    await awaitFrame(reference, 0);
    const enterReference = () => ref.hover({ position: { x: 10, y: 10 } });
    assert.ok((await Promise.all([sampleFade(reference, 1), enterReference()]))[0], 'Reference forward fade');
    await report?.capture('Entering expanded artwork', 'Reference', ref);
    await awaitFrame(reference, 1);
    assert.ok((await Promise.all([sampleFade(reference, 0), leaveArtwork()]))[0], 'Reference reverse fade');
    await report?.capture('Returning to collapsed artwork', 'Reference', ref);
    await awaitFrame(reference, 0);
    assert.ok((await Promise.all([sampleFade(reference, 1), enterReference()]))[0], 'Reference interrupted entrance');
    await leaveArtwork();
    await awaitFrame(reference, 0);
    await report?.capture('After interrupted entrance', 'Reference', ref);
    await page.locator('.lib-card').filter({ hasText: 'Cloud Stack' }).getByRole('button', { name: /Inspect & code/i }).click();
    const hitScene = await page.locator('.artboard [data-layer-id="cs-gcp-outline-card"]').evaluate(card => {
      const bounds = card.getBoundingClientRect();
      return document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
        ?.closest('[data-layer-id="cs-outline"], [data-layer-id="cs-brand"]')?.getAttribute('data-layer-id');
    });
    assert.equal(hitScene, 'cs-outline', 'The invisible scene must not intercept canvas selection');
    const thumbnail = name => page.getByRole('button', { name, exact: true }).locator('.composition-root');
    assert.ok(await visible(thumbnail('Collapsed'), 0));
    assert.ok(await visible(thumbnail('Expanded'), 1));
    assert.equal(await thumbnail('Expanded').locator('linearGradient').count(), 2);
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    const previewButton = page.getByRole('button', { name: 'Interact with component preview' });
    const previewRoot = previewButton.locator('.composition-root');
    await compare(previewRoot, 0, 'Playground');
    await report?.capture('Collapsed', 'Playground', previewButton);
    const enterPreview = () => previewButton.hover({ position: { x: 10, y: 10 } });
    await enterPreview();
    await compare(previewRoot, 1, 'Playground');
    await report?.capture('Expanded', 'Playground', previewButton);
    await leaveArtwork();
    await compare(previewRoot, 0, 'Playground return');

    // With motion enabled, the outgoing scene must finish fading before the
    // incoming scene reaches full opacity, in both directions.
    const fade = incoming => page.waitForFunction(index => {
      const scenes = document.querySelector('.preview-hit .composition-root')?.children;
      if (!scenes?.[index] || !scenes[1 - index]) return false;
      const into = Number(getComputedStyle(scenes[index]).opacity);
      const out = Number(getComputedStyle(scenes[1 - index]).opacity);
      return out < 0.03 && into > 0.15 && into < 0.9;
    }, incoming, { timeout: 2600 });
    await Promise.all([fade(1), enterPreview()]);
    await report?.capture('Entering expanded artwork', 'Playground', previewButton);
    await compare(previewRoot, 1, 'Playground animated entrance');
    await Promise.all([fade(0), leaveArtwork()]);
    await report?.capture('Returning to collapsed artwork', 'Playground', previewButton);
    await compare(previewRoot, 0, 'Playground animated return');
    await Promise.all([fade(1), enterPreview()]);
    await leaveArtwork();
    await compare(previewRoot, 0, 'Playground interrupted entrance');
    await report?.capture('After interrupted entrance', 'Playground', previewButton);

    const modalButton = name => page.getByRole('button', { name, exact: true });
    await modalButton('Export code').click();
    for (const engine of ['framer-motion', 'animejs', 'css']) {
      await chooseExportProjectEngine(page, engine);
      const newTab = context.waitForEvent('page');
      await launchExportFixture(page);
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

    await page.keyboard.press('Escape');
    await modalButton('Design').click();
    const rows = page.locator('.layer-panel .layer-item');
    const awaitLayerCount = count => page.waitForFunction(expected =>
      document.querySelectorAll('.layer-panel .layer-item').length === expected, count);
    await rows.filter({ has: page.getByText('Azure Group', { exact: true }) }).locator('.layer-row').click();
    await page.keyboard.press('ControlOrMeta+d');
    await awaitLayerCount(23);
    const copiedGroup = page.getByText('Azure Group copy', { exact: true });
    assert.equal(await rows.filter({ has: copiedGroup }).count(), 1);
    await page.keyboard.press('ControlOrMeta+Shift+g');
    await awaitLayerCount(22);
    assert.equal(await rows.filter({ has: copiedGroup }).count(), 0);
    await page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
    await page.reload();
    await awaitLayerCount(22);
  } finally {
    await context.close();
  }
}

const site = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  const report = process.argv.includes('--report') ? createReport() : undefined;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium && process.env.CAC_QA_CHROMIUM_CHANNEL
      ? { channel: process.env.CAC_QA_CHROMIUM_CHANNEL } : {});
    try {
      await checkParity(browser, origin, engine === chromium ? report : undefined);
      console.log('Passed CloudStack reference geometry and three-engine standalone parity in ' + engine.name());
    } finally {
      await browser.close();
    }
  }
  await report?.write();
} finally {
  await site.close();
}
