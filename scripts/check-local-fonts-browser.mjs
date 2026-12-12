import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { chooseField } from './material-select-fixture.mjs';

const staticTtf = await readFile(process.env.CAC_QA_STATIC_TTF);
const staticOtf = await readFile(process.env.CAC_QA_STATIC_OTF);
const google = await readFile(process.env.CAC_QA_GOOGLE_FLEX_TTF);
const roboto = await readFile(process.env.CAC_QA_ROBOTO_FLEX_TTF);
const generic = await readFile(process.env.CAC_QA_GENERIC_TTF);
const woff2 = await readFile('public/fonts/google-sans-flex-latin.woff2');
const captures = process.env.CAC_QA_CAPTURE;
if (captures) await mkdir(captures, { recursive: true });

function wrapWoff(ttf) {
  const count = ttf.readUInt16BE(4);
  const header = Buffer.alloc(44 + 20 * count);
  header.write('wOFF');
  header.writeUInt32BE(ttf.readUInt32BE(0), 4);
  header.writeUInt16BE(count, 12);
  let offset = header.length;
  let sfntSize = 12 + 16 * count;
  const parts = [header];
  for (let i = 0; i < count; i++) {
    const source = 12 + i * 16;
    const target = 44 + i * 20;
    const start = ttf.readUInt32BE(source + 8);
    const length = ttf.readUInt32BE(source + 12);
    const input = ttf.subarray(start, start + length);
    const compressed = deflateSync(input);
    const data = compressed.length < length ? compressed : input;
    const padding = Buffer.alloc((4 - data.length % 4) % 4);
    ttf.copy(header, target, source, source + 4);
    header.writeUInt32BE(offset, target + 4);
    header.writeUInt32BE(data.length, target + 8);
    header.writeUInt32BE(length, target + 12);
    header.writeUInt32BE(ttf.readUInt32BE(source + 4), target + 16);
    parts.push(data, padding);
    offset += data.length + padding.length;
    sfntSize += (length + 3) & ~3;
  }
  header.writeUInt32BE(offset, 8);
  header.writeUInt32BE(sfntSize, 16);
  return Buffer.concat(parts);
}

function zipEntries(bytes) {
  const result = new Map();
  for (let offset = 0; bytes.readUInt32LE(offset) === 0x04034b50;) {
    const size = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extra = bytes.readUInt16LE(offset + 28);
    const data = offset + 30 + nameLength + extra;
    result.set(bytes.toString('utf8', offset + 30, offset + 30 + nameLength), bytes.subarray(data, data + size));
    offset = data + size;
  }
  return result;
}

