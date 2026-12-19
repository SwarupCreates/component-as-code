import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { chooseProjectEngine } from './project-engine-fixture.mjs';

const origin = process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317';
const capture = process.env.CAC_QA_CAPTURE;
if (capture) await mkdir(capture, { recursive: true });
const savedKey = 'cac.saved-components.v1';
const activeKey = 'cac.active-component-id.v1';
const base = { id: 'default', name: 'Default', isBase: true, root: {}, layers: { label: { width: 140, height: 50 } } };
const secondary = { id: 'hover', name: 'Hover', root: {}, layers: {
  label: { textRuns: [{ id: 'a', start: 0, end: 1, style: { size: 44 } }] },
} };
const legacy = { schemaVersion: 1, fileName: 'Legacy', layers: [
  { id: 'label', name: 'Label', kind: 'text', visible: true, text: 'CAC',
    runs: [{ id: 'b', start: 1, end: 2, style: { fill: '#2233aa' } }] },
], states: [base, secondary] };

for (const browserType of [chromium, webkit]) {
  const browser = await browserType.launch(browserType === chromium ? { channel: 'chrome' } : {});
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, reducedMotion: 'reduce', acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    await page.addInitScript(({ savedKey, activeKey, legacy }) => {
      if (localStorage.getItem(savedKey)) return;
      localStorage.setItem(savedKey, JSON.stringify([{ id: 'legacy', updatedAt: 1, project: legacy }]));
      localStorage.setItem(activeKey, 'legacy');
    }, { savedKey, activeKey, legacy });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const requests = [];
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.pathname.endsWith('.js')) requests.push(url.pathname);
    });
    const button = name => page.getByRole('button', { name, exact: true });
    const settings = page.getByRole('dialog', { name: 'Change animation engine' });
    const exported = page.getByRole('dialog', { name: /^Export / });
    const marks = () => page.evaluate(() => performance.getEntriesByType('measure').filter(mark => mark.name.startsWith('cac:compile:'))
      .map(mark => [mark.name, Number(mark.duration.toFixed(2))]));
    const active = () => page.evaluate(key => localStorage.getItem(key), activeKey);
    const waitEngine = (id, engine) => page.waitForFunction(({ savedKey, id, engine }) =>
      JSON.parse(localStorage.getItem(savedKey) ?? '[]').find(item => item.id === id)?.project.motionEngine === engine,
    { savedKey, id, engine });
    await page.goto(origin + '/#playground');
    const artwork = page.locator('.artboard [data-native-text]');
    await artwork.waitFor();
    const authored = await artwork.innerHTML();
    await button('Preview').click();
    await page.locator('[data-preview-engine="framer-motion"] [data-native-text]').waitFor();
    assert.deepEqual(await marks(), []);
    assert.ok(!requests.some(path => /\/modules-[^/]+\.js$/.test(path)), 'Anime.js stays unloaded in Framer Preview');
    await button('Design').click();
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    assert.equal(await button('Physics animation library').count(), 0);
    await page.getByRole('tab', { name: 'Design', exact: true }).click();
    await button('My Files').click();
    await button('Change animation engine').click();
    await settings.getByText('Current engine is Framer Motion.').waitFor();
    await settings.getByRole('button', { name: 'CSS', exact: true }).click();
    await settings.getByText(/State typography uses layer timing/).waitFor();
    await settings.getByRole('button', { name: 'Cancel' }).click();
    await button('My Files').click();
    assert.equal(await artwork.innerHTML(), authored);
    await chooseProjectEngine(page, 'css');
    await waitEngine('legacy', 'css');
    assert.equal(await artwork.innerHTML(), authored);
    await button('Undo (Ctrl+Z)').click();
    await waitEngine('legacy', 'framer-motion');
    await button('Redo (Ctrl+Shift+Z)').click();
    await waitEngine('legacy', 'css');
    await button('Preview').click();
    await page.locator('[data-preview-engine="css"] [data-native-text]').waitFor();
    assert.deepEqual(await marks(), []);
    await button('Design').click();

    await button('Export code').click();
    await exported.waitFor();
    assert.equal(await exported.getByRole('combobox', { name: 'Export engine' }).getAttribute('data-select-value'), 'css');
    assert.equal(await exported.locator('.engine-selector').count(), 0);
    await exported.getByText(/State typography uses layer timing/).waitFor();
    assert.deepEqual((await marks()).map(mark => mark[0]), ['cac:compile:css:tsx']);
    await button('Close export modal').click();
    await button('Export code').click();
    await exported.waitFor();
    assert.equal((await marks()).length, 1);
    await button('JSX').click();
    await page.getByRole('dialog', { name: 'Export Legacy.jsx' }).waitFor();
    assert.equal((await marks()).at(-1)[0], 'cac:compile:css:jsx');
    const zip = page.waitForEvent('download');
    await button('Download ZIP').click();
    assert.equal((await zip).suggestedFilename(), 'Legacy-starter.zip');
    const popup = context.waitForEvent('page');
    await launchExportFixture(page);
    const isolated = await popup;
    await isolated.locator('main [data-native-text]').filter({hasText:/^CAC$/}).waitFor();
    assert.equal(await isolated.evaluate(() => window.origin), 'null');
    await isolated.close();
    await button('Close export modal').click();
    await page.getByRole('button', { name: /File name: Legacy/ }).click();
    await page.getByLabel('Component file name').fill('Legacy changed');
    await page.getByLabel('Component file name').press('Enter');
    assert.equal((await marks()).length, 2);
    await button('Export code').click();
    await page.getByRole('dialog', { name: 'Export LegacyChanged.tsx' }).waitFor();
    assert.equal((await marks()).length, 3);
    const compiled = await marks();
    await button('Close export modal').click();

    await button('New component').click();
    const newProject = page.getByRole('dialog', { name: 'New component' });
    await newProject.getByRole('button', { name: 'Anime.js', exact: true }).click();
    for (const width of [240, 260, 280, 300, 320, 375]) {
      await page.setViewportSize({ width, height: 690 });
      assert.ok(await newProject.evaluate(node => {
        const bounds = node.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= innerWidth && node.scrollWidth <= node.clientWidth + 1;
      }), `dialog fits a ${width}px viewport`);
      if (width === 375 && capture) await newProject.screenshot({ path: join(capture, browserType.name() + '-new-project.png') });
    }
    await page.setViewportSize({ width: 1440, height: 920 });
    await button('Create component').click();
    const animeId = await active();
    assert.notEqual(animeId, 'legacy');
    await waitEngine(animeId, 'animejs');
    await button('Text Tool (T)').click();
    await page.locator('.artboard').click({ position: { x: 110, y: 155 } });
    const text = page.getByRole('textbox', { name: 'Canvas text' });
    await text.fill('Second project');
    await text.press('Control+Enter');
    await waitEngine(animeId, 'animejs');
    await button('Preview').click();
    await page.locator('[data-preview-engine="animejs"] [data-native-text]').waitFor();
    assert.equal((await marks()).length, 3);
    if (requests.some(path => path.includes('/assets/'))) {
      assert.ok(requests.some(path => /\/modules-[^/]+\.js$/.test(path)), 'Anime.js loads on Anime Preview');
    }
    await button('Design').click();
    await page.reload();
    assert.equal(await active(), animeId);
    await button('Preview').click();
    await page.locator('[data-preview-engine="animejs"] [data-native-text]').waitFor();
    await button('Design').click();
    await button('My Files').click();
    await button('Open Legacy changed').click();
    await page.waitForFunction(key=>localStorage.getItem(key)==='legacy',activeKey);
    await page.locator('.artboard [data-native-text]').filter({hasText:'CAC'}).waitFor();
    assert.equal(await artwork.innerHTML(), authored);
    await button('Preview').click();
    await page.locator('[data-preview-engine="css"] [data-native-text]').waitFor();
    assert.deepEqual(await marks(), []);
    await button('Design').click();
    await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
    const waitRules = count => page.waitForFunction(({ savedKey, count }) =>
      JSON.parse(localStorage.getItem(savedKey)).find(entry => entry.id === 'legacy')
        .project.interactionGraph?.connections.length === count, { savedKey, count });
    const savedLegacy = () => page.evaluate(key =>
      JSON.parse(localStorage.getItem(key)).find(entry => entry.id === 'legacy').project, savedKey);
    const migrated = await savedLegacy();
    assert.equal(migrated.schemaVersion, 3);
    assert.equal(migrated.interactionGraph.startingVariantId, 'default');
    assert.equal(migrated.interactionGraph.connections[0].trigger, 'while-hovering');
    assert.ok(migrated.states.every(s => !('interactions' in s)));
    assert.deepEqual(migrated.states[1].layers.label.textRuns, secondary.layers.label.textRuns);
    await button('Add interaction').click();
    await waitRules(2);
    const edited = await savedLegacy();
    await button('Undo (Ctrl+Z)').click();
    await waitRules(1);
    assert.deepEqual((await savedLegacy()).interactionGraph, migrated.interactionGraph);
    await button('Redo (Ctrl+Shift+Z)').click();
    await waitRules(2);
    await page.reload();
    await artwork.waitFor();
    assert.deepEqual((await savedLegacy()).interactionGraph, edited.interactionGraph);
    assert.equal((await savedLegacy()).motionEngine, 'css');
    assert.deepEqual(errors, []);
    console.log(`${browserType.name()}: migration, project creation, conversion/cancel/undo, Preview, cache and isolated ZIP/export passed; ${JSON.stringify(compiled)}`);
  } finally {
    await browser.close();
  }
}
