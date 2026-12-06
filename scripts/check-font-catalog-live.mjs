import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

const site = await preview({
  build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  const snapshot = await fetch(origin + '/font-catalog.v1.json');
  assert.ok(snapshot.ok && snapshot.headers.get('content-type')?.includes('application/json'), 'Generate the authoritative Google Fonts snapshot and rebuild before the live check');
  const catalog = await snapshot.json();
  assert.ok(catalog.version === 1 && Array.isArray(catalog.families) && catalog.families.length >= 1000 && catalog.revision);

  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const successfulFonts = new Set();
      page.on('response', response => {
        if (response.ok() && response.request().resourceType() === 'font' &&
          new URL(response.url()).hostname === 'fonts.gstatic.com') successfulFonts.add(response.url());
      });
      const button = name => page.getByRole('button', { name, exact: true });
      const field = name => page.getByLabel(name, { exact: true });
      await page.goto(origin + '/#playground');
      await button('Text Tool (T)').click();
      await page.locator('.artboard').click({ position: { x: 110, y: 150 } });
      await field('Canvas text').fill('Font loading review');
      await field('Canvas text').press('Control+Enter');
      await button('Font family').click();
      const picker = page.getByRole('dialog', { name: 'Choose a font' });
      assert.equal(await picker.locator('.typography-font-option').count(), 13);
      for (const name of ['Oswald', 'Roboto Flex', 'Playfair Display', 'Noto Serif Bengali', 'Noto Sans Devanagari', 'Cairo']) {
        const record = catalog.families.find(family => family.name === name);
        assert.ok(record?.variants.length, name + ' must have source variants');
        await field('Search Google Fonts').fill(name);
        await button(name).and(picker.locator('[data-font-specimen="loaded"]')).waitFor({ timeout: 15000 });
      }
      assert.ok(successfulFonts.size >= 3, 'Expected multiple actual Google-hosted font responses');
      const flex = catalog.families.find(family => family.name === 'Roboto Flex');
      assert.ok(flex.axes.some(axis => axis.tag === 'wdth') && flex.axes.some(axis => axis.tag === 'wght'));
      console.log(engine.name() + ' loaded ' + successfulFonts.size + ' Google-hosted font assets');
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
}