const app = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' }, preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true, reducedMotion: 'reduce' });
      await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      const page = await context.newPage();
      const uploaded = [];
      page.on('request', request => {
        if (request.postDataBuffer()) uploaded.push(request.url());
      });
      page.setDefaultTimeout(12000);
      const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
      const field = name => page.getByLabel(name, { exact: true });
      const picker = page.getByRole('dialog', { name: 'Choose a font' });
      const art = page.locator('.artboard [data-native-text]');
      const capture = async (target, label) => target.screenshot(captures ? { path: join(captures, engine.name() + '-' + label + '.png') } : {});
      await page.goto(origin + '/#playground');
      await button('Text Tool (T)').click();
      await page.locator('.artboard').click({ position: { x: 135, y: 145 } });
      await field('Canvas text').fill('Hbd8gyp');
      await field('Canvas text').press('Control+Enter');
      const openFonts = () => button('Font family').click();
      const choose = async filename => {
        await button(new RegExp(' · ' + filename.replaceAll('.', '\\.') + '$')).click();
        await picker.waitFor({ state: 'hidden' });
        await page.waitForFunction(() => {
          const family = document.querySelector('.artboard [data-native-text]')?.style.fontFamily.match(/CAC Local [a-f0-9]{32}/)?.[0];
          return family && [...document.fonts].some(face => face.family.replaceAll('"', '') === family && face.status === 'loaded');
        });
      };
      const file = (name, buffer) => ({ name, buffer, mimeType: 'application/octet-stream' });
      const upload = files => field('Choose local font files').setInputFiles(files);
      await openFonts();
      await chooseField(field('Font source'), 'local');
      await upload([file('bad-font.ttf', Buffer.from('not a font'))]);
      await picker.getByText(/Choose a valid TTF/).waitFor();
      await upload([file('static.ttf', staticTtf), file('static.otf', staticOtf),
        file('static.woff', wrapWoff(staticTtf)), file('subset.woff2', woff2),
        file('google-flex.ttf', google), file('roboto-flex.ttf', roboto), file('generic.ttf', generic)]);
      await button(/ · generic\.ttf$/).waitFor();
      await page.evaluate(() => {
        window.originalFontAdd = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (...args) {
          if (this.name === 'faces') throw new DOMException('Fixture quota error', 'QuotaExceededError');
          return window.originalFontAdd.apply(this, args);
        };
      });
      await upload([file('over-quota.woff', wrapWoff(staticOtf))]);
      await picker.getByText(/The font could not be saved/).waitFor();
      await page.evaluate(() => { IDBObjectStore.prototype.add = window.originalFontAdd; });
      assert.equal(await button(/ · over-quota\.woff$/).count(), 0);
      await upload([file('same-binary.ttf', staticTtf)]);
      await picker.getByText(/already imported/).waitFor();
      assert.equal(await button(/ · same-binary\.ttf$/).count(), 0);
      const inspector = page.locator('.inspector');
      for (const width of [240, 260, 280, 300, 320, 375]) {
        await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
        assert.equal(Math.round((await inspector.boundingBox()).width), width);
        assert.equal(await picker.evaluate(node => node.scrollWidth - node.clientWidth), 0);
      }
      await inspector.evaluate(node => node.style.removeProperty('width'));
      await capture(picker, 'local-fonts');
      await chooseField(field('Font source'), 'google');
      await field('Search Google Fonts').fill('Google Sans Flex');
      await button('Google Sans Flex').click();
      await picker.waitFor({ state: 'hidden' });
      assert.doesNotMatch(await art.evaluate(node => node.style.fontFamily), /CAC Local/);
      await openFonts();
      await chooseField(field('Font source'), 'local');
      for (const filename of ['static.ttf', 'static.otf', 'static.woff', 'subset.woff2', 'generic.ttf', 'roboto-flex.ttf', 'google-flex.ttf']) {
        await choose(filename);
        await capture(art, filename);
        if (filename !== 'google-flex.ttf') await openFonts();
      }

      await chooseField(field('Font variant'), { label: 'Bold' });
      assert.match(await field('Font variant').getAttribute('data-select-value'), /^instance:/);
      await button('Type settings').click();
      const panel = page.getByRole('dialog', { name: 'Type settings' });
      await panel.getByText('Verified variable font', { exact: true }).waitFor();
      const weight = panel.getByRole('slider', { name: 'Weight slider' });
      await weight.press('Home');
      const light = await capture(art, 'light-weight');
      await weight.press('End');
      assert.equal(await field('Font variant').getAttribute('data-select-value'), 'custom');
      const heavy = await capture(art, 'heavy-weight');
      assert.ok(!light.equals(heavy), 'Verified variable axis must change drawn glyphs');
      await button('Close type settings').click();
      await button('Undo (Ctrl+Z)').click();
      assert.deepEqual(await capture(art, 'undo'), light);
      await button('Redo (Ctrl+Shift+Z)').click();
      assert.deepEqual(await capture(art, 'redo'), heavy);
      await page.waitForFunction(() => localStorage.getItem('cac.saved-components.v1')?.includes('"wght":1000'));
      await page.reload();
      await page.waitForFunction(() => [...document.fonts].some(face => face.family.includes('CAC Local') && face.status === 'loaded'));
      assert.deepEqual(await capture(art, 'reload'), heavy);
      const frameGeometry = () => art.evaluate(el => {
        const frame = el.closest('[data-layer-id]');
        return { width: frame.offsetWidth, transform: frame.style.transform };
      });
      await button('Type settings').click();
      const width = panel.getByRole('slider', { name: 'Width slider' });
      await width.press('Home');
      const narrow = await frameGeometry();
      await width.press('End');
      await page.waitForFunction(min => document.querySelector('.artboard [data-native-text]')?.offsetWidth > min, narrow.width);
      assert.equal((await frameGeometry()).transform, narrow.transform, 'Width axis must leave geometric transforms intact');
      await button('Close type settings').click();
      await button('Preview').click();
      await capture(page.locator('.preview-hit [data-native-text]'), 'playground-preview');
      await button('Export code').click();
      const standalone = context.waitForEvent('page');
      await launchExportFixture(page);
      const tab = await standalone;
      const generated = tab.locator('main span[dir="auto"]:not([aria-hidden])');
      await generated.waitFor();
      assert.equal(await tab.evaluate(() => window.origin), 'null');
      assert.ok(await tab.evaluate(() => [...document.fonts].some(face => face.family.includes('CAC Local') && face.status === 'loaded')));
      await capture(generated, 'standalone-preview');
      await tab.close();
      const downloadZip = async () => {
        const event = page.waitForEvent('download');
        await button('Download ZIP').click();
        const download = await event;
        return zipEntries(await readFile(await download.path()));
      };
      const plain = await downloadZip();
      const [dependency] = JSON.parse(plain.get('public/fonts/manifest.json').toString());
      assert.equal(dependency.included, false);
      assert.equal(plain.has(dependency.path), false);
      await button('Include local fonts I have permission to redistribute').click();
      const bundled = await downloadZip();
      assert.deepEqual(bundled.get(dependency.path), google);
      await button('Close export modal').click();

      await page.evaluate(id => new Promise((resolve, reject) => {
        const request = indexedDB.open('cac-local-fonts', 1);
        request.onsuccess = () => {
          const tx = request.result.transaction('faces', 'readwrite');
          tx.objectStore('faces').delete(id);
          tx.oncomplete = () => { request.result.close(); resolve(); };
          tx.onabort = () => reject(tx.error);
        };
      }), dependency.id);
      await page.reload();
      await art.click();
      await page.getByText('Local font missing. Open Fonts to re-import the original file.').waitFor();
      await openFonts();
      await upload([file('restored-original.ttf', google)]);
      await picker.getByText(/imported\./).waitFor();
      await button('Close fonts').click();
      await page.waitForFunction(id => [...document.fonts].some(face => face.family.includes(id) && face.status === 'loaded'), dependency.id);
      await openFonts();
      await button('Hide static.woff from Local fonts').click();
      await picker.getByText(/Font hidden/).waitFor();
      await button(/ · static\.woff$/).waitFor({ state: 'hidden' });
      await upload([file('static.woff', wrapWoff(staticTtf))]);
      await button(/ · static\.woff$/).waitFor();
      await button('Close fonts').tap();
      await button('Personalize theme').click();
      await button('Dark theme').click();
      await button('Close personalization panel').click();
      await openFonts();
      await capture(picker, 'local-dark');
      await button('Close fonts').click();
      await button('Personalize theme').click();
      await button('Create custom theme').click();
      await field('Theme name').fill('Local font review');
      await field('Primary seed hex value').fill('#473fad');
      await field('Primary seed hex value').press('Enter');
      await button('Apply').click();
      await page.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
      await button('Close personalization panel').click();
      await openFonts();
      await capture(picker, 'local-custom');
      await page.keyboard.press('Escape');
      await picker.waitFor({ state: 'hidden' });
      const oldActive = await page.evaluate(() => localStorage.getItem('cac.active-component-id.v1'));
      await button('New component').click();
      await button('Create component').click();
      await page.waitForFunction(id => localStorage.getItem('cac.active-component-id.v1') !== id, oldActive);
      assert.equal(await art.count(), 0);
      assert.deepEqual(uploaded, [], 'Local font use must not send request bodies');
      console.log(engine.name() + ': imports, duplicate detection, glyph rendering, persistence, missing-font recovery, isolated Preview and opt-in ZIP passed');
    } finally { await browser.close(); }
  }
} finally { await app.close(); }
