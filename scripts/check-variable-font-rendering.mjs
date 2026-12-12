import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { chooseField } from './material-select-fixture.mjs';

const baseline = process.argv.includes('--baseline');
const live = process.argv.includes('--live');
const local = process.argv.includes('--local');
const fixtures = [
  { name: 'Google Sans Flex', stem: 'google-sans-flex', path: process.env.CAC_QA_GOOGLE_FLEX_TTF },
  { name: 'Roboto Flex', stem: 'roboto-flex', path: process.env.CAC_QA_ROBOTO_FLEX_TTF },
  { name: 'Josefin Sans', stem: 'josefin-sans', path: process.env.CAC_QA_JOSEFIN_TTF },
];
if (local) assert.ok(fixtures[0].path && fixtures[1].path, 'Set CAC_QA_GOOGLE_FLEX_TTF and CAC_QA_ROBOTO_FLEX_TTF');
const captures = process.env.CAC_QA_CAPTURE;
if (captures) await mkdir(captures, { recursive: true });
const app = await preview({ build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' },
  preview: { host: '127.0.0.1', port: 0 } });
try {
  for (const engine of baseline ? [chromium] : [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', deviceScaleFactor: local ? 2 : 1 });
      if (!live) await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
      if (local) {
        for (const fixture of fixtures.filter(item => item.path)) {
          await page.route('**/fonts/authored-' + fixture.stem + '.ttf',
            route => route.fulfill({ path: fixture.path, contentType: 'font/ttf' }));
        }
      }
      if (baseline) await page.route('**/font-catalog.v1.json', route => route.fulfill({ path: 'public/font-catalog.v1.json' }));
      const base = 'http://127.0.0.1:' + app.httpServer.address().port;
      const button = name => page.getByRole('button', { name, exact: true });
      const field = name => page.getByLabel(name, { exact: true });
      const art = page.locator('.artboard [data-native-text]');
      const specimen = page.locator('.typography-axis-specimen');
      const save = async (locator, label) => locator.screenshot(captures ? { path: join(captures, engine.name() + '-' + label + '.png') } : {});
      await page.goto(base + '/#playground');
      await button('Text Tool (T)').click();
      await page.locator('.artboard').click({ position: { x: 85, y: 150 } });
      await field('Canvas text').fill('Flexible Type');
      await field('Canvas text').press('Control+Enter');
      await field('Font size').fill('64');
      await field('Font size').press('Enter');
      const select = async name => {
        await button('Font family').click();
        await field('Search Google Fonts').fill(name);
        await button(name).click();
        await button('Type settings').click();
      };
      const set = async (name, value) => {
        const input = field(name);
        await input.fill(String(value));
        await input.press('Enter');
      };
      if (live || local) {
        await button('Edit text').click();
        await field('Canvas text').fill('Hbd8gyp');
        await field('Canvas text').press('Control+Enter');
        await set('Font size', 32);
        await button('Fixed size').click();
        await button('No wrap').click();
        await button('Center (0, 0)').click();
        const mode = page.getByRole('group', { name: 'Editor mode' });
        const standalone = async (stem, label) => {
          await button('Export code').click();
          const tabReady = page.context().waitForEvent('page');
          await launchExportFixture(page);
          const tab = await tabReady;
          try {
            const text = tab.locator('main span[dir="auto"]').first();
            await text.waitFor();
            const policy = await tab.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
            assert.match(policy, /default-src 'none'/);
            assert.doesNotMatch(policy, /font-src/);
            assert.match(await text.evaluate(node => node.style.fontVariationSettings), /"wght"/);
            return await save(text, stem + '-standalone-' + label);
          } finally {
            await tab.close();
            await button('Close export modal').click();
          }
        };
        for (const { name, stem } of local ? fixtures.filter(item => item.path) : fixtures) {
          await select(name);
          const panel = page.getByRole('dialog', { name: 'Type settings' });
          await panel.getByText('Verified variable font', { exact: true }).waitFor();
          const inspector = page.locator('.inspector');
          for (const width of [240, 260, 280, 300, 320, 375]) {
            await inspector.evaluate((node, width) => { node.style.width = width + 'px'; }, width);
            assert.equal(Math.round((await inspector.boundingBox()).width), width);
            assert.equal(await panel.evaluate(node => node.scrollWidth - node.clientWidth), 0);
          }
          await inspector.evaluate(node => node.style.removeProperty('width'));
          const disclosure = panel.getByText('Parametric axes', { exact: true });
          if (await disclosure.count()) await disclosure.click();
          const tags = await panel.locator('[data-axis]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-axis')));
          assert.ok(tags.includes('wght') && (stem === 'josefin-sans' || tags.includes('wdth')));
          const measure = () => art.evaluate(node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return [range.getBoundingClientRect().width, getComputedStyle(node.closest('[data-layer-id]')).transform];
          });
          for (const tag of tags) {
            const axis = panel.locator('[data-axis="' + tag + '"]');
            const control = axis.getByRole('slider');
            const input = axis.getByRole('spinbutton');
            const initial = await input.inputValue();
            await control.press('Home');
            const before = [await save(art, stem + '-' + tag + '-min'), await save(specimen, stem + '-' + tag + '-specimen-min')];
            const minimum = await measure();
            await control.press('End');
            const after = [await save(art, stem + '-' + tag + '-max'), await save(specimen, stem + '-' + tag + '-specimen-max')];
            assert.notDeepEqual(after[0], before[0], name + ' ' + tag + ' must change the authored glyph pixels');
            assert.notDeepEqual(after[1], before[1], name + ' ' + tag + ' must change the specimen glyph pixels');
            if (tag === 'wdth') {
              const maximum = await measure();
              assert.ok(Math.abs(maximum[0] - minimum[0]) > 1, name + ' width must change text metrics');
              assert.equal(maximum[1], minimum[1], 'Width must keep the layer transform');
            }
            await input.fill(initial);
            await input.press('Enter');
            console.log(engine.name(), local ? 'local' : 'remote candidate', name, tag, 'canvas/specimen pixels passed');
          }
          await button('Close type settings').click();
          const variant = field('Font variant');
          await chooseField(variant, { label: 'Bold' });
          assert.match(await variant.getAttribute('data-select-value'), /^instance:/);
          await button('Type settings').click();
          const weight = panel.locator('[data-axis="wght"]').getByRole('slider');
          await weight.press('Home');
          await button('Close type settings').click();
          const thumbnail = page.locator('.state-mini').first();
          const lightThumbnail = await save(thumbnail, stem + '-thumbnail-light');
          const lightStandalone = stem === 'google-sans-flex' ? await standalone(stem, 'light') : undefined;
          await button('Edit text').click();
          const lightInline = await save(field('Canvas text'), stem + '-inline-light');
          await field('Canvas text').press('Control+Enter');
          await mode.getByRole('button', { name: 'Preview' }).click();
          const preview = page.locator('.preview-hit [data-native-text]');
          const lightPreview = await save(preview, stem + '-preview-light');
          await mode.getByRole('button', { name: 'Design' }).click();
          await button('Type settings').click();
          await weight.press('ArrowRight');
          assert.equal(await variant.getAttribute('data-select-value'), 'custom');
          if (stem === 'google-sans-flex') {
            const beforeDrag = [await save(art, stem + '-gesture-before'), await save(specimen, stem + '-gesture-specimen-before')];
            const track = await weight.boundingBox();
            await page.mouse.move(track.x + track.width * .1, track.y + track.height / 2);
            await page.mouse.down();
            await page.mouse.move(track.x + track.width * .9, track.y + track.height / 2, { steps: 6 });
            assert.ok(!(await save(art, stem + '-gesture-during')).equals(beforeDrag[0]));
            assert.ok(!(await save(specimen, stem + '-gesture-specimen-during')).equals(beforeDrag[1]));
            await page.mouse.up();
            const afterDrag = await save(art, stem + '-gesture-after');
            await button('Close type settings').click();
            await button('Undo (Ctrl+Z)').click();
            assert.deepEqual(await save(art, stem + '-gesture-undo'), beforeDrag[0]);
            await button('Redo (Ctrl+Shift+Z)').click();
            assert.deepEqual(await save(art, stem + '-gesture-redo'), afterDrag);
            await button('Type settings').click();
          }
          await weight.press('End');
          await button('Close type settings').click();
          assert.notDeepEqual(await save(thumbnail, stem + '-thumbnail-heavy'), lightThumbnail);
          await button('Edit text').click();
          assert.notDeepEqual(await save(field('Canvas text'), stem + '-inline-heavy'), lightInline);
          await field('Canvas text').press('Control+Enter');
          await mode.getByRole('button', { name: 'Preview' }).click();
          assert.notDeepEqual(await save(preview, stem + '-preview-heavy'), lightPreview);
          await mode.getByRole('button', { name: 'Design' }).click();
          if (lightStandalone) {
            const heavyStandalone = await standalone(stem, 'heavy');
            console.log(engine.name(), 'standalone CSP intact; installed-system-font raster changed:', !lightStandalone.equals(heavyStandalone));
            const expected = await art.evaluate(el => el.style.fontVariationSettings);
            await page.waitForFunction(value => localStorage.getItem('cac.saved-components.v1')?.includes('"wght":' + value), Number(/"wght" (\d+)/.exec(expected)?.[1]));
            await page.reload();
            await page.waitForFunction(value => {
              const el = document.querySelector('.artboard [data-native-text]');
              return el?.style.fontFamily.includes('CAC Authored') && el.style.fontVariationSettings === value;
            }, expected);
            await art.click();
          }
        }
        await select('Poppins');
        const staticPanel = page.getByRole('dialog', { name: 'Type settings' });
        assert.equal(await staticPanel.getByRole('slider').count(), 0);
        assert.equal(await staticPanel.getByRole('button', { name: 'Variable' }).count(), 0);
        continue;
      }
      await select('Google Sans Flex');
      const axis = field('Weight slider');
      await axis.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const initial = [await save(art, 'google-design-before'), await save(specimen, 'google-specimen-before')];
      if (baseline) {
        const width = page.getByRole('slider', { name: /width/i });
        await width.press('Home');
        assert.deepEqual(await save(art, 'google-width-after'), initial[0]);
        await button('Close type settings').click();
        await select('Roboto Flex');
        const before = [await save(art, 'roboto-design-before'), await save(specimen, 'roboto-specimen-before')];
        await field('Weight slider').press('End');
        assert.deepEqual(await save(art, 'roboto-design-after'), before[0]);
        assert.deepEqual(await save(specimen, 'roboto-specimen-after'), before[1]);
        console.log('Reproduced unchanged Google Sans Flex width and unchanged offline Roboto Flex glyphs in the pre-repair application.');
        continue;
      }
      await set('Weight', 100);
      const before = [await save(art, 'google-design-light'), await save(specimen, 'google-specimen-light')];
      const mode = page.getByRole('group', { name: 'Editor mode' });
      const previewText = page.locator('.preview-hit [data-native-text]');
      await mode.getByRole('button', { name: 'Preview' }).click();
      const lightPreview = await save(previewText, 'google-preview-light');
      await mode.getByRole('button', { name: 'Design' }).click();
      await button('Type settings').click();
      const track = await axis.boundingBox();
      await page.mouse.move(track.x + track.width * .1, track.y + track.height / 2);
      await page.mouse.down();
      await page.mouse.move(track.x + track.width * .9, track.y + track.height / 2, { steps: 6 });
      assert.notDeepEqual(await save(art, 'google-design-during'), before[0]);
      assert.notDeepEqual(await save(specimen, 'google-specimen-during'), before[1]);
      await page.mouse.up();
      await button('Close type settings').click();
      const after = await save(art, 'google-design-heavy');
      await button('Undo (Ctrl+Z)').click();
      assert.deepEqual(await save(art, 'google-design-undo'), before[0]);
      await button('Redo (Ctrl+Shift+Z)').click();
      assert.deepEqual(await save(art, 'google-design-redo'), after);
      await mode.getByRole('button', { name: 'Preview' }).click();
      assert.notDeepEqual(await save(previewText, 'google-preview-heavy'), lightPreview);
      await mode.getByRole('button', { name: 'Design' }).click();
      await page.waitForFunction(() => localStorage.getItem('cac.saved-components.v1')?.includes('"wght"'));
      await page.reload();
      await page.waitForFunction(() => document.querySelector('.artboard [data-native-text]')?.style.fontFamily.includes('CAC Authored'));
      assert.deepEqual(await save(art, 'google-design-reloaded'), after);
      await art.click();
      await button('Type settings').click();
      const optical = field('Optical Size slider');
      await optical.press('Home');
      const smallOptical = [await save(art, 'google-optical-small'), await save(specimen, 'google-specimen-optical-small')];
      await optical.press('End');
      assert.notDeepEqual(await save(art, 'google-optical-large'), smallOptical[0]);
      assert.notDeepEqual(await save(specimen, 'google-specimen-optical-large'), smallOptical[1]);
      await button('Close type settings').click();
      await select('Roboto Flex');
      await page.getByText('Variable font unavailable · saved values kept', { exact: true }).waitFor();
      assert.equal(await page.getByRole('slider', { name: 'Weight slider' }).count(), 0);
      console.log(engine.name() + ' verified rendered Design, specimen and Preview changes, atomic undo/redo, reload, and truthful Roboto fallback');
    } finally {
      await browser.close();
    }
  }
} finally {
  await app.close();
}
