import { selectVariant } from './variant-fixture.mjs';
import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { chooseField } from './material-select-fixture.mjs';
import { chooseProjectEngine } from './project-engine-fixture.mjs';

const server = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/#playground';
const evidence = process.env.CAC_QA_CAPTURE;
if (evidence) await mkdir(evidence, { recursive: true });
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 1430, height: 900 }, reducedMotion: 'reduce' });
      await page.context().route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      const capture = (locator, name) => evidence && locator.screenshot({ path: path.join(evidence, engine.name() + '-' + name + '.png') });
      await page.goto(url);
      const button = name => page.getByRole('button', { name, exact: true });
      const text = page.locator('.artboard [data-layer-kind="text"]');
      const field = label => page.getByRole('spinbutton', { name: label, exact: true });
      const dims = () => text.evaluate(el => [el.offsetWidth, el.offsetHeight]);
      await button('Text Tool (T)').click();
      const board = await page.locator('.artboard').boundingBox();
      await page.mouse.click(board.x + 180, board.y + 130);
      const editor = page.getByRole('textbox', { name: 'Canvas text' });
      await editor.fill('Text');
      await editor.press('Control+Enter');
      await text.waitFor();
      assert.equal(await button('Auto width').getAttribute('aria-pressed'), 'true');
      const short = await dims();
      assert.ok(short[0] > 20 && short[0] < 140 && short[1] < 50, String(short));
      await capture(page.locator('.workbody'), 'text-auto-width');
      await button('Edit text').click();
      await editor.fill('Long words follow measured type\nবাংলা हिन्दी العربية e\u0301 👩‍🚀');
      await page.waitForFunction(old => document.querySelector('.artboard [data-layer-kind="text"]')?.offsetWidth > old + 100, short[0]);
      await capture(page.locator('.artboard'), 'text-inline-mixed-script');
      await editor.press('Control+Enter');
      const multiline = await dims();
      assert.ok(multiline[0] > short[0] && multiline[1] > short[1]);
      const x = await text.evaluate(el => el.style.transform);
      await field('Font size').fill('30');
      await field('Font size').press('Enter');
      await page.waitForFunction(old => document.querySelector('.artboard [data-layer-kind="text"]')?.offsetWidth > old, multiline[0]);
      assert.equal(await text.evaluate(el => el.style.transform), x);
      const handle = await page.locator('.artboard .is-selected .handle-se').boundingBox();
      const hx = handle.x + handle.width / 2;
      const hy = handle.y + handle.height / 2;
      await page.mouse.move(hx, hy);
      await page.mouse.down();
      await page.mouse.move(hx - 110, hy, { steps: 5 });
      await page.mouse.up();
      assert.equal(await button('Auto height').getAttribute('aria-pressed'), 'true');
      assert.ok(await field('H').evaluate(el => el.readOnly));
      const width = field('W');
      await width.fill('124');
      await width.press('Enter');
      const [wrappedWidth, wrappedHeight] = await dims();
      assert.equal(wrappedWidth, 124);
      assert.ok(wrappedHeight > multiline[1] + 12);
      await capture(page.locator('.workbody'), 'text-auto-height');
      await button('Fixed size').click();
      assert.equal(await field('H').evaluate(el => el.readOnly), false);
      assert.deepEqual(await dims(), [wrappedWidth, wrappedHeight]);
      await capture(page.locator('.workbody'), 'text-fixed');
      await button('Undo (Ctrl+Z)').click();
      assert.equal(await button('Auto height').getAttribute('aria-pressed'), 'true');
      await page.waitForFunction(() => localStorage.getItem('cac.saved-components.v1')?.includes('"sizing":"auto-height"'));
      await page.reload();
      await button('Auto height').waitFor();
      await page.waitForFunction(expected => document.querySelector('.artboard [data-layer-kind="text"]')?.offsetHeight === expected, wrappedHeight);
      const artwork = page.locator('.artboard [data-native-text]');
      const fill = page.getByRole('textbox', { name: 'Fill hex value', exact: true });
      await fill.fill('#1458ac');
      await fill.blur();
      await field('Fill opacity').fill('65');
      await field('Fill opacity').press('Enter');
      await field('Layer opacity').fill('75');
      await field('Layer opacity').press('Enter');
      const renderedColor = locator => locator.evaluate(el => getComputedStyle(el).color);
      assert.equal(await renderedColor(artwork), 'rgba(20, 88, 172, 0.65)');
      assert.equal(await text.evaluate(el => getComputedStyle(el).opacity), '0.75');
      await button('Edit text').click();
      assert.equal(await renderedColor(editor), 'rgba(20, 88, 172, 0.65)');
      await editor.press('Escape');
      await button('Add state').click();
      await fill.fill('#bd3020');
      await fill.blur();
      assert.equal(await renderedColor(artwork), 'rgba(189, 48, 32, 0.65)');
      await fill.fill('');
      await fill.press('Enter');
      assert.equal(await renderedColor(artwork), 'rgba(20, 88, 172, 0.65)');
      await button('Undo (Ctrl+Z)').click();
      assert.equal(await renderedColor(artwork), 'rgba(189, 48, 32, 0.65)');
      await button('Redo (Ctrl+Shift+Z)').click();
      await selectVariant(page, 'Default');
      await button('Type settings').click();
      await button('Details').click();
      await chooseField(page.getByRole('combobox', { name: 'Kerning', exact: true }), 'none');
      await chooseField(page.getByRole('combobox', { name: 'Standard ligatures', exact: true }), 'none');
      await button('Underline').click();
      await button('Strikethrough').click();
      await chooseField(page.getByRole('combobox', { name: 'Text case', exact: true }), 'uppercase');
      await button('Close type settings').click();
      const textStyles = el => {
        const css = getComputedStyle(el);
        return [css.fontKerning, css.fontVariantLigatures, css.textDecorationLine, css.textTransform];
      };
      assert.deepEqual(await artwork.evaluate(textStyles), ['none', 'no-common-ligatures', 'underline line-through', 'uppercase']);
      const typography = page.locator('.typography-controls');
      const arrows = typography.getByRole('group', { name: 'Text alignment', exact: true });
      assert.deepEqual(await arrows.locator('svg').evaluateAll(icons => icons.map(icon => icon.getAttribute('data-symbol'))),
        ['format_align_left', 'format_align_center', 'format_align_right', 'format_align_justify']);
      await arrows.getByRole('button', { name: 'Align left' }).focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await artwork.evaluate(el => getComputedStyle(el).textAlign), 'center');
      for (const width of [240, 260, 280, 300, 320, 375]) {
        await page.locator('.workbody').evaluate((node, width) => {
          node.style.gridTemplateColumns = '16.75rem minmax(0, 1fr) ' + width + 'px';
        }, width);
        const bounds = await typography.evaluate(el => {
          const inspector = el.closest('.inspector').getBoundingClientRect();
          return { width: inspector.width, escapes: [...el.querySelectorAll('button, input')].some(control => {
            const box = control.getBoundingClientRect();
            return box.left < inspector.left || box.right > inspector.right;
          }) };
        });
        assert.deepEqual(bounds, { width, escapes: false });
      }
      await page.locator('.workbody').evaluate(node => node.style.removeProperty('grid-template-columns'));
      const fillGroup = page.locator('.prop-group').filter({ has: fill });
      await button('Fill color').click();
      await capture(fillGroup, 'text-fill');
      await button('Fill color').click();
      if (evidence) {
        await button('Personalize theme').click();
        await button('Dark theme').click();
        await button('Close personalization panel').click();
        await button('Close personalization panel').waitFor({ state: 'hidden' });
        await capture(typography, 'text-controls-dark');
        await button('Personalize theme').click();
        await button('Create custom theme').click();
        await page.getByLabel('Theme name', { exact: true }).fill('Typography review');
        const seed = page.getByLabel('Primary seed hex value', { exact: true });
        await seed.fill('#473fad');
        await seed.press('Enter');
        await button('Apply').click();
        await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
        await page.keyboard.press('Escape');
        await button('Close personalization panel').waitFor({ state: 'hidden' });
        await capture(typography, 'text-controls-custom');
      }
      const finalDims = await dims();
      await button('Preview').click();
      const previewText = page.locator('.preview-hit [data-native-text]');
      await previewText.waitFor();
      assert.deepEqual(await previewText.evaluate(el => [el.offsetWidth, el.offsetHeight]), finalDims);
      assert.deepEqual(await previewText.evaluate(textStyles), ['none', 'no-common-ligatures', 'underline line-through', 'uppercase']);
      assert.equal(await renderedColor(previewText), 'rgba(20, 88, 172, 0.65)');
      await capture(page.locator('.artboard'), 'text-playground-preview');
      await button('Export code').click();
      const generated = page.context().waitForEvent('page');
      await launchExportFixture(page);
      const tab = await generated;
      const output = tab.locator('main span[dir="auto"]:not([aria-hidden])');
      await output.waitFor();
      await tab.waitForFunction(height => document.querySelector('main span[dir="auto"]:not([aria-hidden])')?.offsetHeight === height, finalDims[1], { timeout: 5000 })
        .catch(async error => {
          const layout = await tab.locator('main span[dir="auto"]').evaluateAll(nodes => nodes.map(el => ({
            width: el.offsetWidth, height: el.offsetHeight, fonts: getComputedStyle(el).fontFamily, transform: getComputedStyle(el).textTransform,
          })));
          throw new Error('Standalone frame expected ' + finalDims + ', got ' + JSON.stringify(layout), { cause: error });
        });
      assert.deepEqual(await output.evaluate(el => [el.offsetWidth, el.offsetHeight]), finalDims);
      assert.deepEqual(await output.evaluate(textStyles), ['none', 'no-common-ligatures', 'underline line-through', 'uppercase']);
      assert.equal(await renderedColor(output), 'rgba(20, 88, 172, 0.65)');
      await capture(output, 'text-standalone-preview');
      await tab.close();
      await button('Close export modal').click();
      await button('Design').click();
      await page.getByRole('tab', { name: 'Prototype', exact: true }).click();
      for (const engineId of ['animejs', 'css']) {
        await chooseProjectEngine(page, engineId);
        await button('Preview').click();
        await previewText.waitFor();
        await page.waitForFunction(height => document.querySelector('.preview-hit [data-native-text]')?.offsetHeight === height,
          finalDims[1], { timeout: 7000 }).catch(async error => {
          const actual = await previewText.evaluate(el => [el.offsetHeight, getComputedStyle(el).fontFamily,
            getComputedStyle(el).textTransform, el.parentElement.style.height]);
          throw new Error(engineId + ' expected height ' + finalDims[1] + ', got ' + JSON.stringify(actual), { cause: error });
        });
        assert.deepEqual(await previewText.evaluate(el => [el.offsetWidth, el.offsetHeight]), finalDims);
        assert.deepEqual(await previewText.evaluate(textStyles), ['none', 'no-common-ligatures', 'underline line-through', 'uppercase']);
        assert.equal(await renderedColor(previewText), 'rgba(20, 88, 172, 0.65)');
        await button('Design').click();
      }
      console.log(engine.name() + ': intrinsic sizing, frame transitions, history, text Fill, Details and both Preview surfaces');
    } finally { await browser.close(); }
  }
} finally { await new Promise(resolve => server.httpServer.close(resolve)); }
