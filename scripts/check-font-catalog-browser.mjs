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
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      await ctx.route('https://fonts.googleapis.com/css2?*', route => {
        requested.push(route.request().url());
        return route.fulfill({ contentType: 'text/css', body: '/* CSS request fixture: actual network font intentionally absent */' });
      });
      await ctx.route('**/font-catalog.v1.json', route => {
        directoryRequests++;
        return snapshotAvailable ? route.fulfill({ json: { version: 1, families: [
          fixtureFamily, { ...fixtureFamily, name: 'Google Sans Flex' }, ...Array.from({ length: 28 }, (_, i) => ({ ...fixtureFamily, name: 'Fixture Preview ' + (i + 1) })),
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
      await button('Inter').locator('xpath=self::*[@data-font-specimen="fallback"]').waitFor();
      assert.ok(requested.length < 13);
      await screenshot('curated-picker');

      await search.fill('Google Sans Flex');
      await button('Google Sans Flex').locator('xpath=self::*[@data-font-specimen="loaded"]').waitFor();
      assert.match(await button('Google Sans Flex').locator('span').first().evaluate(node => node.style.fontFamily), /Google Sans Flex/);

      await search.fill('Fixture Preview');
      await button('Show more fonts').waitFor();
      assert.equal(await picker.locator('.typography-font-option').count(), 24);
      await button('Show more fonts').click();
      assert.equal(await picker.locator('.typography-font-option').count(), 28);
      await button('Clear font search').click();
      await search.fill('Roboto Flex');
      await button('Roboto Flex').waitFor();
      await screenshot('catalog-search');
      await search.press('ArrowDown');
      await page.keyboard.press('Enter');
      await picker.waitFor({ state: 'hidden' });
      await chooseField(field('Font variant'), 'normal:700');
      await button('Type settings').click();
      await field('Grade').fill('42');
      await field('Grade').press('Enter');
      await field('Font width').fill('115');
      await field('Font width').press('Enter');
      await page.keyboard.press('Escape');
      assert.equal(await art.evaluate(node => node.style.fontVariationSettings), '"GRAD" 42, "wdth" 115');
      assert.ok(requested.some(url => /Roboto\+Flex:GRAD,wdth,wght@-200\.\.150,25\.\.151,700/.test(url)), requested.join('\n'));
      assert.ok(requested.every(url => !url.includes('text=') && !url.includes('Private')));
      await page.waitForFunction(() => localStorage.getItem('cac.saved-components.v1')?.includes('"GRAD":42'));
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
      await button('Export code').click();
      assert.match(await page.locator('.export-code-box code').textContent(), /Roboto\+Flex:GRAD,wdth,wght/);

      snapshotAvailable = false;
      await page.reload();
      await art.waitFor();
      await button('Font family').click();
      await search.fill('Unavailable Family');
      await page.getByText('Catalog unavailable. Showing curated fonts.').waitFor();
      await button('Clear font search').click();
      await button('Inter').waitFor();
      console.log('Passed curated inventory, lazy and offline catalog, pagination, variants, axes, recents, saved metadata and export in ' + engine.name());
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
