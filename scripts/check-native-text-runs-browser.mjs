import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { chooseField } from './material-select-fixture.mjs';

const origin = process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317';
const storageKey = 'cac.saved-components.v1';
const capture = process.env.CAC_QA_CAPTURE;
const variableAsset = process.env.CAC_QA_ROBOTO_FLEX_TTF;
const localAsset = process.env.CAC_QA_GOOGLE_FLEX_TTF;
const localFontFile = localAsset && { name: basename(localAsset), mimeType: 'font/ttf', buffer: await readFile(localAsset) };
if (capture) await mkdir(capture, { recursive: true });
const baseRuns = [{ id: 'first', start: 0, end: 1, style: { fill: '#ff0000' } },
  { id: 'last', start: 2, end: 3, style: { size: 30 } }];

async function select(editor, start, end, backwards = false) {
  await editor.evaluate((field, { start, end, backwards }) => {
    field.focus();
    const point = offset => {
      const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (offset <= node.length) return [node, offset];
        offset -= node.length;
      }
      return [field, field.childNodes.length];
    };
    const a = point(start), b = point(end);
    document.getSelection().setBaseAndExtent(...(backwards ? b : a), ...(backwards ? a : b));
  }, { start, end, backwards });
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, reducedMotion: 'reduce' });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    if (variableAsset) await context.route('**/fonts/authored-roboto-flex.ttf', route => route.fulfill({ path: variableAsset, contentType: 'font/ttf' }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/#playground');
    const button = name => page.getByRole('button', { name, exact: true });
    const screenshot = async (locator, name) => capture && locator.screenshot({ path: join(capture, `${engine.name()}-${name}.png`) });
    await button('Text Tool (T)').click();
    const board = await page.locator('.artboard').boundingBox();
    await page.mouse.click(board.x + board.width / 2, board.y + board.height / 2);
    const editor = page.getByRole('textbox', { name: 'Canvas text' });
    await editor.fill('AAA');
    await editor.press('Control+Enter');
    const storedLayer = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]')
      .flatMap(entry => entry.project.layers).find(layer => layer.kind === 'text'), storageKey);
    const waitForText = value => page.waitForFunction(({ key, value }) => JSON.parse(localStorage.getItem(key) ?? '[]')
      .some(entry => entry.project.layers.some(layer => layer.kind === 'text' && layer.text === value)), { key: storageKey, value });
    await waitForText('AAA');
    const layerId = (await storedLayer()).id;
    await page.evaluate(({ key, runs }) => {
      const entries = JSON.parse(localStorage.getItem(key));
      const layer = entries.flatMap(entry => entry.project.layers).find(layer => layer.kind === 'text');
      layer.runs = runs;
      localStorage.setItem(key, JSON.stringify(entries));
    }, { key: storageKey, runs: baseRuns });
    await page.reload();

    const artwork = page.locator(`.artboard [data-layer-id="${layerId}"] [data-native-text]`);
    await artwork.dblclick();
    await select(editor, 0, 0);
    await editor.press('Delete');
    await select(editor, 1, 1);
    await page.keyboard.type('x');
    await editor.press('Control+Enter');
    await waitForText('AxA');
    const remaining = [baseRuns[1]];
    assert.deepEqual((await storedLayer()).runs, remaining, `${engine.name()}: actual edit offsets`);
    await button('Undo (Ctrl+Z)').click();
    await waitForText('AAA');
    assert.deepEqual((await storedLayer()).runs, baseRuns);
    await button('Redo (Ctrl+Shift+Z)').click();
    await waitForText('AxA');
    await page.reload();
    assert.deepEqual((await storedLayer()).runs, remaining);
    assert.equal(await artwork.textContent(), 'AxA');
    await artwork.dblclick();
    await select(editor, 0, 3, true);
    const size = page.getByRole('spinbutton', { name: 'Font size', exact: true });
    await size.waitFor();
    await page.waitForFunction(() => document.querySelector('input[aria-label="Font size"]')?.placeholder === 'Mixed');
    for (const width of [240, 260, 280, 300, 320, 375]) {
      await page.locator('.workbody').evaluate((body, width) => body.style.gridTemplateColumns = '16.75rem minmax(0,1fr) ' + width + 'px', width);
      const layout = await page.locator('.typography-controls').evaluate(panel => {
        const bounds = panel.getBoundingClientRect();
        return [panel.closest('.inspector').getBoundingClientRect().width,
          [...panel.querySelectorAll('input,button')].every(node => {
            const box = node.getBoundingClientRect();
            return box.left >= bounds.left - 0.5 && box.right <= bounds.right + 0.5;
          })];
      });
      assert.deepEqual(layout, [width, true]);
      if (width === 240) await screenshot(page.locator('.workbody'), 'mixed-selection-240');
    }
    await page.locator('.workbody').evaluate(body => body.style.removeProperty('grid-template-columns'));
    await select(editor, 0, 2);
    await button('Font family').click();
    const family = variableAsset ? 'Roboto Flex' : 'Roboto';
    await page.getByRole('searchbox', { name: 'Search Google Fonts' }).fill(family);
    await button(family).click();
    assert.equal(await editor.count(), 1);
    await size.fill('42');
    await size.press('Enter');
    const hex = page.getByRole('textbox', { name: 'Fill hex value', exact: true });
    await hex.fill('#007744');
    await hex.press('Tab');
    assert.equal(await editor.count(), 1);
    const actual = () => editor.locator('[data-text-run]').evaluateAll(nodes => nodes.map(node => [
      node.textContent, getComputedStyle(node).fontSize, getComputedStyle(node).color,
    ]));
    await page.waitForFunction(() => document.querySelector('[contenteditable] [data-text-run]')?.textContent === 'Ax');
    assert.deepEqual((await actual()).map(([value, fontSize]) => [value, fontSize]), [['Ax', '42px'], ['A', '30px']]);
    assert.match((await actual())[0][2], /0\.46666|0, 119, 68/);
    await editor.press('Control+z');
    assert.doesNotMatch((await actual())[0][2], /0\.46666|0, 119, 68/);
    await editor.press('Control+Shift+z');
    assert.match((await actual())[0][2], /0\.46666|0, 119, 68/);
    if (variableAsset) {
      await select(editor, 0, 2);
      const first = editor.locator('[data-text-run]').first();
      await button('Type settings').click();
      const width = page.getByRole('spinbutton', { name: 'Width', exact: true });
      await width.waitFor();
      const setWidth = async value => { await width.fill(value); await width.press('Enter'); };
      await setWidth('30');
      await page.waitForFunction(() => document.querySelector('[contenteditable] [data-text-run]')?.style.fontVariationSettings.includes('30'));
      const narrow = await first.screenshot();
      const narrowWidth = (await first.boundingBox()).width;
      await screenshot(page.locator('.workbody'), 'selected-variable-30');
      await setWidth('140');
      await page.waitForFunction(() => document.querySelector('[contenteditable] [data-text-run]')?.style.fontVariationSettings.includes('140'));
      assert.ok((await first.boundingBox()).width > narrowWidth + 1, 'Width axis changes actual glyph advance');
      assert.ok(!narrow.equals(await first.screenshot()), 'Width axis changes glyph pixels');
      await screenshot(page.locator('.workbody'), 'selected-variable-140');
      const slider = page.getByRole('slider', { name: 'Width slider', exact: true });
      await slider.scrollIntoViewIfNeeded();
      const track = await slider.boundingBox();
      await page.mouse.move(track.x + track.width * 0.8, track.y + track.height / 2);
      await page.mouse.down();
      await page.mouse.move(track.x + track.width * 0.35, track.y + track.height / 2, { steps: 5 });
      await page.mouse.up();
      const variations = () => first.evaluate(node => node.style.fontVariationSettings);
      const adjusted = await variations();
      assert.doesNotMatch(adjusted, /"wdth" 140/);
      await button('Close type settings').click();
      await editor.press('Control+z');
      assert.match(await variations(), /"wdth" 140/);
      await editor.press('Control+Shift+z');
      assert.equal(await variations(), adjusted);
    }
    await editor.press('Control+Enter');
    assert.equal(await artwork.textContent(), 'AxA');
    const spans = root => root.locator('[data-text-run]').evaluateAll(nodes => nodes.map(node => [node.textContent, getComputedStyle(node).fontSize, getComputedStyle(node).color]));
    const expected = await spans(artwork);
    await button('Preview').click();
    assert.deepEqual(await spans(page.locator('.preview-hit [data-native-text]')), expected);
    await button('Export code').click();
    const opened = context.waitForEvent('page');
    await launchExportFixture(page);
    const tab = await opened;
    const exported = tab.locator('main span[dir="auto"]').filter({ visible: true });
    await exported.waitFor();
    assert.deepEqual(await spans(exported), expected);
    await tab.close();
    await button('Close export modal').click();
    await button('Design').click();
    await artwork.dblclick();
    const unicode = 'e\u0301 👩🏽‍💻 বাংলা हिन्दी العربية';
    await select(editor, 1, 1);
    await editor.evaluate((field, text) => {
      const data = new DataTransfer();
      data.setData('text/plain', '\n' + text);
      data.setData('text/html', '<img src=x onerror="window.unsafePaste=true">');
      field.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    }, unicode);
    assert.equal(await editor.textContent(), `A\n${unicode}xA`);
    assert.equal(await editor.locator('img').count(), 0);
    await editor.press('Control+z');
    assert.equal(await editor.textContent(), 'AxA');
    await editor.press('Control+Enter');
    if (localAsset) {
      await artwork.dblclick();
      await select(editor, 2, 3);
      await button('Font family').click();
      await chooseField(page.getByLabel('Font source', { exact: true }), 'local');
      await page.getByLabel('Choose local font files', { exact: true }).setInputFiles(localFontFile);
      const imported = page.getByRole('dialog', { name: 'Choose a font' });
      try {
        await imported.getByRole('button', { name: / · google-sans-flex\.ttf$/ }).click({ timeout: 12000 });
      } catch (error) {
        await screenshot(page.locator('.workbody'), 'range-font-import-failure');
        throw new Error(`Range font import failed. Picker: ${await imported.allTextContents()}`, { cause: error });
      }
      await page.waitForFunction(() => document.querySelector('[contenteditable] [data-text-run]:last-child')?.style.fontFamily.includes('CAC Local'));
      await screenshot(page.locator('.workbody'), 'two-fonts-and-color');
      await editor.press('Control+Enter');
      await button('Export code').click();
      const openedLocal = context.waitForEvent('page');
      await launchExportFixture(page);
      const isolated = await openedLocal;
      await isolated.waitForFunction(() => [...document.fonts].some(face => face.family.includes('CAC Local') && face.status === 'loaded'));
      assert.equal(await isolated.evaluate(() => window.origin), 'null');
      await isolated.close();
      await button('Close export modal').click();
    }
    if (variableAsset) {
      await artwork.dblclick();
      await editor.fill('CAC');
      await select(editor, 0, 3);
      await button('Font family').click();
      await page.getByRole('searchbox', { name: 'Search Google Fonts' }).fill('Roboto Flex');
      await button('Roboto Flex').click();
      const frame = page.locator(`.artboard [data-layer-id="${layerId}"]`);
      const metrics = () => frame.evaluate(el => [el.offsetWidth, el.offsetHeight, el.style.transform]);
      const initial = await metrics();
      for (const [index, label, tag, value] of [[0, 'Weight', 'wght', '850'], [1, 'Width', 'wdth', '150'], [2, 'Slant', 'slnt', '-10']]) {
        await select(editor, index, index + 1, index === 1);
        await button('Type settings').click();
        const axis = page.getByRole('spinbutton', { name: label, exact: true });
        await axis.fill(value);
        await axis.press('Enter');
        await page.waitForFunction(({ index, tag, value }) =>
          [...document.querySelectorAll('[contenteditable] [data-text-run]')][index]?.style.fontVariationSettings.includes(`"${tag}" ${value}`),
        { index, tag, value });
        await screenshot(page.locator('.workbody'), 'cac-letter-' + tag);
        await button('Close type settings').click();
      }
      await editor.press('Control+Enter');
      assert.deepEqual(await artwork.locator('[data-text-run]').allTextContents(), ['C', 'A', 'C']);
      await page.waitForFunction(({ id, width }) =>
        document.querySelector(`.artboard [data-layer-id="${id}"]`)?.offsetWidth > width,
      { id: layerId, width: initial[0] });
      assert.equal((await metrics())[2], initial[2]);
      await button('Auto height').click();
      const field = name => page.getByRole('spinbutton', { name, exact: true });
      await field('W').fill('48');
      await field('W').press('Enter');
      assert.equal((await metrics())[0], 48);
      const wrapped = await metrics();
      await button('Fixed size').click();
      assert.deepEqual(await metrics(), wrapped);
    }
    assert.deepEqual(errors, []);
    console.log(`${engine.name()}: rich typing, history, reload, mixed inspector, focus-safe Fonts, range formatting, Preview and export passed`);
  } finally {
    await browser.close();
  }
}
