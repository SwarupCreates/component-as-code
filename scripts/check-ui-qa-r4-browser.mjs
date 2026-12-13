import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { launchExportFixture } from './isolated-preview-fixture.mjs';

const capture = process.env.CAC_QA_CAPTURE;
if (capture) await mkdir(capture, { recursive: true });
const serve = outDir => preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 } });
const current = await serve(process.env.CAC_QA_BUILD_DIR ?? 'dist');
const baseline = process.env.CAC_QA_BASELINE_DIR ? await serve(process.env.CAC_QA_BASELINE_DIR) : null;
const url = server => 'http://127.0.0.1:' + server.httpServer.address().port;
const viewportWidths = [240, 260, 280, 300, 320, 375];
const project = {
  fileName: 'Untitled.tsx', motionEngine: 'animejs', schemaVersion: 2,
  layers: Array.from({ length: 9 }, (_, index) => ({
    id: 'text-' + index, kind: 'text', name: 'Typography ' + index, visible: true,
    text: index === 0 ? '<img src=x onerror="window.codeViewerExecuted=true">' : 'Generated source ' + index,
  })),
  states: [{ id: 'base', name: 'Default', isBase: true, root: {}, layers: {} }],
};

try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true,
        reducedMotion: 'reduce', colorScheme: 'light' });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      await context.addInitScript(project => {
        if (localStorage.getItem('cac.saved-components.v1')) return;
        localStorage.setItem('cac.saved-components.v1', JSON.stringify([{ id: 'fixture', project, updatedAt: 1 }]));
        localStorage.setItem('cac.active-component-id.v1', 'fixture');
      }, project);
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const button = name => page.getByRole('button', { name, exact: true });
      const screenshot = (locator, label) => capture && locator.screenshot({ path: join(capture, engine.name() + '-' + label + '.png') });
      const sizes = {};
      async function useSystemTheme() {
        await button('Personalize theme').click();
        await button('System theme').click();
        await page.keyboard.press('Escape');
        await button('Close personalization panel').waitFor({ state: 'hidden' });
      }
      async function captureLayouts(server, stage) {
        await page.goto(url(server) + '/#library');
        await page.locator('.lib-card').first().waitFor();
        await page.locator('.lib-preview-loading').first().waitFor({ state: 'hidden' });
        assert.equal(await page.locator('.lib-preview-error').count(), 0);
        await screenshot(page.locator('.gallery'), stage + '-library-desktop');
        await page.setViewportSize({ width: 375, height: 780 });
        await screenshot(page.locator('.gallery'), stage + '-library-narrow');
        await page.setViewportSize({ width: 1360, height: 900 });
        await page.goto(url(server) + '/#playground');
        await useSystemTheme();
        await button('Export code').click();
        const dialog = page.locator('.export-modal');
        await dialog.waitFor();
        await screenshot(dialog, stage + '-export-light');
        const header = page.locator(stage === 'before' ? '.export-modal .icons-modal-head' : '.export-header');
        sizes[stage] = await header.evaluate(el => {
          const bounds = el.getBoundingClientRect();
          const toolbar = el.parentElement.querySelector('.export-toolbar');
          return { header: bounds.height, headerAndLegacyToolbar: toolbar ? toolbar.getBoundingClientRect().bottom - bounds.top : bounds.height };
        });
        if (stage === 'before') {
          await page.emulateMedia({ colorScheme: 'dark' });
          await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
          await screenshot(dialog, 'before-export-dark');
          await button('JSX').click();
          await screenshot(dialog, 'before-export-jsx');
          await page.setViewportSize({ width: 375, height: 690 });
          await screenshot(dialog, 'before-export-narrow');
          await page.setViewportSize({ width: 1360, height: 900 });
          await page.emulateMedia({ colorScheme: 'light' });
        }
        await button('Close export modal').click();
      }
      if (baseline) await captureLayouts(baseline, 'before');
      await captureLayouts(current, 'after');

      await page.goto(url(current) + '/#library');
      const search = page.getByRole('searchbox', { name: 'Search components' });
      const cards = page.locator('.lib-card');
      await cards.nth(2).waitFor();
      assert.equal(await page.locator('.result-count, .lib-origin-badge').count(), 0);
      assert.equal(await page.getByRole('group', { name: 'Component origin' }).count(), 0);
      assert.deepEqual(await cards.locator('.lib-card-meta').allTextContents(), ['Cards · v1.0.0', 'Cards · v1.0.0', 'Toggles · v1.0.0']);
      const searchBox = await search.boundingBox();
      const gridBox = await page.locator('.lib-grid').boundingBox();
      assert.ok(searchBox.x > gridBox.x + gridBox.width / 2 && searchBox.width >= 210);
      const tilt = page.getByRole('button', { name: /^Interact with TiltCard/ });
      await tilt.waitFor();
      const initialAspect = await page.getByRole('article', { name: 'Tilt Card' }).locator('.lib-preview-stage').boundingBox();
      assert.ok(Math.abs(initialAspect.height / initialAspect.width - 0.75) < 0.01);
      await tilt.click();
      assert.equal(await tilt.getAttribute('aria-pressed'), 'true');
      await tilt.click();
      for (const query of ['tilt', 'gradients', 'anime.js']) {
        await search.fill(query);
        assert.ok(await cards.count() > 0, query);
      }
      await search.fill('no such component');
      await page.getByRole('heading', { name: 'No matching components' }).waitFor();
      await button('Clear component search').click();
      assert.equal(await cards.count(), 3);
      assert.equal(await search.evaluate(node => node === document.activeElement), true);
      for (const width of viewportWidths) {
        await page.setViewportSize({ width, height: 690 });
        assert.ok(await search.evaluate(el => {
          const box = el.getBoundingClientRect();
          return box.width > 100 && box.left >= 0 && box.right <= innerWidth;
        }), `Library search fits a ${width}px viewport`);
      }
      await page.setViewportSize({ width: 1360, height: 900 });
      await page.goto(url(current) + '/#playground');
      await page.reload();

      const resources = () => page.evaluate(() => performance.getEntriesByType('resource').map(entry => entry.name));
      const compilations = () => page.evaluate(() => performance.getEntriesByType('measure').filter(entry => entry.name.startsWith('cac:compile:')).length);
      assert.ok(!(await resources()).some(name => /ExportModal-/.test(name)));
      assert.equal(await compilations(), 0);
      await button('Export code').click();
      const modal = page.getByRole('dialog', { name: 'Export Untitled.tsx' });
      const code = modal.locator('.export-code-box code');
      await code.waitFor();
      assert.equal(await modal.locator('.export-header h2 [data-tech-id="react"] svg').count(), 1);
      assert.equal(await button('JSX').locator('.export-js-mark').innerText(), 'JS');
      assert.ok((await resources()).some(name => /ExportModal-/.test(name)));
      const original = await code.textContent();
      assert.ok(original.includes('\n\n') && original.includes('    ') && original.length > 14000);
      assert.equal(await modal.locator('.code-view-gutter > div').count(), original.split('\n').length);
      assert.ok(await modal.locator('.export-code-box').evaluate(el => {
        el.scrollLeft = 150;
        const scrolled = el.scrollLeft > 0;
        el.scrollLeft = 0;
        return scrolled;
      }));
      for (const cls of ['keyword', 'string', 'number', 'function', 'tag', 'attr-name', 'punctuation']) {
        assert.ok(await code.locator('.code-token.' + cls).count() > 0, cls);
      }
      assert.equal(await code.locator('img').count(), 0);
      assert.equal(await page.evaluate(() => window.codeViewerExecuted), undefined);
      assert.equal(await button('Preview in New Tab').count(), 0);
      assert.equal(await compilations(), 1);
      const zipBounds = await button('Download ZIP').boundingBox();
      const copyBounds = await button('Copy TSX').boundingBox();
      assert.ok(zipBounds.x < copyBounds.x);
      const find = page.getByRole('searchbox', { name: 'Find in code' });
      await page.keyboard.press('Control+f');
      assert.equal(await find.evaluate(node => node === document.activeElement), true);
      await find.fill('import {');
      assert.ok(await code.locator('mark.is-active').count() > 1, 'search crosses token boundaries');
      const knownMatches = original.match(/import \{/gi).length;
      await modal.getByRole('status').filter({ hasText: '1 / ' + knownMatches }).waitFor();
      await find.press('Enter');
      await modal.getByRole('status').filter({ hasText: '2 / ' + knownMatches }).waitFor();
      await find.press('Shift+Enter');
      await button('Previous match').click();
      await modal.getByRole('status').filter({ hasText: knownMatches + ' / ' + knownMatches }).waitFor();
      await button('Next match').click();
      await find.fill('return');
      await find.press('Shift+Enter');
      assert.ok(await modal.locator('.export-code-box').evaluate(node => node.scrollTop > 0));
      await screenshot(modal, 'after-export-search');
      await find.fill('search query absent in all generated code');
      await modal.getByRole('status').filter({ hasText: 'No matches' }).waitFor();
      await find.press('Escape');
      assert.equal(await find.inputValue(), '');
      assert.equal(await modal.isVisible(), true);

      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: async value => { window.fixtureClipboard = value; } },
      }));
      await button('Copy TSX').click();
      assert.equal(await page.evaluate(() => window.fixtureClipboard), original);
      const download = page.waitForEvent('download');
      await button('Download TSX').click();
      const tsx = await download;
      assert.equal(tsx.suggestedFilename(), 'Untitled.tsx');
      assert.equal(await readFile(await tsx.path(), 'utf8'), original);
      const zip = page.waitForEvent('download');
      await button('Download ZIP').click();
      assert.ok((await readFile(await (await zip).path())).includes(Buffer.from('"animejs"')));
      assert.equal(await compilations(), 1);

      const lightInk = await code.locator('.code-token.keyword').first().evaluate(node => getComputedStyle(node).color);
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      assert.notEqual(await code.locator('.code-token.keyword').first().evaluate(node => getComputedStyle(node).color), lightInk);
      await modal.locator('.export-code-box').evaluate(el => { el.scrollTop = 0; });
      await screenshot(modal, 'after-export-dark');
      assert.equal(await compilations(), 1);
      await find.fill('function');
      await button('JSX').click();
      const jsx = page.getByRole('dialog', { name: 'Export Untitled.jsx' });
      await jsx.waitFor();
      await jsx.locator('.export-code-box[aria-busy="false"]').waitFor();
      assert.equal(await find.inputValue(), 'function');
      assert.ok(await jsx.locator('.code-token.tag').count() > 0);
      assert.equal(await compilations(), 2);
      await button('Clear code search').click();
      await screenshot(jsx, 'after-export-jsx');
      const popup = context.waitForEvent('page');
      await launchExportFixture(page);
      const isolated = await popup;
      await isolated.locator('main').getByText('Generated source 1', { exact: true }).waitFor();
      assert.equal(await isolated.evaluate(() => window.origin), 'null');
      await isolated.close();
      await button('Close export modal').click();

      await page.getByRole('button', { name: /File name: Untitled/ }).click();
      await page.getByLabel('Component file name').fill('A deliberately long project name to test filename truncation without touching the display controls.jsx');
      await page.getByLabel('Component file name').press('Enter');
      await button('Export code').click();
      const dialog = page.locator('.export-modal');
      await dialog.waitFor();
      assert.equal(await compilations(), 3);
      await find.fill('return');
      for (const width of viewportWidths) {
        await page.setViewportSize({ width, height: 690 });
        assert.ok(await dialog.evaluate(el => {
          const bounds = el.getBoundingClientRect();
          const inner = el.querySelector('.icons-modal-inner');
          const title = el.querySelector('.export-filename');
          return bounds.left >= 0 && bounds.right <= innerWidth && inner.scrollWidth <= inner.clientWidth + 1 &&
            title.scrollWidth > title.clientWidth && getComputedStyle(title).textOverflow === 'ellipsis';
        }), `export fits ${width}px viewport`);
        const up = await button('Previous match').boundingBox();
        const down = await button('Next match').boundingBox();
        const input = await find.boundingBox();
        assert.ok(Math.abs(up.y - down.y) <= 1 && up.x + up.width <= down.x && input.x + input.width < up.x,
          `search buttons stay beside the search field at ${width}px`);
        const narrowEngine = dialog.getByRole('combobox', { name: 'Export engine' });
        await narrowEngine.click();
        const options = dialog.getByRole('listbox', { name: 'Export engine options' });
        assert.ok(await options.evaluate(el => {
          const box = el.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
        }), `engine options fit a ${width}px viewport`);
        if (width === 375) await screenshot(dialog, 'after-export-engines-narrow');
        await narrowEngine.press('Escape');
        await options.waitFor({ state: 'hidden' });
        assert.equal(await find.inputValue(), 'return');
        if (width === 375) await screenshot(dialog, 'after-export-narrow');
      }
      assert.equal(await compilations(), 3);
      await page.setViewportSize({ width: 1360, height: 900 });
      await button('Close export modal').click();
      await button('Personalize theme').click();
      await button('Create custom theme').click();
      await page.getByLabel('Theme name', { exact: true }).fill('Code viewer review');
      const seed = page.getByLabel('Primary seed hex value', { exact: true });
      await seed.fill('#473fad');
      await seed.press('Enter');
      await button('Apply').click();
      await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
      await page.keyboard.press('Escape');
      await button('Close personalization panel').waitFor({ state: 'hidden' });
      await button('Export code').click();
      await dialog.waitFor();
      assert.equal(await compilations(), 3);
      await screenshot(dialog, 'after-export-custom');

      await button('JSX').click();
      await dialog.locator('.export-code-box[aria-busy="false"]').waitFor();
      const exportedCode = dialog.locator('.export-code-box code');
      const selectEngine = dialog.getByRole('combobox', { name: 'Export engine' });
      await find.fill('import {');
      await dialog.evaluate(el => {
        window.fixtureGeneration = [];
        const watcher = new MutationObserver(() => {
          const status = el.querySelector('.export-generation-status');
          if (!status) return;
          const entry = { message: status.textContent, busy: el.querySelector('.export-code-box').getAttribute('aria-busy'),
            disabled: Array.from(el.querySelectorAll('.export-foot button')).every(button => button.disabled) };
          if (window.fixtureGeneration.at(-1)?.message !== entry.message) window.fixtureGeneration.push(entry);
        });
        watcher.observe(el, { childList: true, attributes: true, subtree: true });
      });
      for (const [label, id, runtime] of [
        ['Framer Motion', 'framer-motion', 'motion'],
        ['CSS', 'css', null],
        ['Anime.js', 'animejs', 'animejs'],
      ]) {
        await selectEngine.click();
        const option = dialog.getByRole('option', { name: label, exact: true });
        assert.equal(await option.locator(`[data-tech-id="${id}"] svg`).count(), 1);
        await option.click();
        if (id !== 'animejs') await page.waitForFunction(label => window.fixtureGeneration.some(entry => entry.message.includes(label) && entry.busy === 'true' && entry.disabled), label);
        else assert.equal(await dialog.locator('.export-generation-status').count(),0,'cached JSX returns immediately');
        await dialog.locator('.export-code-box[aria-busy="false"]').waitFor();
        const source = await exportedCode.textContent();
        assert.equal(source.includes("from 'motion/react'"), id === 'framer-motion');
        assert.equal(source.includes("from 'animejs'"), id === 'animejs');
        assert.match(await dialog.locator('h2').textContent(), /^Export .+\.jsx$/);
        assert.equal(await find.inputValue(), 'import {');
        await dialog.getByRole('status').filter({ hasText: `1 / ${source.match(/import \{/gi).length}` }).waitFor();
        await button('Copy JSX').click();
        assert.equal(await page.evaluate(() => window.fixtureClipboard), source);
        const pendingFile = page.waitForEvent('download');
        await button('Download JSX').click();
        const file = await pendingFile;
        assert.ok(file.suggestedFilename().endsWith('.jsx'));
        assert.equal(await readFile(await file.path(), 'utf8'), source);
        const pendingZip = page.waitForEvent('download');
        await button('Download ZIP').click();
        const bytes = await readFile(await (await pendingZip).path());
        for (const name of ['motion', 'animejs']) assert.equal(bytes.includes(Buffer.from(`"${name}":`)), name === runtime);
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cac.saved-components.v1'))
          .find(entry => entry.id === 'fixture').project.motionEngine), 'animejs');
      }
      assert.equal(await compilations(), 6, 'one compilation per previously uncached target and format');
      await page.keyboard.press('Meta+f');
      assert.equal(await find.evaluate(node => node === document.activeElement), true);
      await selectEngine.click();
      await dialog.getByRole('option', { name: 'CSS', exact: true }).click();
      await dialog.locator('.export-code-box[aria-busy="false"]').waitFor();
      await button('TSX').click();
      await dialog.locator('.export-code-box[aria-busy="false"]').waitFor();
      assert.match(await dialog.locator('h2').textContent(), /^Export .+\.tsx$/);
      assert.equal((await exportedCode.textContent()).includes("from 'animejs'"), false);
      await button('Close export modal').click();
      await button('Export code').click();
      await dialog.waitFor();
      assert.equal(await selectEngine.getAttribute('data-select-value'), 'animejs');
      assert.equal((await exportedCode.textContent()).includes("from 'animejs'"), true);
      assert.deepEqual(errors, []);
      console.log(engine.name() + ': Export target, pending state, source and ZIP bytes, project isolation, search, sandbox and R4 layout checks passed. Header measurements ' + JSON.stringify(sizes));
    } finally {
      await browser.close();
    }
  }
} finally {
  await current.close();
  await baseline?.close();
}
