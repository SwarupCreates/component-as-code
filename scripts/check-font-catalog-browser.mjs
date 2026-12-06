import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { chooseField } from './material-select-fixture.mjs';

const fixtureFamily = {
  name: 'Roboto Flex',
  scripts: ['Latin', 'Greek'],
  variants: [{ weight: 300, style: 'normal' }, { weight: 400, style: 'normal' }, { weight: 700, style: 'normal' }],
  axes: [{ tag: 'wght', min: 100, max: 1000, initial: 400 }, { tag: 'GRAD', min: -200, max: 150, initial: 0 },
    { tag: 'wdth', min: 25, max: 151, initial: 100 }],
};

const captures = process.env.CAC_QA_CAPTURE;
if (captures) await mkdir(captures, { recursive: true });
const app = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', hasTouch: true });
      const requested = [];
      let directoryRequests = 0;
      let snapshotAvailable = true;
      let liveDirectoryAvailable = false;
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      await ctx.route('https://fonts.googleapis.com/css2?*', route => {
        requested.push(route.request().url());
        return route.fulfill({ contentType: 'text/css', body: '/* CSS request fixture: actual network font intentionally absent */' });
      });
      await ctx.route('https://fonts.google.com/metadata/fonts', route => liveDirectoryAvailable
        ? route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: ")]}'\n" + JSON.stringify({ familyMetadata: [{
          family: 'DM Serif Display',
          subsets: ['menu', 'latin', 'latin-ext'],
          fonts: { 400: {}, '400i': {} },
          axes: [],
        }] }) })
        : route.abort());
      await ctx.route('**/font-catalog.v1.json', route => {
        directoryRequests++;
        return snapshotAvailable ? route.fulfill({ json: { version: 1, families: [
          fixtureFamily, ...Array.from({ length: 1024 }, (_, i) => ({ ...fixtureFamily, name: 'Fixture Preview ' + (i + 1) })),
        ] } }) : route.fulfill({ status: 404, body: '' });
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(9000);
      const button = name => page.getByRole('button', { name, exact: true });
      const field = name => page.getByLabel(name, { exact: true });
      const search = field('Search Google Fonts');
      const picker = page.getByRole('dialog', { name: 'Choose a font' });
      const art = page.locator('.artboard [data-native-text]');
      const screenshot = name => captures && picker.screenshot({ path: join(captures, engine.name() + '-' + name + '.png') });
      await page.goto(origin + '/#playground');
      await button('Text Tool (T)').click();
      await page.locator('.artboard').click({ position: { x: 110, y: 150 } });
      await field('Canvas text').fill('Private design text');
      await field('Canvas text').press('Control+Enter');
      await art.waitFor();
      assert.equal(requested.length, 0);
      await button('Font family').click();
      assert.equal(await picker.locator('.typography-font-option').count(), 13);
      assert.equal(directoryRequests, 0);
      assert.equal(await button('System font').count(), 0);
      await button('Inter').locator('xpath=self::*[@data-font-specimen="unavailable"]').waitFor();
      assert.ok(requested.length < 13);
      await screenshot('curated-picker');
      console.log(engine.name() + ' initial CSS2 specimen requests: ' + requested.length);
      const inspector = page.locator('.inspector');
      for (const width of [240, 260, 280, 300, 320, 375]) {
        await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
        assert.equal(Math.round((await inspector.boundingBox()).width), width);
        const panel = await picker.boundingBox();
        assert.ok(panel.x >= 0 && panel.x + panel.width <= 1440);
        assert.equal(await picker.evaluate(node => node.scrollWidth - node.clientWidth), 0);
      }
      await inspector.evaluate(node => node.style.removeProperty('width'));
      await button('Close fonts').tap();
      await picker.waitFor({ state: 'hidden' });
      assert.ok(await button('Font family').evaluate(node => document.activeElement === node));
      await button('Font family').click();
      const readFocus = () => search.evaluate(node => ({
        input: getComputedStyle(node).outlineStyle,
        wrapper: getComputedStyle(node.parentElement).outlineStyle,
      }));
      assert.deepEqual(await readFocus(), { input: 'none', wrapper: 'none' });
      await search.press('Shift+Tab');
      await page.keyboard.press('Tab');
      assert.deepEqual(await readFocus(), { input: 'none', wrapper: 'solid' });

      await search.fill('Google Sans Flex');
      await button('Google Sans Flex').locator('xpath=self::*[@data-font-specimen="loaded"]').waitFor();
      await screenshot('local-loaded-specimen');
      assert.match(await button('Google Sans Flex').locator('span').first().evaluate(node => node.style.fontFamily), /CAC Interface Sans/);
      await button('Google Sans Flex').tap();
      await picker.waitFor({ state: 'hidden' });
      await chooseField(field('Font variant'), 'instance:6');
      assert.equal(await art.evaluate(node => node.style.fontWeight), '700');
      await chooseField(field('Font variant'), 'axes');
      const settings = page.getByRole('dialog', { name: 'Type settings' });
      await settings.waitFor();
      for (const width of [240, 260, 280, 300, 320, 375]) {
        await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
        assert.equal(Math.round((await inspector.boundingBox()).width), width);
        assert.equal(await settings.evaluate(node => node.scrollWidth - node.clientWidth), 0);
        const panel = await settings.boundingBox();
        assert.ok(panel.x >= 0 && panel.x + panel.width <= 1440);
      }
      await inspector.evaluate(node => node.style.removeProperty('width'));
      const sample = settings.locator('.typography-axis-specimen');
      await settings.getByText('Verified Latin fallback · 2 axes', { exact: true }).waitFor();
      const namedSpecimen = await sample.screenshot();
      await field('Weight slider').press('ArrowRight');
      assert.equal(await field('Weight').inputValue(), '701');
      assert.equal(await field('Font variant').getAttribute('data-select-value'), 'custom');
      assert.match(await sample.evaluate(node => node.style.fontVariationSettings), /"wght" 701/);
      await field('Weight slider').press('End');
      assert.equal(await field('Weight').inputValue(), '1000');
      assert.notDeepEqual(await sample.screenshot(), namedSpecimen, 'The bundled font must render different pixels after a weight change');
      if (captures) await settings.screenshot({ path: join(captures, engine.name() + '-bundled-variable.png') });
      const slider = field('Weight slider');
      await slider.scrollIntoViewIfNeeded();
      const track = await slider.boundingBox();
      const midpoint = track.y + track.height / 2;
      await page.mouse.move(track.x + track.width * 0.9, midpoint);
      await page.mouse.down();
      await page.mouse.move(track.x + track.width * 0.4, midpoint, { steps: 8 });
      await page.mouse.up();
      const scrubbed = Number(await field('Weight').inputValue());
      assert.ok(scrubbed > 300 && scrubbed < 600, 'Dragging updates the synchronized precision input');
      await field('Weight slider').press('Escape');
      await settings.waitFor({ state: 'hidden' });
      assert.ok(await button('Font family').count(), await inspector.innerText());
      await button('Undo (Ctrl+Z)').click();
      assert.match(await art.evaluate(node => node.style.fontVariationSettings), /"wght" 1000/);
      await button('Undo (Ctrl+Z)').click();
      assert.match(await art.evaluate(node => node.style.fontVariationSettings), /"wght" 701/);
      await button('Font family').click();

      const searchStarted = performance.now();
      await search.fill('Fixture Preview');
      await button('Show more fonts').waitFor();
      assert.equal(await picker.locator('.typography-font-option').count(), 24);
      console.log(engine.name() + ' first page from 1,024 fixture matches: ' + Math.round(performance.now() - searchStarted) + ' ms including browser input and wait');
      await button('Show more fonts').click();
      assert.equal(await picker.locator('.typography-font-option').count(), 48);
      await screenshot('fixture-pagination');
      await button('Clear font search').click();
      await search.fill('Roboto Flex');
      await button('Roboto Flex').waitFor();
      for (const query of ['Fixture', 'Google', 'rObOtO fLeX']) await search.fill(query);
      assert.equal(await picker.locator('.typography-font-option').count(), 1);
      assert.equal(directoryRequests, 1);
      await screenshot('catalog-search');
      await search.press('ArrowDown');
      await page.keyboard.press('Enter');
      await picker.waitFor({ state: 'hidden' });
      await chooseField(field('Font variant'), 'normal:700');
      await button('Type settings').click();
      await settings.getByText('Variable font unavailable · saved values kept', { exact: true }).waitFor();
      assert.equal(await settings.getByRole('slider').count(), 0);
      if (captures) await page.getByRole('dialog', { name: 'Type settings' }).screenshot({
        path: join(captures, engine.name() + '-fixture-axes.png'),
      });
      await page.keyboard.press('Escape');
      assert.equal(await art.evaluate(node => node.style.fontVariationSettings), '');
      assert.ok(requested.some(url => /Roboto\+Flex:GRAD,wdth,wght@-200\.\.150,25\.\.151,100\.\.1000/.test(url)), requested.join('\n'));
      assert.ok(requested.every(url => !url.includes('text=') && !url.includes('Private')));
      await page.waitForFunction(() => localStorage.getItem('cac.saved-components.v1')?.includes('"weight":700'));
      // Exercise an existing document whose axes were authored before the binary became unavailable.
      await page.evaluate(() => {
        const key = 'cac.saved-components.v1';
        const entries = JSON.parse(localStorage.getItem(key));
        const current = entries.find(entry => entry.id === localStorage.getItem('cac.active-component-id.v1'));
        current.project.layers.find(layer => layer.kind === 'text').font.axes = { GRAD: 42, wdth: 115 };
        localStorage.setItem(key, JSON.stringify(entries));
      });
      await page.reload();
      await art.waitFor();
      assert.match(await art.evaluate(node => node.style.fontFamily), /Roboto Flex/);
      assert.equal(await art.evaluate(node => node.style.fontWeight), '700');
      assert.equal(await art.evaluate(node => node.style.fontVariationSettings), '"GRAD" 42, "wdth" 115');
      await button('Font family').click();
      await button('Roboto Flex').waitFor();
      assert.equal(await button('Roboto Flex').getAttribute('aria-pressed'), 'true');
      await chooseField(field('Font source'), 'local');
      assert.ok(await button('Import custom font').isDisabled());
      await page.keyboard.press('Escape');
      await button('Personalize theme').click();
      await button('Dark theme').click();
      await button('Close personalization panel').click();
      await button('Font family').click();
      await screenshot('dark-picker');
      await button('Close fonts').click();
      await button('Personalize theme').click();
      await button('Create custom theme').click();
      await field('Theme name').fill('Fonts review');
      await field('Primary seed hex value').fill('#473fad');
      await field('Primary seed hex value').press('Enter');
      await button('Apply').click();
      await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
      await button('Close personalization panel').click();
      await button('Font family').click();
      await screenshot('custom-picker');
      await button('Close fonts').click();
      await button('Export code').click();
      assert.match(await page.locator('.export-code-box code').textContent(), /Roboto\+Flex:GRAD,wdth,wght/);

      snapshotAvailable = false;
      await page.reload();
      await art.waitFor();
      await button('Font family').click();
      await search.fill('Unavailable Family');
      await page.getByText('Catalog unavailable. Showing curated fonts.').waitFor();
      await screenshot('catalog-unavailable');
      await button('Clear font search').click();
      await button('Inter').waitFor();
      await button('Filter font scripts').click();
      await chooseField(field('Font script'), 'Bengali');
      await button('Noto Sans Bengali').waitFor();
      assert.equal(await button('Inter').count(), 0);
      await screenshot('script-filter');
      await chooseField(field('Font script'), 'all');
      liveDirectoryAvailable = true;
      await search.fill('DM Serif Display');
      await button('Retry').click();
      await button('DM Serif Display').click();
      await picker.waitFor({ state: 'hidden' });
      await chooseField(field('Font variant'), 'italic:400');
      assert.equal(await art.evaluate(node => node.style.fontStyle), 'italic');
      assert.ok(requested.some(url => url.includes('DM+Serif+Display:ital,wght@1,400')));
      console.log('Passed curated inventory, lazy snapshot, live-directory parsing and offline catalog, pagination, variants, axes, recents, saved metadata and export in ' + engine.name());
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
