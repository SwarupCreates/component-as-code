import { chooseField, fieldValue } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { webkit } from 'playwright-core';
import { preview } from 'vite';
import { checkNativePaths } from './check-native-path-browser.mjs';

const { code: registryModule } = await transform(
  await readFile(new URL('../src/components/iconRegistry.ts', import.meta.url), 'utf8'),
  { loader: 'ts', format: 'esm' },
);
const { iconRegistry } = await import('data:text/javascript,' + encodeURIComponent(registryModule));
const officialSymbols = [...new Set(Object.values(iconRegistry))];
assert.ok(officialSymbols.every(name => /^[a-z][a-z0-9_]*$/.test(name)));

async function checkRenderedSymbols(page, names = []) {
  const invalid = await page.evaluate(async names => {
    const faces = await document.fonts.load('24px "Material Symbols Outlined"');
    if (!faces.length) return ['missing local icon font'];
    const specimens = names.map(name => {
      const el = document.createElement('span');
      el.className = 'symbol';
      el.textContent = name;
      el.style.cssText = 'position:absolute;visibility:hidden;font-size:24px';
      document.body.append(el);
      return el;
    });
    const visible = [...document.querySelectorAll('.symbol[data-symbol]')].filter(el => el.offsetWidth);
    const bad = [];
    for (const el of [...specimens, ...visible]) {
      const style = getComputedStyle(el);
      const measured = document.createElement('span');
      measured.className = 'symbol';
      measured.textContent = el.textContent;
      measured.style.cssText = `position:absolute;visibility:hidden;font-size:${style.fontSize};font-variation-settings:${style.fontVariationSettings}`;
      document.body.append(measured);
      const range = document.createRange();
      range.selectNodeContents(measured);
      const width = range.getBoundingClientRect().width;
      const size = parseFloat(style.fontSize);
      measured.remove();
      if (width < size * 0.9 || width > size * 1.1) bad.push([el.textContent, width, size]);
    }
    specimens.forEach(el => el.remove());
    return bad;
  }, names);
  assert.deepEqual(invalid, [], 'Expected all icons to resolve to a single official ligature');
}

// Exercise the built site, including its real HTTP headers and popup handoff.
const site = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
let browser;
try {
  browser = await webkit.launch();
  await checkNativePaths(browser, origin);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(origin + '/#library');
  await page.locator('.nav-shell').waitFor();
  await checkRenderedSymbols(page, officialSymbols);

  async function navigate(destination, reduced) {
    const widths = await page.evaluate(async dest => {
      const nav = document.querySelector('.nav-shell');
      const samples = [nav.getBoundingClientRect().width];
      const started = performance.now();
      location.hash = dest;
      while (performance.now() - started < 950) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        samples.push(nav.getBoundingClientRect().width);
      }
      return samples;
    }, destination);
    const start = widths[0], end = widths.at(-1);
    assert.ok(Math.abs(end - start) > 50, 'Navigation reached a different width');
    const intermediate = widths.some(w => w > Math.min(start, end) + 1 && w < Math.max(start, end) - 1);
    assert.equal(intermediate, !reduced, destination + ' intermediate width');
    assert.equal(await page.locator('nav [aria-current=page]').getAttribute('href'), '#' + destination);
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'MAIN');
  }
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await navigate('playground', reduced);
    await navigate('library', reduced);
  }
  console.log('Passed: bidirectional navbar spring, reduced motion, active link and route focus.');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(origin + '/#playground');
  await page.locator('.artboard').waitFor();
  assert.equal(await page.locator('.empty-board-hint').count(), 0);
  // Verify empty initial drawing board.
  assert.equal(await page.locator('.layer-item').count(), 0);
  assert.equal(await page.locator('.state-option').count(), 1);
  const emptyOriginDelta = await page.evaluate(() => {
    const dot = document.querySelector('.origin-dot').getBoundingClientRect();
    const comp = document.querySelector('.artboard .composition-root').getBoundingClientRect();
    const dotX = dot.left + dot.width / 2;
    const dotY = dot.top + dot.height / 2;
    return {
      compDx: Math.abs(comp.left - dotX),
      compDy: Math.abs(comp.top - dotY),
    };
  });
  assert.ok(emptyOriginDelta.compDx <= 1 && emptyOriginDelta.compDy <= 1, `Expected centered empty origin, got ${JSON.stringify(emptyOriginDelta)}`);

  // Verify Phase 1 Batch 1 layout, Layer header Group/Ungroup controls (disabled when empty), state card alignment, and save status behavior.
  assert.equal(await page.locator('.layer-panel .panel-head button', { hasText: 'Add' }).count(), 0);
  assert.equal(await page.locator('.layer-panel .panel-head .panel-head-actions button').count(), 2);
  assert.equal(await page.locator('.layer-panel .panel-head .panel-head-actions button:disabled').count(), 2);
  const blankSaveStatus = await page.locator('.save-status').getAttribute('data-save-status');
  assert.equal(blankSaveStatus, 'unsaved');
  const orderCheck = await page.evaluate(() => {
    const kids = [...document.querySelector('.workbar-left').children];
    const nameIdx = kids.findIndex(el => el.classList.contains('file-name-btn'));
    const newIdx = kids.findIndex(el => el.classList.contains('workbar-new-btn'));
    const saveIdx = kids.findIndex(el => el.classList.contains('save-status'));
    return { nameIdx, newIdx, saveIdx };
  });
  assert.equal(orderCheck.saveIdx, orderCheck.nameIdx + 1);
  assert.equal(orderCheck.newIdx, orderCheck.saveIdx + 1);
  const centerDelta = await page.evaluate(() => {
    const shell = document.querySelector('.canvas-stage-shell').getBoundingClientRect();
    const toolbar = document.querySelector('.editor-floating-toolbar').getBoundingClientRect();
    return {
      workbarCenterCount: document.querySelector('.workbar-center')?.children.length ?? 0,
      delta: Math.abs((toolbar.left + toolbar.width / 2) - (shell.left + shell.width / 2)),
    };
  });
  assert.equal(centerDelta.workbarCenterCount, 0);
  assert.ok(centerDelta.delta <= 2, `Expected centered floating toolbar actions, got delta ${centerDelta.delta}`);

  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await page.getByRole('button', { name: 'Select shape Rounded square' }).click();
  // Verify Batch 2 editor-only shape entrance spring animates scale without mutating exported layer props.
  const shapeEntrance = await page.evaluate(async () => {
    const samples = [];
    const started = performance.now();
    while (performance.now() - started < 550) {
      const wrap = document.querySelector('.shape-insert-wrap');
      if (wrap) samples.push(getComputedStyle(wrap).transform);
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    return {
      samples,
      final: getComputedStyle(document.querySelector('.shape-insert-wrap')).transform,
      layerScale: document.querySelector('.canvas-layer').style.transform,
    };
  });
  assert.ok(shapeEntrance.samples.some(t => t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)'), 'Expected spring scale entrance frames on .shape-insert-wrap');
  assert.ok(shapeEntrance.final === 'none' || shapeEntrance.final === 'matrix(1, 0, 0, 1, 0, 0)', `Expected settled scale 1, got ${shapeEntrance.final}`);
  assert.ok(shapeEntrance.layerScale.includes('scale(1)'), 'Authored layer transform must remain scale(1)');
  // Selecting root and back must not replay entrance animation.
  await page.locator('.layer-panel .root-row').click();
  await page.locator('.layer-item[data-layer-kind=shape]').locator('.layer-row').click();
  const reselectTransform = await page.evaluate(() => getComputedStyle(document.querySelector('.shape-insert-wrap')).transform);
  assert.ok(reselectTransform === 'none' || reselectTransform === 'matrix(1, 0, 0, 1, 0, 0)');
  await page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  const shapeOriginDelta = await page.evaluate(() => {
    const dot = document.querySelector('.origin-dot').getBoundingClientRect();
    const layerRect = document.querySelector('.canvas-layer').getBoundingClientRect();
    return {
      dx: Math.abs((layerRect.left + layerRect.width / 2) - (dot.left + dot.width / 2)),
      dy: Math.abs((layerRect.top + layerRect.height / 2) - (dot.top + dot.height / 2)),
    };
  });
  assert.ok(shapeOriginDelta.dx <= 1 && shapeOriginDelta.dy <= 1, `Expected newly added shape at (0, 0), got ${JSON.stringify(shapeOriginDelta)}`);
  assert.equal(await page.locator('.layer-item').count(), 1);
  await page.getByLabel('Fill hex value').fill('#fffaf1');
  async function drag(target, dx, dy) {
    const { x, y, width, height } = await target.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 5 });
    await page.mouse.up();
  }
  const layer = page.locator('.artboard .canvas-layer.is-selected');
  const startTransform = await layer.evaluate(el => el.style.transform);
  await drag(layer, 45, -24);
  assert.notEqual(await layer.evaluate(el => el.style.transform), startTransform);
  const startWidth = await layer.evaluate(el => el.style.width);
  await drag(layer.locator('.handle-se'), 20, 20);
  assert.notEqual(await layer.evaluate(el => el.style.width), startWidth);
  // Verify Batch 2 Icon selection modal family specimens and independent Outline/Filled dropdown.
  await button('Icons').click();
  const iconsDialog = page.getByRole('dialog');
  await iconsDialog.waitFor();
  assert.equal(await iconsDialog.locator('.icons-family-preview').count(), 3);
  const roundedBtn = iconsDialog.getByRole('button', { name: 'Rounded family' });
  const sharpBtn = iconsDialog.getByRole('button', { name: 'Sharp family' });
  const fillSelect = iconsDialog.getByRole('combobox', { name: 'Fill style', exact: true });
  assert.equal(await fieldValue(fillSelect), 'outline');
  await roundedBtn.click();
  assert.equal(await roundedBtn.getAttribute('aria-pressed'), 'true');
  await chooseField(fillSelect, 'filled');
  assert.equal(await fieldValue(fillSelect), 'filled');
  assert.equal(await roundedBtn.getAttribute('aria-pressed'), 'true');
  await sharpBtn.click();
  assert.equal(await sharpBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(await fieldValue(fillSelect), 'filled');
  await page.keyboard.press('Escape');

  await button('Import SVG').click();
  await page.locator('textarea').fill('<svg viewBox="0 0 32 32" fill="teal" preserveAspectRatio="none"><title>Round mark</title><circle cx="16" cy="16" r="14"/></svg>');
  await button('Add SVG to canvas').click();
  assert.equal(await page.locator('.layer-item').count(), 2);

  // Build Hover & Selected states plus interactions from the blank board.
  await button('Add state').click();
  await page.locator('.layer-panel .root-row').click();
  await page.getByLabel('Rotation', { exact: true }).fill('30');
  await page.getByRole('tab', { name: 'Prototype' }).click();
  await page.locator('.state-inline-name-btn').click();
  await page.getByLabel('State name', { exact: true }).fill('Hover');
  await page.getByLabel('State name', { exact: true }).press('Enter');
  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await button('Add interaction').click();
  await chooseField(page.getByRole('combobox', { name: 'Interaction trigger', exact: true }).last(), 'while-hovering');
  await chooseField(page.getByRole('combobox', { name: 'Destination state', exact: true }).last(), { label: 'Hover' });

  await button('Hover').click();
  await button('Add state').click();
  await page.getByRole('tab', { name: 'Prototype' }).click();
  await page.locator('.state-inline-name-btn').click();
  await page.getByLabel('State name', { exact: true }).fill('Selected');
  await page.getByLabel('State name', { exact: true }).press('Enter');
  await page.getByRole('tab', { name: 'Design' }).click();
  await page.locator('.layer-panel .root-row').click();
  await page.getByLabel('Rotation', { exact: true }).fill('0');
  await page.locator('.layer-item[data-layer-kind=shape]').locator('.layer-row').click();
  await page.getByLabel('Fill hex value', { exact: true }).fill('#abcfab');

  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await button('Add interaction').click();
  await chooseField(page.getByRole('combobox', { name: 'Interaction trigger', exact: true }).last(), 'on-click');
  await chooseField(page.getByRole('combobox', { name: 'Destination state', exact: true }).last(), { label: 'Selected' });

  await page.getByRole('button', { name: /Edit Hover interactions/ }).click();
  await button('Add interaction').click();
  await chooseField(page.getByRole('combobox', { name: 'Interaction trigger', exact: true }).last(), 'on-click');
  await chooseField(page.getByRole('combobox', { name: 'Destination state', exact: true }).last(), { label: 'Selected' });

  await page.getByRole('button', { name: /Edit Selected interactions/ }).click();
  await button('Add interaction').click();
  await chooseField(page.getByRole('combobox', { name: 'Interaction trigger', exact: true }).last(), 'on-click');
  await chooseField(page.getByRole('combobox', { name: 'Destination state', exact: true }).last(), { label: 'Default' });

  // Add a 4th state to preserve test coverage for State 4 too, then verify browser reload restores everything!
  await button('Default').click();
  await button('Add state').click();
  assert.equal(await page.locator('.state-option').count(), 4);
  const dockMetrics = await page.evaluate(() => {
    const stateRect = document.querySelector('.state-option').getBoundingClientRect();
    const addRect = document.querySelector('.state-add-btn').getBoundingClientRect();
    const addIconRect = document.querySelector('.state-add-mini').getBoundingClientRect();
    const addLabelRect = document.querySelector('.state-add-btn > span:last-child').getBoundingClientRect();
    const delBtn = document.querySelectorAll('.state-delete-btn')[2];
    const delRect = delBtn.getBoundingClientRect();
    const glyphRect = delBtn.querySelector('[data-symbol="close"]').getBoundingClientRect();
    return {
      heightDiff: Math.abs(stateRect.height - addRect.height),
      plusAboveLabel: addIconRect.bottom <= addLabelRect.top + 1,
      dx: Math.abs((glyphRect.left + glyphRect.width / 2) - (delRect.left + delRect.width / 2)),
      dy: Math.abs((glyphRect.top + glyphRect.height / 2) - (delRect.top + delRect.height / 2)),
    };
  });
  assert.ok(dockMetrics.heightDiff <= 2, `Expected matching Add State height, diff=${dockMetrics.heightDiff}`);
  assert.ok(dockMetrics.plusAboveLabel, 'Expected plus slot above Add state label');
  assert.ok(dockMetrics.dx <= 1 && dockMetrics.dy <= 1, `Expected centered delete cross, dx=${dockMetrics.dx}, dy=${dockMetrics.dy}`);
  await page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  await page.reload();
  await page.locator('.artboard').waitFor();
  assert.equal(await page.locator('.layer-item').count(), 2);
  assert.equal(await page.locator('.state-option').count(), 4);

  await button('Preview').click();
  const editorCard = button('Interact with component preview');

  const readCard = target => target.evaluate(el => {
    const root = el.querySelector('.composition-root') ?? el.firstElementChild;
    const shape = root.querySelector('.shape-surface') ?? root.firstElementChild;
    return [root.style.transform, getComputedStyle(shape).backgroundColor, el.getAttribute('aria-pressed')];
  });
  async function waitSettled(card, rotationText, expectedBg) {
    const start = Date.now();
    while (Date.now() - start < 5000) {
      const snap = await readCard(card);
      if (snap[0].includes(rotationText) && snap[1] === expectedBg) return snap;
      await card.page().waitForTimeout(30);
    }
    return readCard(card);
  }
  async function cardStates(card) {
    await card.page().mouse.move(1, 1);
    const states = [await waitSettled(card, 'rotate(0deg)', 'rgb(255, 250, 241)')];
    await card.hover();
    states.push(await waitSettled(card, 'rotate(30deg)', 'rgb(255, 250, 241)'));
    await card.click();
    states.push(await waitSettled(card, 'rotate(0deg)', 'rgb(171, 207, 171)'));
    return states;
  }
  async function sampleRotationMotion(card) {
    return card.evaluate(async el => {
      const root = el.querySelector('.composition-root') ?? el.firstElementChild;
      const out = [];
      const started = performance.now();
      while (performance.now() - started < 550) {
        out.push(root.style.transform);
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      return out;
    });
  }
  const expected = await cardStates(editorCard);
  assert.match(expected[1][0], /rotate\(30deg\)/);
  assert.equal(expected[2][2], 'true');
  // Sample mid-flight rotation after returning to Default and moving away.
  await editorCard.click();
  await page.mouse.move(1, 1);
  await editorCard.locator(':scope > [style*="rotate(0deg)"]').waitFor({ state: 'attached' });
  const hoverMotionPromise = sampleRotationMotion(editorCard);
  await editorCard.hover();
  const editorAngles = (await hoverMotionPromise)
    .map(t => Number(t.match(/rotate\((-?[\d.]+)deg\)/)?.[1] ?? NaN))
    .filter(Number.isFinite);
  assert.ok(editorAngles.some(a => a > 1 && a < 29.5), 'Expected intermediate spring hover frames in editor preview');
  await button('Export code').click();
  const shown = await page.locator('.export-code-box code').textContent();
  const download = page.waitForEvent('download');
  await button('Download .tsx').click();
  assert.equal(await readFile(await (await download).path(), 'utf8'), shown);
  const zip = page.waitForEvent('download');
  await button('Download ZIP').click();
  assert.equal((await zip).suggestedFilename(), 'Untitled-starter.zip');

  // Capture the clipboard payload without changing the developer's OS clipboard.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async text => { window.copiedForTest = text; } },
  }));
  await button('Copy TSX').click();
  assert.equal(await page.evaluate(() => window.copiedForTest), shown);
  async function openPreview() {
    const next = context.waitForEvent('page');
    await button('Preview in New Tab').click();
    const tab = await next;
    await tab.waitForLoadState();
    return tab;
  }
  const tab = await openPreview();
  const card = tab.getByRole('button', { name: 'Untitled' });
  await card.waitFor();
  assert.equal(await tab.locator('nav, iframe').count(), 0);
  assert.equal(await tab.locator('svg[preserveAspectRatio=none] g[fill=teal] circle').count(), 1);
  assert.equal(await tab.locator('svg title').textContent(), 'Round mark');
  assert.deepEqual(await cardStates(card), expected);
  // cardStates ended on Selected; click back to Default, unhover, sample live spring, then click back to Selected for keyboard Space test.
  await card.click();
  await card.page().mouse.move(1, 1);
  await card.locator(':scope > [style*="rotate(0deg)"]').waitFor({ state: 'attached' });
  const tabHoverPromise = sampleRotationMotion(card);
  await card.hover();
  const tabAngles = (await tabHoverPromise)
    .map(t => Number(t.match(/rotate\((-?[\d.]+)deg\)/)?.[1] ?? NaN))
    .filter(Number.isFinite);
  assert.ok(tabAngles.some(a => a > 1 && a < 29.5), 'Expected intermediate spring hover frames in standalone preview');
  await card.click();
  assert.equal(await card.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await tab.evaluate(() => {
    function accessible(read) {
      try { read(); return true; } catch { return false; }
    }
    return [window.origin, window.opener, window.top === window, accessible(() => localStorage.length),
      accessible(() => document.cookie)];
  }), ['null', null, true, false, false]);
  await tab.setViewportSize({ width: 375, height: 667 });
  assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await card.focus();
  await card.press('Space');
  assert.equal(await card.getAttribute('aria-pressed'), 'false');
  await tab.close();
  console.log('Passed: edited layers and states, clipboard payload, downloads, live TSX, interaction parity, isolation and mobile preview.');

  // Substitute known local fixtures at the port in the test editor only.
  async function launchFixture(code) {
    await page.evaluate(code => {
      const send = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = function (data, ...rest) {
        if (typeof data?.code === 'string') {
          MessagePort.prototype.postMessage = send;
          return send.call(this, { componentName: 'Sample', code });
        }
        return send.call(this, data, ...rest);
      };
    }, code);
    return openPreview();
  }
  const pair = await launchFixture(shown + '\nexport function Sample(){ return <><Untitled/><Untitled/></>; }');
  const instances = pair.getByRole('button', { name: 'Untitled' });
  await instances.first().click();
  assert.equal(await instances.first().getAttribute('aria-pressed'), 'true');
  assert.equal(await instances.last().getAttribute('aria-pressed'), 'false');
  await pair.close();
  for (const [code, message] of [
    ['export function Sample( {', 'Component compilation failed'],
    ['export function Sample() { throw new Error("Fixture render failed"); }', 'Fixture render failed'],
  ]) {
    const failure = await launchFixture(code);
    await failure.getByRole('alert').filter({ hasText: message }).waitFor();
    await failure.close();
  }
  const response = await fetch(origin + '/export-preview.html');
  assert.match(response.headers.get('Content-Security-Policy'), /sandbox allow-scripts;/);
  const html = await response.text();
  await context.route('**/export-preview.html*', route => route.fulfill({ contentType: 'text/html', body: html }));
  const unsafe = await openPreview();
  await unsafe.getByRole('alert').filter({ hasText: 'required HTTP sandbox header' }).waitFor();
  assert.equal(await unsafe.locator('button').count(), 0);
  await unsafe.close();
  await context.unroute('**/export-preview.html*');
  await page.setViewportSize({ width: 375, height: 667 });
  await button('Preview in New Tab').waitFor();
  await page.keyboard.press('Escape');
  const mobileOverflow = await page.evaluate(() => {
    const bar = document.querySelector('.workbar');
    const strip = document.querySelector('.state-strip');
    return Math.max(
      document.documentElement.scrollWidth - window.innerWidth,
      bar.scrollWidth - bar.clientWidth,
      strip.scrollWidth - strip.clientWidth,
    );
  });
  assert.ok(mobileOverflow <= 0, `Expected zero mobile horizontal overflow on Playground, got ${mobileOverflow}px`);

  // Verify Saved Components persistence (Exported badge, New blank board reset, Reopen saved component).
  await page.setViewportSize({ width: 1280, height: 900 });
  await button('Design').click();
  await page.getByRole('button', { name: 'My Files', exact: true }).click();
  const savedDialog = page.getByRole('region', { name: 'My Files' });
  await savedDialog.locator('[title="Exported TSX"]').waitFor();
  await savedDialog.getByRole('button', { name: 'New blank board' }).click();
  assert.equal(await page.locator('.layer-item').count(), 0);
  assert.equal(await page.locator('.state-option').count(), 1);
  await page.getByRole('button', { name: 'My Files', exact: true }).click();
  await savedDialog.getByRole('button', { name: 'Open Untitled' }).click();
  assert.equal(await page.locator('.layer-item').count(), 2);
  assert.equal(await page.locator('.state-option').count(), 4);

  // Verify storage error save-status path when localStorage.setItem fails.
  await page.evaluate(() => {
    window.__origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
  });
  await page.getByRole('button', { name: /File name:/ }).click();
  await page.getByLabel('Component file name').fill('OverflowTest');
  await page.getByLabel('Component file name').press('Enter');
  await page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'error');
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__origSetItem;
  });
  await page.getByRole('button', { name: /File name:/ }).click();
  await page.getByLabel('Component file name').fill('Very Long Component Studio Name');
  await page.getByLabel('Component file name').press('Enter');
  await page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  const longTitleCenterDelta = await page.evaluate(() => {
    const shell = document.querySelector('.canvas-stage-shell').getBoundingClientRect();
    const toolbar = document.querySelector('.editor-floating-toolbar').getBoundingClientRect();
    return Math.abs((toolbar.left + toolbar.width / 2) - (shell.left + shell.width / 2));
  });
  assert.ok(longTitleCenterDelta <= 2, `Expected centered floating toolbar independent of title width, got ${longTitleCenterDelta}`);
  await page.getByRole('button', { name: /File name:/ }).click();
  await page.getByLabel('Component file name').fill('Untitled');
  await page.getByLabel('Component file name').press('Enter');
  await page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');

  // Verify Root offset indicator and Center Root action when inspecting a child layer.
  await page.locator('.layer-panel .root-row').click();
  await page.getByLabel('Y', { exact: true }).fill('80');
  await page.locator('.layer-item[data-layer-kind=shape]').locator('.layer-row').click();
  assert.match(await page.locator('.coord-pill').textContent(), /\(Root 0, 80\)/);
  await button('Center Root').click();
  assert.doesNotMatch(await page.locator('.coord-pill').textContent(), /Root/);

  // Verify secondary state keyboard delete and clean removal.
  await button('Add state').click();
  assert.equal(await page.locator('.state-option').count(), 5);
  await page.locator('.state-delete-btn').last().focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.state-option').count(), 4);

  // Verify Prototype triggers, delays, curve/spring editors, and Anime.js / CSS engines end-to-end.
  await page.locator('.layer-panel .root-row').click();
  await button('State 4').click();
  await page.getByLabel('Rotation', { exact: true }).fill('-15');
  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await button('Add interaction').click();
  await chooseField(page.getByRole('combobox', { name: 'Interaction trigger', exact: true }).last(), 'key-gamepad');
  await button('Capture key or gamepad button').last().click();
  await page.keyboard.press('k');
  await chooseField(page.getByRole('combobox', { name: 'Destination state', exact: true }).last(), { label: 'State 4' });
  await chooseField(page.getByRole('combobox', { name: 'Transition easing', exact: true }).last(), 'custom-bezier');
  await page.locator('.bezier-tuple-input').last().waitFor();
  await chooseField(page.getByRole('combobox', { name: 'Transition easing', exact: true }).last(), 'custom-spring');
  await page.getByRole('spinbutton', { name: 'Spring stiffness', exact: true }).last().fill('240');
  await page.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).last().fill('30');
  await button('Preview').click();
  await page.keyboard.press('k');
  await editorCard.locator(':scope > [style*="rotate(-15deg)"]').waitFor({ state: 'attached' });

  await button('Design').click();
  // The Design toggle has its own symbol, distinct from the Pen tool.
  const designGlyph = button('Design').locator('.symbol');
  assert.equal(await designGlyph.getAttribute('data-symbol'), 'design_services');
  assert.equal(await designGlyph.textContent(), 'design_services');

  const protoTrigger = page.getByRole('button', { name: 'Physics animation library', exact: true });
  await protoTrigger.waitFor();
  assert.equal(await page.locator('.engine-pills').count(), 0);
  const protoLogoBox = await protoTrigger.locator('[data-tech-id]').boundingBox();
  assert.ok(protoLogoBox && protoLogoBox.width >= 28 && protoLogoBox.width <= 32, `Expected 28-32px logo, got ${protoLogoBox?.width}`);

  await protoTrigger.click();
  const protoListbox = page.getByRole('listbox', { name: 'Physics animation library' });
  await protoListbox.waitFor();
  assert.deepEqual(
    await protoListbox.locator('[data-engine-option]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-engine-option'))),
    ['framer-motion', 'animejs', 'css'],
  );
  for (const unsupported of ['GSAP', 'Lottie', 'Three.js', 'Angular']) {
    assert.equal(await protoListbox.getByText(unsupported).count(), 0);
  }
  // Keyboard selection in AnimationEngineSelector switches to Anime.js, closes menu & restores focus.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await protoListbox.waitFor({ state: 'hidden' });
  assert.match(await protoTrigger.textContent(), /Anime\.js/);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Physics animation library');

  // Verify animeJsIcon.svg polarity across Light ('light': white circle + black 'a') & Dark ('dark': black circle + white 'a') with fixed #EB5049.
  const animeLightColors = await protoTrigger.locator('[data-tech-id="animejs"]').evaluate(el => {
    const circle = el.querySelector('circle');
    const paths = [...el.querySelectorAll('path')];
    return {
      variant: el.getAttribute('data-tech-variant'),
      circle: circle?.getAttribute('fill'),
      letter: paths[0]?.getAttribute('fill'),
      accent: paths[1]?.getAttribute('fill'),
    };
  });
  assert.deepEqual(animeLightColors, { variant: 'light', circle: '#FFFFFF', letter: '#000000', accent: '#EB5049' });

  await button('Personalize theme').click();
  await button('Dark theme').click();
  await page.keyboard.press('Escape');
  const animeDarkColors = await protoTrigger.locator('[data-tech-id="animejs"]').evaluate(el => {
    const circle = el.querySelector('circle');
    const paths = [...el.querySelectorAll('path')];
    return {
      variant: el.getAttribute('data-tech-variant'),
      circle: circle?.getAttribute('fill'),
      letter: paths[0]?.getAttribute('fill'),
      accent: paths[1]?.getAttribute('fill'),
    };
  });
  assert.deepEqual(animeDarkColors, { variant: 'dark', circle: '#000000', letter: '#FFFFFF', accent: '#EB5049' });

  await button('Personalize theme').click();
  await button('Light theme').click();
  await page.keyboard.press('Escape');

  await button('Export code').click();
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.locator('[data-tech-id="react"] svg').count(), 2);
  assert.equal(await dialog.locator('[data-tech-id="typescript"] svg').count(), 1);
  assert.equal(await dialog.locator('[data-tech-id="animejs"] svg').count(), 1);
  const exportTrigger = dialog.getByRole('button', { name: 'Export animation engine', exact: true });
  await exportTrigger.waitFor();
  const exportLogoBox = await exportTrigger.locator('[data-tech-id]').boundingBox();
  assert.ok(exportLogoBox && exportLogoBox.width >= 28 && exportLogoBox.width <= 32, `Expected 28-32px compact logo, got ${exportLogoBox?.width}`);

  // Rapid dropdown toggle & Escape while ExportModal stays open.
  await exportTrigger.click();
  const exportListbox = dialog.getByRole('listbox', { name: 'Export animation engine' });
  await exportListbox.waitFor();
  await page.keyboard.press('Escape');
  await exportListbox.waitFor({ state: 'hidden' });
  await dialog.waitFor();

  const animeCode = await dialog.locator('.export-code-box code').textContent();
  assert.ok(animeCode.includes("from 'animejs'"), 'Expected Anime.js import when engine=animejs');
  const animeTab = await openPreview();
  await animeTab.bringToFront();
  const animeCard = animeTab.getByRole('button', { name: 'Untitled' });
  await animeCard.waitFor();
  await animeTab.mouse.move(1, 1);
  await animeTab.locator('main').click({ position: { x: 4, y: 4 } });
  await animeTab.waitForTimeout(80);
  await animeTab.keyboard.press('k');
  await animeTab.waitForFunction(() => {
    const spans = [...document.querySelectorAll('button span')];
    return spans.some(s => {
      const m = s.style.transform.match(/rotate\((-?[\d.]+)deg\)/);
      return m && Math.abs(Number(m[1]) + 15) < 0.1;
    });
  });
  await animeTab.close();

  await exportTrigger.click();
  await exportListbox.locator('[data-engine-option="css"]').click();
  const cssCode = await dialog.locator('.export-code-box code').textContent();
  assert.ok(!cssCode.includes('framer-motion') && !cssCode.includes('animejs'), 'Expected zero-dep CSS export');
  await page.keyboard.press('Escape');
  assert.match(await protoTrigger.textContent(), /^CSS/);

  // Verify Batch 3 + Batch 5.1: seamless translucent capsule mobile nav inside topbar, natural-height spring & rapid reversal, sticky header & reduced motion.
  await page.setViewportSize({ width: 375, height: 667 });
  const collapsedTopbarHeight = await page.locator('.topbar').evaluate(el => el.getBoundingClientRect().height);
  const hamburgerFrames = await page.evaluate(async () => {
    const btn = document.querySelector('.mobile-menu');
    btn.click();
    const samples = [];
    const started = performance.now();
    while (performance.now() - started < 550) {
      const top = document.querySelector('.hamburger-line-top');
      const mid = document.querySelector('.hamburger-line-mid');
      const bar = document.querySelector('.topbar');
      samples.push({
        topTransform: getComputedStyle(top).transform,
        midOpacity: Number(getComputedStyle(mid).opacity),
        topbarHeight: Math.round(bar.getBoundingClientRect().height),
      });
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    return samples;
  });
  assert.ok(hamburgerFrames.some(f => f.midOpacity > 0.05 && f.midOpacity < 0.95), 'Expected continuous hamburger spring opacity transition');
  assert.ok(hamburgerFrames.at(-1).midOpacity < 0.05, 'Expected middle hamburger bar hidden when open');
  assert.ok(hamburgerFrames.at(-1).topTransform !== 'none', 'Expected rotated top bar when open');
  assert.ok(
    hamburgerFrames.at(-1).topbarHeight > collapsedTopbarHeight + 80,
    `Expected topbar to expand naturally around mobile nav drawer, got ${JSON.stringify(hamburgerFrames.map(f => f.topbarHeight))}`,
  );

  const mobileNavMetrics = await page.evaluate(() => {
    const topbar = document.querySelector('.topbar');
    const drawer = document.querySelector('.mobile-nav-drawer');
    const links = [...document.querySelectorAll('nav.mobile-nav .nav-link')];
    const topbarStyle = getComputedStyle(topbar);
    const drawerStyle = getComputedStyle(drawer);
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      insideTopbar: topbar.contains(drawer),
      topbarBackdrop: topbarStyle.backdropFilter || topbarStyle.webkitBackdropFilter || '',
      drawerBg: drawerStyle.backgroundColor,
      drawerBorderTop: drawerStyle.borderTopWidth,
      mobileFabCount: document.querySelectorAll('.personalize-fab').length,
      styles: links.map(a => {
        const s = getComputedStyle(a);
        const r = a.getBoundingClientRect();
        return {
          text: a.querySelector('.nav-link-content > span:last-child')?.textContent.trim() ?? '',
          borderTop: s.borderTopWidth,
          radius: parseFloat(s.borderTopLeftRadius),
          height: Math.round(r.height),
          current: a.getAttribute('aria-current'),
        };
      }),
    };
  });
  assert.ok(mobileNavMetrics.overflow <= 0, `Expected zero mobile overflow with nav open, got ${mobileNavMetrics.overflow}px`);
  assert.equal(mobileNavMetrics.insideTopbar, true, 'Expected mobile nav drawer inside .topbar shell with no separate surface');
  assert.ok(mobileNavMetrics.topbarBackdrop.includes('blur'), `Expected translucent blur on expanded mobile .topbar, got ${mobileNavMetrics.topbarBackdrop}`);
  assert.equal(mobileNavMetrics.drawerBorderTop, '0px');
  assert.equal(mobileNavMetrics.mobileFabCount, 0, 'Expected floating bottom-left Personalize FAB removed on mobile');
  assert.ok(mobileNavMetrics.styles.some(s => s.text === 'Personalize'), 'Expected Personalize capsule inside mobile nav');
  assert.ok(
    mobileNavMetrics.styles.every(s => s.borderTop === '1px' && s.radius >= s.height / 2 - 2),
    `Expected full capsule pills on mobile nav: ${JSON.stringify(mobileNavMetrics.styles)}`,
  );
  assert.equal(mobileNavMetrics.styles.find(s => s.current === 'page')?.text.includes('Playground'), true);

  // Rapid reversal mid-close re-opens smoothly without snapping; closing returns to resting height.
  await button('Close navigation').click();
  await page.waitForTimeout(45);
  await button('Open navigation').click();
  await page.locator('.mobile-nav-drawer').waitFor();
  await button('Close navigation').click();
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.hamburger-line-mid')).opacity) > 0.98);
  await page.locator('.mobile-nav-drawer').waitFor({ state: 'detached' });

  // Open nav cleanly, navigate to Library, check sticky header blur & zero mobile overflow.
  await button('Open navigation').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Component Library' }).click();
  await page.locator('.library-page').waitFor();
  const libraryOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(libraryOverflow <= 0, `Expected zero mobile overflow on Library, got ${libraryOverflow}px`);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.topbar')).transform === 'none');
  const stickyMetrics = await page.evaluate(async () => {
    window.scrollTo(0, 420);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const bar = document.querySelector('.topbar');
    const s = getComputedStyle(bar);
    const backdrop = s.backdropFilter || s.webkitBackdropFilter || '';
    return {
      pos: s.position,
      top: Math.round(bar.getBoundingClientRect().top),
      bg: s.backgroundColor,
      backdrop,
      scrollY: window.scrollY,
    };
  });
  assert.equal(stickyMetrics.pos, 'sticky');
  assert.equal(stickyMetrics.top, 0);
  assert.ok(stickyMetrics.scrollY > 100);
  assert.ok(stickyMetrics.backdrop.includes('blur'), `Expected backdrop blur on sticky header, got ${stickyMetrics.backdrop}`);

  // Verify reduced-motion mode makes hamburger toggle and shape insertion instantaneous.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 375, height: 667 });
  const reducedHamburger = await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(resolve));
    document.querySelector('.mobile-menu').click();
    const midOps = [];
    for (let i = 0; i < 8; i++) {
      midOps.push(Number(getComputedStyle(document.querySelector('.hamburger-line-mid')).opacity));
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    return midOps;
  });
  assert.ok(!reducedHamburger.some(o => o > 0.05 && o < 0.95), `Expected instant toggle under reduced motion, got ${JSON.stringify(reducedHamburger)}`);
  assert.equal(reducedHamburger.at(-1), 0);
  await page.getByRole('navigation').getByRole('link', { name: 'Playground' }).click();
  await page.locator('.artboard').waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await button('New component').click();
  await button('Add shape').click();
  await page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await page.getByRole('button', { name: 'Select shape Rectangle' }).click();
  const reducedShapeTransform = await page.evaluate(() => getComputedStyle(document.querySelector('.shape-insert-wrap')).transform);
  assert.ok(reducedShapeTransform === 'none' || reducedShapeTransform === 'matrix(1, 0, 0, 1, 0, 0)', `Expected no entrance scale under reduced motion, got ${reducedShapeTransform}`);
  console.log('Passed: Prototype triggers/delays, Curve/Spring editors, Anime.js & CSS exports, standalone parity, header & mobile nav.');

  // Verify Batch 5: CAC Personalize — lazy chunking, pre-init, seasonal modes, spectrum picker, CRUD, mobile clearance & export isolation.
  const pCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await pCtx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  // Fix calendar month to Dec 10, 2026 before preinit runs so first-visit season resolves deterministically to Winter.
  await pCtx.addInitScript(() => {
    const fixedTime = new Date(2026, 11, 10, 12, 0, 0).getTime();
    const NativeDate = Date;
    window.__cacFakeNow = fixedTime;
    class MockDate extends NativeDate {
      constructor(...args) {
        super(...(args.length === 0 ? [window.__cacFakeNow] : args));
      }
      static now() {
        return window.__cacFakeNow;
      }
    }
    window.Date = MockDate;
  });

  const pPage = await pCtx.newPage();
  const requestedUrls = [];
  pPage.on('request', req => requestedUrls.push(req.url()));
  const pButton = name => pPage.getByRole('button', { name, exact: true });

  await pPage.goto(origin + '/#playground');
  await pPage.locator('.artboard').waitFor();

  // First visit: System + Auto(Winter), preinit applied immediately without fetching @material/material-color-utilities.
  assert.equal(await pPage.evaluate(() => document.documentElement.dataset.palette), 'winter');
  assert.ok(!requestedUrls.some(u => u.includes('material-color-utilities')), 'Expected no lazy color-utilities load on initial render');

  // Switch built-in palette & appearance and confirm persistence across reload (still zero lazy chunk load!).
  await pButton('Personalize theme').click();
  for (const [label, palette] of [['Autumn', 'autumn'], ['Winter', 'winter'], ['Spring', 'spring'], ['Summer', 'summer'], ['Blossom', 'blossom'], ['Midnight', 'midnight']]) {
    await pPage.getByRole('button', { name: label, exact: true }).click();
    await pPage.waitForFunction(id => document.documentElement.dataset.palette === id, palette);
    await checkRenderedSymbols(pPage);
  }
  await pPage.getByRole('button', { name: 'Light theme' }).click();
  await checkRenderedSymbols(pPage);
  await pPage.getByRole('button', { name: 'Midnight' }).click();
  await pPage.getByRole('button', { name: 'Dark theme' }).click();
  await checkRenderedSymbols(pPage);
  await pPage.keyboard.press('Escape');
  await pPage.reload();
  await pPage.locator('.artboard').waitFor();
  assert.equal(await pPage.evaluate(() => document.documentElement.dataset.palette), 'midnight');
  assert.equal(await pPage.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.ok(!requestedUrls.some(u => u.includes('material-color-utilities')), 'Expected no lazy load for persisted built-in theme');

  // Re-enable Auto (Season) and simulate month change to March (Spring) triggered by focus reevaluation.
  await pButton('Personalize theme').click();
  await pPage.getByRole('button', { name: /Auto \(Season\)/ }).click();
  assert.equal(await pPage.evaluate(() => document.documentElement.dataset.palette), 'winter');
  await pPage.evaluate(() => {
    window.__cacFakeNow = new Date(2026, 2, 15, 12, 0, 0).getTime();
    window.dispatchEvent(new Event('focus'));
  });
  await pPage.waitForFunction(() => document.documentElement.dataset.palette === 'spring');

  // Corrupt storage resilience check cleanly resets back to seasonal Auto without breaking.
  await pPage.evaluate(() => localStorage.setItem('cac.personalize.v1', '{broken-json'));
  await pPage.reload();
  await pPage.locator('.artboard').waitFor();
  assert.equal(await pPage.evaluate(() => document.documentElement.dataset.palette), 'winter');

  // Create artwork shape & capture its surface color + exported code before theming.
  await pButton('New component').click();
  await pButton('Add shape').click();
  await pPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await pPage.getByRole('button', { name: 'Select shape Rectangle' }).click();
  await pPage.locator('.shape-surface').first().waitFor();
  await pPage.locator('.artboard').click({ position: { x: 42, y: 60 } });
  const projectBoardColor = pPage.getByLabel('Board background hex value', { exact: true });
  await projectBoardColor.fill('#aab7c9');
  await projectBoardColor.press('Enter');
  await pPage.locator('.layer-item[data-layer-kind="shape"] .layer-row').click();
  const baselineShapeFill = await pPage.evaluate(() => getComputedStyle(document.querySelector('.shape-surface')).backgroundColor);
  const baselineArtboardBg = await pPage.evaluate(() => getComputedStyle(document.querySelector('.artboard')).backgroundColor);
  assert.equal(baselineArtboardBg, 'rgb(170, 183, 201)');
  await pButton('Export code').click();
  const baselineTsx = await pPage.getByRole('dialog').locator('.export-code-box code').textContent();
  await pPage.keyboard.press('Escape');

  // Open custom theme creator -> triggers lazy load of @material/material-color-utilities chunk, live draft preview, Cancel discard.
  await pButton('Personalize theme').click();
  await pButton('Create custom theme').click();
  await pPage.locator('.spectrum-sv').waitFor();
  await pPage.waitForFunction(() => document.documentElement.dataset.palette === 'custom-draft');
  assert.ok(requestedUrls.some(u => u.includes('material-color-utilities')), 'Expected lazy color-utilities chunk fetch when opening custom creator');

  const beforeDraftPrimary = await pPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim());
  const svBox = await pPage.locator('.spectrum-sv').boundingBox();
  await pPage.mouse.move(svBox.x + svBox.width * 0.8, svBox.y + svBox.height * 0.25);
  await pPage.mouse.down();
  await pPage.mouse.move(svBox.x + svBox.width * 0.65, svBox.y + svBox.height * 0.35);
  await pPage.mouse.up();
  const hueBox = await pPage.locator('.spectrum-hue').boundingBox();
  await pPage.mouse.move(hueBox.x + hueBox.width * 0.55, hueBox.y + hueBox.height / 2);
  await pPage.mouse.down();
  await pPage.mouse.up();

  await pPage.locator('.spectrum-sv').focus();
  await pPage.keyboard.press('ArrowLeft');

  const hexInput = pPage.getByLabel('Primary seed hex value');
  await hexInput.fill('zzzzzz');
  await hexInput.blur();
  assert.match(await hexInput.inputValue(), /^#[0-9a-f]{6}$/);
  await hexInput.fill('#0f766e');
  await hexInput.press('Enter');
  await pPage.waitForFunction(() => {
    const p = getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim();
    return p.length > 0 && document.documentElement.dataset.palette === 'custom-draft';
  });
  const tealDraftPrimary = await pPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim());
  assert.notEqual(tealDraftPrimary, beforeDraftPrimary);

  // Cancel discards draft and restores previous Winter preset without polluting storage.
  await pButton('Cancel').click();
  await pPage.waitForFunction(() => document.documentElement.dataset.palette === 'winter');

  // Re-open New, create and Apply 'Ocean Teal', confirm reload persistence WITHOUT loading color-utilities again.
  await pButton('Create custom theme').click();
  await pPage.getByLabel('Theme name').fill('Ocean Teal');
  await pPage.getByLabel('Primary seed hex value').fill('#0e7490');
  await pPage.getByLabel('Primary seed hex value').press('Enter');
  await pPage.waitForTimeout(120);
  await pButton('Apply').click();
  await pPage.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
  await pPage.keyboard.press('Escape');

  const reloadUrls = [];
  pPage.on('request', req => reloadUrls.push(req.url()));
  await pPage.reload();
  await pPage.locator('.artboard').waitFor();
  assert.ok(await pPage.evaluate(() => document.documentElement.dataset.palette.startsWith('custom:')));
  await checkRenderedSymbols(pPage);
  assert.ok(!reloadUrls.some(u => u.includes('material-color-utilities')), 'Expected persisted custom theme reload with zero lazy chunk fetch');

  // A project board override, shape fill, and the TSX export remain isolated under custom theme + dark appearance.
  await pButton('Personalize theme').click();
  await pButton('Dark theme').click();
  await pPage.keyboard.press('Escape');
  assert.equal(await pPage.evaluate(() => getComputedStyle(document.querySelector('.shape-surface')).backgroundColor), baselineShapeFill);
  assert.equal(await pPage.evaluate(() => getComputedStyle(document.querySelector('.artboard')).backgroundColor), baselineArtboardBg);
  await pButton('Export code').click();
  const themedTsx = await pPage.getByRole('dialog').locator('.export-code-box code').textContent();
  assert.equal(themedTsx, baselineTsx, 'Expected exported code byte-for-byte identical across personalization changes');
  await pPage.keyboard.press('Escape');

  // Edit & Delete active custom theme -> falls back gracefully to Auto (Season) + Reset Personalization.
  await pButton('Personalize theme').click();
  await pButton('Edit Ocean Teal').click();
  await pPage.getByLabel('Theme name').fill('Ocean Teal v2');
  await pButton('Apply').click();
  await pButton('Ocean Teal v2').waitFor();
  await pButton('Delete Ocean Teal v2').click();
  assert.equal(await pPage.evaluate(() => document.documentElement.dataset.palette), 'winter');
  await pButton('Reset Personalization').click();
  assert.equal(await pPage.evaluate(() => JSON.parse(localStorage.getItem('cac.personalize.v1')).appearance), 'system');

  // Verify FAB dot removed, all Personalize icons render crisply, and .personalize-foot spans full panel width.
  const panelUiAudit = await pPage.evaluate(async () => {
    await document.fonts.ready;
    const panel = document.querySelector('.personalize-panel');
    const foot = document.querySelector('.personalize-foot');
    const fabSym = document.querySelector('.personalize-fab .symbol');
    const fabSymRect = fabSym.getBoundingClientRect();
    const fabFs = parseFloat(getComputedStyle(fabSym).fontSize);
    const panelGlyphs = [...panel.querySelectorAll('.symbol[data-symbol]')];
    return {
      dotCount: document.querySelectorAll('.personalize-fab-dot').length,
      panelSymbolCount: panel.querySelectorAll('.symbol').length,
      panelGlyphCount: panelGlyphs.length,
      fabSymWidthOk: fabSymRect.width <= fabFs * 1.35,
      footWidthDiff: Math.abs(foot.getBoundingClientRect().width - panel.clientWidth),
    };
  });
  assert.equal(panelUiAudit.dotCount, 0);
  assert.equal(panelUiAudit.panelSymbolCount, panelUiAudit.panelGlyphCount);
  assert.ok(panelUiAudit.panelGlyphCount >= 6);
  assert.equal(panelUiAudit.fabSymWidthOk, true, `Expected single square ligature for palette FAB: ${JSON.stringify(panelUiAudit)}`);
  assert.ok(panelUiAudit.footWidthDiff <= 2, `Expected full-width personalize-foot: ${JSON.stringify(panelUiAudit)}`);

  // Mobile viewport check (375x667): attached translucent bottom sheet from mobile menu Personalize capsule + hidden mobile FAB.
  await pButton('Close personalization panel').click();
  await pPage.locator('.personalize-panel').waitFor({ state: 'detached' });
  await pPage.setViewportSize({ width: 375, height: 667 });
  await pPage.locator('.personalize-fab').waitFor({ state: 'detached' });
  await pPage.locator('.mobile-menu').click();
  await pPage.locator('nav.mobile-nav .nav-personalize').click();
  await pPage.locator('.personalize-panel.is-sheet').waitFor();
  await pPage.locator('.mobile-nav-drawer').waitFor({ state: 'detached' });
  const mobilePersonalize = await pPage.evaluate(() => {
    const panelEl = document.querySelector('.personalize-panel.is-sheet');
    const panel = panelEl.getBoundingClientRect();
    const handle = document.querySelector('.personalize-sheet-handle');
    const s = getComputedStyle(panelEl);
    const backdrop = s.backdropFilter || s.webkitBackdropFilter || '';
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      left: Math.round(panel.left),
      right: Math.round(panel.right),
      top: Math.round(panel.top),
      bottom: Math.round(panel.bottom),
      width: Math.round(panel.width),
      vw: window.innerWidth,
      vh: window.innerHeight,
      hasHandle: Boolean(handle),
      backdrop,
      fabCount: document.querySelectorAll('.personalize-fab').length,
    };
  });
  assert.ok(mobilePersonalize.overflow <= 0, `Mobile overflow with Personalize sheet open: ${mobilePersonalize.overflow}`);
  assert.equal(mobilePersonalize.fabCount, 0);
  assert.equal(mobilePersonalize.hasHandle, true);
  assert.ok(mobilePersonalize.backdrop.includes('blur'), `Expected translucent blur on mobile sheet: ${mobilePersonalize.backdrop}`);
  assert.equal(mobilePersonalize.left, 0);
  assert.equal(mobilePersonalize.width, mobilePersonalize.vw);
  assert.ok(mobilePersonalize.top >= 0 && Math.abs(mobilePersonalize.bottom - mobilePersonalize.vh) <= 2);

  // Scrim outside-tap and Escape dismiss mobile bottom sheet cleanly.
  await pPage.locator('.personalize-sheet-scrim').click({ position: { x: 24, y: 24 } });
  await pPage.locator('.personalize-panel').waitFor({ state: 'detached' });
  await pPage.locator('.mobile-menu').click();
  await pPage.locator('nav.mobile-nav .nav-personalize').click();
  await pPage.locator('.personalize-panel.is-sheet').waitFor();
  await pPage.keyboard.press('Escape');
  await pPage.locator('.personalize-panel').waitFor({ state: 'detached' });
  assert.equal(
    await pPage.evaluate(() => document.activeElement?.classList.contains('mobile-menu')),
    true,
    'Expected Escape dismissal of mobile Personalize sheet to restore focus to menu button',
  );
  await pPage.setViewportSize({ width: 1280, height: 900 });
  await pPage.locator('.personalize-fab').waitFor();

  // Blocked localStorage check in an isolated context must still boot without pageerror.
  const restrictedCtx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  await restrictedCtx.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked storage', 'SecurityError');
      },
    });
  });
  const rPage = await restrictedCtx.newPage();
  const rErrors = [];
  rPage.on('pageerror', err => rErrors.push(err.message));
  await rPage.goto(origin + '/#library');
  await rPage.locator('.personalize-fab').waitFor();
  assert.deepEqual(rErrors, [], `Expected zero errors when localStorage is blocked: ${JSON.stringify(rErrors)}`);

  await restrictedCtx.close();
  await pCtx.close();
  console.log('Passed: Batch 5 CAC Personalize E2E (lazy chunk, preinit, seasons, spectrum, CRUD, mobile, storage isolation).');

  // Verify Phase 2 Batch 1: Shape Selection Modal, expanded geometric shapes, Inspector, Preview, persistence & exports.
  const sCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await sCtx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const sPage = await sCtx.newPage();
  const sButton = name => sPage.getByRole('button', { name, exact: true });
  await sPage.goto(origin + '/#playground');
  await sPage.locator('.artboard').waitFor();

  // Clicking Add shape opens the shape flyout; choosing "All 27 shapes..." opens ShapeModal.
  await sButton('Add shape').click();
  await sPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  const shapeDialog = sPage.getByRole('dialog', { name: 'Add Shape' });
  await shapeDialog.waitFor();
  assert.equal(await shapeDialog.locator('.shape-modal-tile').count(), 27);
  await shapeDialog.getByRole('button', { name: 'Polygons' }).click();
  assert.equal(await shapeDialog.locator('.shape-modal-tile').count(), 5);
  await shapeDialog.getByLabel('Search shapes').fill('star');
  assert.equal(await shapeDialog.locator('.shape-modal-tile').count(), 2);
  // Cancel closes cleanly without inserting a layer.
  await shapeDialog.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await sPage.locator('.layer-item').count(), 0);

  // Re-open, switch to All, insert Five-point star.
  await sButton('Add shape').click();
  await sPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await shapeDialog.waitFor();
  await shapeDialog.getByRole('button', { name: 'All', exact: true }).click();
  await shapeDialog.getByRole('button', { name: 'Select shape Five-point star' }).click();
  await sPage.locator('.artboard svg.shape-vector-surface path').waitFor();
  assert.equal(await sPage.locator('.layer-item').count(), 1);
  // Circle/Star hides Corner radius and surfaces Star points + Inner radius.
  assert.equal(await sPage.getByLabel('Corner radius', { exact: true }).count(), 0);
  await sPage.getByLabel('Star points', { exact: true }).waitFor();
  await sPage.getByLabel('Inner radius', { exact: true }).waitFor();
  // Inspector ColorSpectrumPicker toggles via Fill swatch button without duplicating Fill hex value input.
  await sButton('Fill color').click();
  await sPage.locator('.prop-spectrum-popover .spectrum-sv').waitFor();
  await sButton('Fill color').click();

  // Switch Five-point star to Hexagon via Shape type select and adjust Sides.
  await chooseField(sPage.getByLabel('Shape type'), 'hexagon');
  await sPage.getByLabel('Sides', { exact: true }).waitFor();

  // Insert Curved line: hides Fill group, exposes Y1/X1/Curve X/Curve Y.
  await sButton('Add shape').click();
  await sPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await shapeDialog.waitFor();
  await shapeDialog.getByRole('button', { name: 'Lines & curves' }).click();
  assert.equal(await shapeDialog.locator('.shape-modal-tile').count(), 6);
  await shapeDialog.getByRole('button', { name: 'Select shape Curved line' }).click();
  assert.equal(await sPage.locator('.layer-item').count(), 2);
  assert.equal(await sPage.getByLabel('Fill hex value').count(), 0);
  await sPage.getByLabel('Curve X', { exact: true }).waitFor();

  // Reload persistence check preserves vector shapes & custom types cleanly.
  await sPage.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  await sPage.reload();
  await sPage.locator('.artboard svg.shape-vector-surface path').first().waitFor();
  assert.equal(await sPage.locator('.layer-item').count(), 2);

  // Add second state, animate preview across Framer Motion & export TSX code cleanly.
  await sPage.locator('.state-add-btn').click();
  await sButton('Preview').click();
  await sPage.locator('.preview-hit svg.shape-vector-surface path').first().waitFor();
  await sButton('Design').click();
  await sButton('Export code').click();
  const vectorExportCode = await sPage.getByRole('dialog').locator('.export-code-box code').textContent();
  assert.ok(vectorExportCode.includes('motion.path'), 'Expected motion.path SVG shape export');
  await sPage.keyboard.press('Escape');

  // Mobile 375x667 ShapeModal layout & zero horizontal overflow.
  await sPage.setViewportSize({ width: 375, height: 667 });
  await sButton('Add shape').click();
  await sPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await shapeDialog.waitFor();
  const mobileShapeModal = await sPage.evaluate(() => {
    const dlg = document.querySelector('.shape-modal').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      left: dlg.left,
      right: dlg.right,
      vw: window.innerWidth,
    };
  });
  assert.ok(mobileShapeModal.overflow <= 0, `Mobile ShapeModal overflow: ${mobileShapeModal.overflow}`);
  assert.ok(mobileShapeModal.left >= 0 && mobileShapeModal.right <= mobileShapeModal.vw);
  await sPage.keyboard.press('Escape');

  await sCtx.close();
  console.log('Passed: Phase 2 Batch 1 Shape Selection Modal, expanded shapes, Inspector, Preview, reload & TSX export.');

  // Verify Phase 2 Batch 2: Simplified Prototype delay UI, independent forward/reverse delays, cancellation, preemption, Standalone Preview parity & legacy migration.
  const b2Ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await b2Ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const b2Page = await b2Ctx.newPage();
  const b2Button = name => b2Page.getByRole('button', { name, exact: true });
  const b2TabRole = name => b2Page.getByRole('tab', { name, exact: true });
  await b2Page.goto(origin + '/#playground');
  await b2Page.locator('.artboard').waitFor();

  // No deprecated state-level entry/exit delay fields in Prototype inspector.
  await b2TabRole('Prototype').click();
  assert.equal(await b2Page.getByLabel('State entry delay ms').count(), 0);
  assert.equal(await b2Page.getByLabel('State exit delay ms').count(), 0);
  await b2TabRole('Design').click();

  // Insert Circle, create Hover state (25deg) and Selected state (-22deg).
  await b2Button('Add shape').click();
  await b2Page.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await b2Page.getByRole('button', { name: 'Select shape Circle' }).click();
  await b2Page.locator('.state-add-btn').click();
  await b2TabRole('Prototype').click();
  await b2Page.locator('.state-inline-name-btn').click();
  await b2Page.getByLabel('State name', { exact: true }).fill('Hover');
  await b2Page.getByLabel('State name', { exact: true }).press('Enter');
  await b2TabRole('Design').click();
  await b2Page.locator('.layer-panel .root-row').click();
  await b2Page.getByLabel('Rotation', { exact: true }).fill('25');

  await b2Button('Default').click();
  await b2Button('Add state').click();
  await b2TabRole('Prototype').click();
  await b2Page.locator('.state-inline-name-btn').click();
  await b2Page.getByLabel('State name', { exact: true }).fill('Selected');
  await b2Page.getByLabel('State name', { exact: true }).press('Enter');
  await b2TabRole('Design').click();
  await b2Page.locator('.layer-panel .root-row').click();
  await b2Page.getByLabel('Rotation', { exact: true }).fill('-22');

  // Configure Default -> Hover (While hovering, 140ms delay) and Default -> Selected (On click, 0ms delay).
  await b2Button('Default').click();
  await b2TabRole('Prototype').click();
  await b2Button('Add interaction').click();
  const hoverCard = b2Page.locator('.interaction-card.is-open');
  await chooseField(hoverCard.getByRole('combobox', { name: 'Interaction trigger', exact: true }), 'while-hovering');
  await chooseField(hoverCard.getByRole('combobox', { name: 'Destination state', exact: true }), { label: 'Hover' });
  await chooseField(hoverCard.getByRole('combobox', { name: 'Transition easing', exact: true }), 'ease-out');
  await hoverCard.getByRole('spinbutton', { name: 'Transition duration ms', exact: true }).fill('50');
  await hoverCard.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).fill('140');

  // Assert logical field order inside interaction card & single Delay field per interaction.
  const fieldLabels = await hoverCard
    .locator('.proto-row-label, .prop-num-label')
    .evaluateAll(nodes => nodes.map(n => n.textContent.trim()));
  assert.deepEqual(fieldLabels, ['Trigger', 'Action', 'Destination', 'Animation', 'Easing', 'Duration', 'Delay']);

  // Verify Instant animation retains Delay while hiding Easing & Duration, and After delay hides Transition delay.
  await b2Button('Add interaction').click();
  const tempCard = b2Page.locator('.interaction-card.is-open');
  await chooseField(tempCard.getByRole('combobox', { name: 'Transition animation', exact: true }), 'instant');
  assert.equal(await tempCard.getByRole('combobox', { name: 'Transition easing', exact: true }).count(), 0);
  assert.equal(await tempCard.getByRole('spinbutton', { name: 'Transition duration ms', exact: true }).count(), 0);
  assert.equal(await tempCard.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).count(), 1);
  await chooseField(tempCard.getByRole('combobox', { name: 'Interaction trigger', exact: true }), 'after-delay');
  assert.equal(await tempCard.getByRole('spinbutton', { name: 'Trigger delay ms', exact: true }).count(), 1);
  assert.equal(await tempCard.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).count(), 0);
  // Turn that extra rule into On click -> Selected (0ms delay) for rapid trigger preemption check.
  await chooseField(tempCard.getByRole('combobox', { name: 'Interaction trigger', exact: true }), 'on-click');
  await chooseField(tempCard.getByRole('combobox', { name: 'Destination state', exact: true }), { label: 'Selected' });
  await chooseField(tempCard.getByRole('combobox', { name: 'Transition animation', exact: true }), 'smart-animate');
  await chooseField(tempCard.getByRole('combobox', { name: 'Transition easing', exact: true }), 'ease-out');
  await tempCard.getByRole('spinbutton', { name: 'Transition duration ms', exact: true }).fill('50');
  await tempCard.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).fill('0');

  // Configure Hover -> Default (Mouse leave, 240ms delay) independently.
  await b2Button('Hover').click();
  await b2Button('Add interaction').click();
  const leaveCard = b2Page.locator('.interaction-card.is-open');
  await chooseField(leaveCard.getByRole('combobox', { name: 'Interaction trigger', exact: true }), 'mouse-leave');
  await chooseField(leaveCard.getByRole('combobox', { name: 'Destination state', exact: true }), { label: 'Default' });
  await chooseField(leaveCard.getByRole('combobox', { name: 'Transition easing', exact: true }), 'ease-out');
  await leaveCard.getByRole('spinbutton', { name: 'Transition duration ms', exact: true }).fill('50');
  await leaveCard.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).fill('240');

  const getDeg = async target => {
    const tf = await target.evaluate(el => {
      const root = el.querySelector('.composition-root') ?? el.firstElementChild;
      return getComputedStyle(root).transform;
    });
    const m = tf.match(/^matrix\(([^)]+)\)$/);
    if (!m) return 0;
    const [a, b] = m[1].split(',').map(Number);
    return Math.round((Math.atan2(b, a) * 180) / Math.PI);
  };

  // Preview runtime timing, cancellation & re-entry tests.
  await b2Button('Default').click();
  await b2Button('Preview').click();
  const previewBtn = b2Button('Interact with component preview');
  await b2Page.mouse.move(4, 4);
  await previewBtn.locator(':scope > [style*="rotate(0deg)"]').waitFor({ state: 'attached' });

  // 1) Leaving before 140ms entry completes cancels obsolete hover transition cleanly.
  const box = await previewBtn.boundingBox();
  await b2Page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await b2Page.waitForTimeout(35);
  await b2Page.mouse.move(4, 4);
  assert.ok(Math.abs(await getDeg(previewBtn)) <= 2, 'Should still be in Default before 140ms hover delay');
  await b2Page.waitForTimeout(210);
  assert.ok(Math.abs(await getDeg(previewBtn)) <= 2, 'Cancelled while-hovering must never flash Hover after leaving early');

  // 2) Full forward 140ms delay enters Hover; premature re-entry cancels 240ms reverse leave; full leave returns after 240ms.
  await b2Page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await b2Page.waitForTimeout(45);
  assert.ok(Math.abs(await getDeg(previewBtn)) <= 2, 'Should wait for 140ms hover delay before switching');
  await previewBtn.locator(':scope > [style*="rotate(25deg)"]').waitFor({ state: 'attached', timeout: 1000 });
  await b2Page.waitForTimeout(90);
  assert.ok(Math.abs((await getDeg(previewBtn)) - 25) <= 2, 'Expected Hover rotation 25deg');

  await b2Page.mouse.move(4, 4);
  await b2Page.waitForTimeout(70);
  assert.ok(Math.abs((await getDeg(previewBtn)) - 25) <= 2, 'Should stay in Hover while 240ms leave delay is pending');
  // Re-entering before 240ms cancels pending leave delay!
  await b2Page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await b2Page.waitForTimeout(260);
  assert.ok(Math.abs((await getDeg(previewBtn)) - 25) <= 2, 'Re-entry should cancel pending 240ms leave transition');

  // Full leave waits > 240ms before reverting to Default.
  await b2Page.mouse.move(4, 4);
  await b2Page.waitForTimeout(70);
  assert.ok(Math.abs((await getDeg(previewBtn)) - 25) <= 2, 'Should stay in Hover during initial 240ms exit delay');
  await previewBtn.locator(':scope > [style*="rotate(0deg)"]').waitFor({ state: 'attached', timeout: 1000 });

  // 3) Rapid trigger preemption: click during pending 140ms hover commits Selected immediately and supersedes hover.
  await b2Page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await b2Page.waitForTimeout(35);
  await b2Page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await previewBtn.locator(':scope > [style*="rotate(-22deg)"]').waitFor({ state: 'attached', timeout: 1000 });
  await b2Page.waitForTimeout(210);
  const afterPreempt = await b2Page.evaluate(() =>
    document.querySelector('.preview-hit .composition-root')?.getAttribute('style') ?? '',
  );
  assert.ok(afterPreempt.includes('rotate(-22deg)'), `Click must preempt pending hover; got ${afterPreempt}`);

  // 4) Standalone Preview tab parity for independent 140ms forward / 240ms reverse delays.
  await b2Button('Export code').click();
  const b2TabPromise = b2Ctx.waitForEvent('page');
  await b2Button('Preview in New Tab').click();
  const b2Tab = await b2TabPromise;
  await b2Tab.waitForLoadState();
  const b2StandaloneBtn = b2Tab.getByRole('button', { name: 'Untitled' });
  await b2StandaloneBtn.waitFor();
  const sBox = await b2StandaloneBtn.boundingBox();
  await b2Tab.mouse.move(4, 4);
  await b2Tab.waitForTimeout(40);
  await b2Tab.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
  await b2Tab.waitForTimeout(45);
  assert.ok(Math.abs(await getDeg(b2StandaloneBtn)) <= 2, 'Standalone should respect 140ms hover delay');
  await b2Tab.mouse.move(4, 4);
  await b2Tab.waitForTimeout(200);
  assert.ok(Math.abs(await getDeg(b2StandaloneBtn)) <= 2, 'Standalone should cancel pending hover on early leave');
  await b2Tab.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
  await b2StandaloneBtn.locator(':scope > [style*="rotate(25deg)"]').waitFor({ state: 'attached', timeout: 1000 });
  await b2Tab.waitForTimeout(90);
  await b2Tab.mouse.move(4, 4);
  await b2Tab.waitForTimeout(70);
  assert.ok(Math.abs((await getDeg(b2StandaloneBtn)) - 25) <= 2, 'Standalone should wait 240ms before mouse-leave revert');
  await b2StandaloneBtn.locator(':scope > [style*="rotate(0deg)"]').waitFor({ state: 'attached', timeout: 1000 });
  await b2Tab.close();
  await b2Page.keyboard.press('Escape');

  // 5) Legacy localStorage migration across reload preserves entry/exit semantics into interaction delays.
  await b2Page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  await b2Page.evaluate(() => {
    const legacyId = 'comp-legacy-mig';
    const entry = {
      id: legacyId,
      updatedAt: Date.now(),
      stateIndex: 0,
      project: {
        fileName: 'LegacyMigrated',
        motionEngine: 'framer-motion',
        layers: [],
        states: [
          {
            id: 'state-default',
            name: 'Default',
            isBase: true,
            entryDelayMs: 40,
            exitDelayMs: 60,
            interactions: [
              {
                id: 'legacy-hover',
                trigger: 'while-hovering',
                action: 'change-to',
                destinationStateId: 'state-hover',
                transition: { animation: 'smart-animate', easing: 'quick', durationMs: 250 },
              },
            ],
            root: { x: 0, y: 0, rotation: 0, scale: 1 },
            layers: {},
          },
          {
            id: 'state-hover',
            name: 'Hover',
            entryDelayMs: 110,
            exitDelayMs: 130,
            interactions: [],
            root: { rotation: 18 },
            layers: {},
          },
        ],
      },
    };
    window.localStorage.setItem('cac.saved-components.v1', JSON.stringify([entry]));
    window.localStorage.setItem('cac.active-component-id.v1', legacyId);
  });
  await b2Page.reload();
  await b2Page.locator('.artboard').waitFor();
  await b2TabRole('Prototype').click();
  assert.equal(await b2Page.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).first().inputValue(), '110');
  await b2Button('Hover').click();
  assert.equal(await b2Page.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).first().inputValue(), '170');
  // Persist migrated schema cleanly and verify reload retains clean migrated rules without legacy keys.
  await b2Page.getByRole('spinbutton', { name: 'Transition delay ms', exact: true }).first().fill('175');
  await b2Page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  const migratedStorage = await b2Page.evaluate(() => window.localStorage.getItem('cac.saved-components.v1'));
  assert.ok(!migratedStorage.includes('entryDelayMs') && !migratedStorage.includes('exitDelayMs'), 'Migrated storage should strip legacy delay fields');

  await b2Ctx.close();
  console.log('Passed: Phase 2 Batch 2 Prototype delay UI, forward/reverse delays, cancellation, preemption, Standalone Preview & legacy migration.');

  // Verify Phase 2 Batch 3 (Revised) + Cloud Stack: Dual-origin Component Library & direct Playground handoff.
  const libCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await libCtx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const libPage = await libCtx.newPage();
  const libButton = name => libPage.getByRole('button', { name, exact: true });
  const libErrors = [];
  libPage.on('pageerror', err => libErrors.push(err.message));

  await libPage.goto(origin + '/#library');
  await libPage.locator('.lib-card').nth(1).waitFor();
  assert.equal(await libPage.locator('.study-card').count(), 0);
  assert.equal(await libPage.locator('.lib-card').count(), 3);
  assert.equal(await libPage.getByText('Daybreak switch').count(), 0);
  assert.equal(
    await libPage.locator('.lib-card button[aria-label*="Copy"], .lib-card button[aria-label*="Download"]').count(),
    0,
  );

  const cloudCard = libPage.locator('.lib-card').filter({ hasText: 'Cloud Stack' });
  const tiltCard = libPage.locator('.lib-card').filter({ hasText: 'Tilt Card' });
  const lanternCard = libPage.locator('.lib-card').filter({ hasText: 'Pull-Cord Lantern' });
  assert.equal(await lanternCard.count(), 1);
  assert.equal(await lanternCard.getByText(/audio and host callbacks are reference-only/i).count(), 1);
  assert.equal(await libPage.getByText('Opens an editable Playground project', { exact: false }).count(), 0);

  // Interact with both cards directly inside Library previews.
  const cloudPreviewBtn = cloudCard.getByRole('button', { name: 'Cloud provider cards: Google Cloud, AWS and Azure' });
  await cloudPreviewBtn.waitFor();
  assert.equal(await cloudPreviewBtn.getAttribute('aria-pressed'), 'false');
  await cloudPreviewBtn.click();
  assert.equal(await cloudPreviewBtn.getAttribute('aria-pressed'), 'true');
  await cloudPreviewBtn.press('Escape');
  assert.equal(await cloudPreviewBtn.getAttribute('aria-pressed'), 'false');

  const cardHit = tiltCard.locator('.lib-playground-hit').first();
  await cardHit.waitFor();
  assert.equal(await cardHit.getAttribute('aria-pressed'), 'false');
  await cardHit.click();
  assert.equal(await cardHit.getAttribute('aria-pressed'), 'true');
  await cardHit.click();

  // Origin, category & search filters + recovery.
  const originGroup = libPage.getByRole('group', { name: 'Component origin' });
  await originGroup.getByRole('button', { name: 'Handcrafted' }).click();
  assert.equal(await libPage.locator('.lib-card').count(), 2);
  await originGroup.getByRole('button', { name: 'Playground' }).click();
  assert.equal(await libPage.locator('.lib-card').count(), 1);
  await originGroup.locator('button').first().click();
  assert.equal(await libPage.locator('.lib-card').count(), 3);

  await libPage.getByRole('group', { name: 'Component category' }).getByRole('button', { name: 'Toggles' }).click();
  assert.equal(await libPage.locator('.lib-card').count(), 1);
  await libPage.getByRole('group', { name: 'Component category' }).getByRole('button', { name: 'All components', exact: true }).click();
  assert.equal(await libPage.locator('.lib-card').count(), 3);

  await libPage.getByLabel('Search components').fill('gradients');
  assert.equal(await libPage.locator('.lib-card').count(), 1);
  await libPage.getByLabel('Search components').fill('tilt');
  assert.equal(await libPage.locator('.lib-card').count(), 1);
  await libPage.getByLabel('Search components').fill('nonexistent-xyz');
  assert.equal(await libPage.locator('.lib-card').count(), 0);
  await libPage.getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await libPage.locator('.lib-card').count(), 3);

  // Verify CAC Personalize (all 6 built-in themes + Custom seed + Dark mode) keeps #131317 and #eeede7 stages isolated.
  await libButton('Personalize theme').click();
  for (const paletteName of ['Autumn', 'Winter', 'Spring', 'Summer', 'Blossom', 'Midnight']) {
    await libButton(paletteName).click();
    const cloudBg = await cloudCard.locator('.lib-preview-stage').evaluate(el => getComputedStyle(el).backgroundColor);
    const tiltBg = await tiltCard.locator('.lib-preview-stage').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(cloudBg, 'rgb(19, 19, 23)', `Expected isolated #131317 dark stage under ${paletteName}`);
    assert.equal(tiltBg, 'rgb(238, 237, 231)', `Expected isolated #eeede7 light stage under ${paletteName}`);
  }
  await libButton('Create custom theme').click();
  await libPage.getByLabel('Theme name').fill('Library Indigo');
  await libPage.getByLabel('Primary seed hex value').fill('#4338ca');
  await libPage.getByLabel('Primary seed hex value').press('Enter');
  await libPage.waitForFunction(() => document.documentElement.dataset.palette === 'custom-draft');
  await libButton('Apply').click();
  await libPage.waitForFunction(() => document.documentElement.dataset.palette.startsWith('custom:'));
  assert.equal(
    await cloudCard.locator('.lib-preview-stage').evaluate(el => getComputedStyle(el).backgroundColor),
    'rgb(19, 19, 23)',
  );
  assert.equal(
    await tiltCard.locator('.lib-preview-stage').evaluate(el => getComputedStyle(el).backgroundColor),
    'rgb(238, 237, 231)',
  );
  await libButton('Dark theme').click();
  assert.equal(
    await cloudCard.locator('.lib-preview-stage').evaluate(el => getComputedStyle(el).backgroundColor),
    'rgb(19, 19, 23)',
  );
  assert.equal(
    await tiltCard.locator('.lib-preview-stage').evaluate(el => getComputedStyle(el).backgroundColor),
    'rgb(238, 237, 231)',
  );
  await libButton('Light theme').click();
  await libButton('Personalize theme').click();
  await libPage.locator('.personalize-panel').waitFor({ state: 'detached' });

  // Mobile 375x667 responsive check on Library grid before navigating into Playground.
  await libPage.setViewportSize({ width: 375, height: 667 });
  await libPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const mobileLibOverflow = await libPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mobileLibOverflow <= 0, `Mobile Library overflow: ${mobileLibOverflow}px`);
  await libPage.setViewportSize({ width: 1280, height: 900 });

  // Direct "Inspect & code" on Cloud Stack opens directly in #playground with zero intermediate modal.
  await cloudCard.getByRole('button', { name: /Inspect & code/i }).click();
  assert.equal(await libPage.getByRole('dialog').count(), 0);
  await libPage.waitForFunction(() => location.hash === '#playground');
  await libPage.locator('.artboard').waitFor();
  await libPage.locator('.template-handoff-toast[role="status"]').waitFor();
  assert.match(await libPage.locator('.template-handoff-toast').textContent(), /CloudStack/);
  await libPage.getByRole('button', { name: 'Dismiss template notice' }).click();
  await libPage.locator('.template-handoff-toast').waitFor({ state: 'detached' });

  assert.match(await libPage.getByRole('button', { name: /File name:/ }).textContent(), /CloudStack/);
  const layerNames = await libPage.locator('.layer-item .layer-name').allTextContents();
  assert.deepEqual(layerNames, ['Expanded artwork', 'GCP Group', 'GCP Icon', 'GCP Card', 'AWS Group', 'AWS Icon', 'AWS Card', 'Azure Group', 'Azure Icon', 'Azure Card', 'Collapsed artwork', 'GCP Outline Group', 'GCP Outline Icon', 'GCP Outline Card', 'AWS Outline Group', 'AWS Outline Icon', 'AWS Outline Card', 'Azure Outline Group', 'Azure Outline Icon', 'Azure Outline Card']);
  const stateNames = await libPage.locator('.state-option').allTextContents();
  assert.deepEqual(stateNames, ['Collapsed', 'Expanded']);

  await libPage.getByRole('tab', { name: 'Prototype' }).click();
  await libPage.locator('.interaction-summary-btn').first().click();
  assert.equal(await libPage.getByLabel('Spring stiffness', { exact: true }).first().inputValue(), '400');
  assert.equal(await libPage.getByLabel('Spring damping', { exact: true }).first().inputValue(), '35');

  // Test interactive Playground Preview & Export workflow for CloudStack.
  await libButton('Preview').click();
  const cloudPgPreview = libButton('Interact with component preview');
  await cloudPgPreview.waitFor();
  assert.equal(await cloudPgPreview.locator('linearGradient').count(), 2);
  await libPage.mouse.move(4, 4);
  assert.equal(await libButton('Collapsed').getAttribute('aria-pressed'), 'true');
  await cloudPgPreview.hover();
  await libPage.waitForFunction(() => document.querySelector('.canvas-label')?.textContent?.includes('Expanded'));
  assert.equal(await libButton('Expanded').getAttribute('aria-pressed'), 'true');
  await libPage.mouse.move(4, 4);
  await libPage.waitForFunction(() => document.querySelector('.canvas-label')?.textContent?.includes('Collapsed'));
  assert.equal(await libButton('Collapsed').getAttribute('aria-pressed'), 'true');

  await libButton('Export code').click();
  const pgExportDialog = libPage.getByRole('dialog');
  await pgExportDialog.waitFor();
  const cloudTsx = await pgExportDialog.locator('.export-code-box code').textContent();
  assert.ok(cloudTsx.includes('useId()') && cloudTsx.includes('<linearGradient') && cloudTsx.includes('motion.span'));
  const cloudTsxDl = libPage.waitForEvent('download');
  await libButton('Download .tsx').click();
  assert.equal((await cloudTsxDl).suggestedFilename(), 'CloudStack.tsx');
  const cloudZipDl = libPage.waitForEvent('download');
  await libButton('Download ZIP').click();
  assert.equal((await cloudZipDl).suggestedFilename(), 'CloudStack-starter.zip');
  const cloudEngineBtn = pgExportDialog.getByRole('button', { name: 'Export animation engine', exact: true });
  await cloudEngineBtn.click();
  await pgExportDialog.getByRole('listbox', { name: 'Export animation engine' }).locator('[data-engine-option="animejs"]').click();
  assert.ok((await pgExportDialog.locator('.export-code-box code').textContent()).includes("from 'animejs'"));
  await cloudEngineBtn.click();
  await pgExportDialog.getByRole('listbox', { name: 'Export animation engine' }).locator('[data-engine-option="framer-motion"]').click();
  await libPage.keyboard.press('Escape');

  // Persist CloudStack edits cleanly & confirm reload restores CloudStack in Playground.
  await libButton('Design').click();
  await libPage.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  await libPage.reload();
  await libPage.locator('.artboard').waitFor();
  assert.equal(await libPage.locator('.layer-item').count(), 20);
  assert.match(await libPage.getByRole('button', { name: /File name:/ }).textContent(), /CloudStack/);

  // Rename copy to MyCloud and move a layer; verify Library Cloud Stack remains isolated and Tilt Card adds cleanly to Saved Components.
  await libPage.getByRole('button', { name: /File name:/ }).click();
  await libPage.getByLabel('Component file name').fill('MyCloud');
  await libPage.getByLabel('Component file name').press('Enter');
  await libPage.locator('.layer-item').first().locator('.layer-row').click();
  await libPage.getByLabel('Y', { exact: true }).fill('24');
  await libPage.getByLabel('Y', { exact: true }).press('Enter');
  await libPage.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');

  await libPage.locator('nav a[href="#library"]').click();
  await cloudCard.waitFor();
  assert.equal(await libPage.getByText('MyCloud').count(), 0);
  await cloudPreviewBtn.click();
  assert.equal(await cloudPreviewBtn.getAttribute('aria-pressed'), 'true');
  await cloudPreviewBtn.press('Escape');

  await tiltCard.getByRole('button', { name: /Inspect & code/i }).click();
  await libPage.waitForFunction(() => location.hash === '#playground');
  await libPage.locator('.artboard').waitFor();
  assert.match(await libPage.getByRole('button', { name: /File name:/ }).textContent(), /TiltCard/);
  assert.deepEqual(await libPage.locator('.state-option').allTextContents(), ['Default', 'Hover', 'Selected']);
  await libPage.getByRole('button', { name: 'My Files', exact: true }).click();
  const multiSaved = libPage.getByRole('region', { name: 'My Files' });
  await multiSaved.getByRole('button', { name: 'Open MyCloud' }).waitFor();
  await multiSaved.getByRole('button', { name: 'Open TiltCard' }).waitFor();
  await libPage.keyboard.press('Escape');
  assert.deepEqual(libErrors, [], `Unexpected page errors during Library-to-Playground flow: ${JSON.stringify(libErrors)}`);
  await libCtx.close();

  // Verify blocked-storage confirmation guard prevents silent loss of un-persisted edits.
  const guardCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await guardCtx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const guardPage = await guardCtx.newPage();
  await guardPage.goto(origin + '/#playground');
  await guardPage.locator('.artboard').waitFor();
  await guardPage.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Blocked storage', 'QuotaExceededError'); };
  });
  await guardPage.getByRole('button', { name: 'Add shape', exact: true }).click();
  await guardPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await guardPage.getByRole('button', { name: 'Select shape Rounded square' }).click();
  await guardPage.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'error');
  await guardPage.locator('nav a[href="#library"]').click();
  await guardPage.locator('.lib-card').first().waitFor();
  await guardPage.locator('.lib-card').first().getByRole('button', { name: /Inspect & code/i }).click();
  const confirmDlg = guardPage.locator('.confirm-template-dialog');
  await confirmDlg.waitFor();
  assert.match(await confirmDlg.textContent(), /Replace un-persisted edits\?/);
  await confirmDlg.getByRole('button', { name: 'Cancel', exact: true }).click();
  await confirmDlg.waitFor({ state: 'hidden' });
  assert.equal(await guardPage.evaluate(() => location.hash), '#library');

  await guardPage.locator('.lib-card').first().getByRole('button', { name: /Inspect & code/i }).click();
  await confirmDlg.waitFor();
  await confirmDlg.getByRole('button', { name: 'Open template', exact: true }).click();
  await guardPage.waitForFunction(() => location.hash === '#playground');
  await guardPage.locator('.artboard').waitFor();
  assert.match(await guardPage.getByRole('button', { name: /File name:/ }).textContent(), /CloudStack/);
  assert.equal(await guardPage.locator('.layer-item').count(), 20);
  await guardCtx.close();

  // Verify Phase 2 Batch 5: Sliding segmented pills, rapid retargeting, layoutId isolation, reduced motion, state renaming (double-click, F2, pencil, contextmenu), duplicate/empty guards & persistence.
  const b5Ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await b5Ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const b5Page = await b5Ctx.newPage();
  const b5Errors = [];
  b5Page.on('pageerror', err => b5Errors.push(err.message));

  await b5Page.goto(origin + '/#library');
  await b5Page.locator('.lib-card').first().waitFor();

  // Sliding pill physics on Component origin control & isolation against simultaneous Appearance control in Personalize.
  await b5Page.getByRole('button', { name: 'Personalize theme', exact: true }).click();
  await b5Page.locator('.appearance-segmented .segmented-active-pill').waitFor();
  const originSamples = await b5Page.evaluate(async () => {
    const group = document.querySelector('[aria-label="Component origin"]');
    const samples = [];
    const targetBtn = [...group.querySelectorAll('button')].find(b => b.textContent.trim() === 'Handcrafted');
    targetBtn.click();
    const start = performance.now();
    while (performance.now() - start < 420) {
      const pill = group?.querySelector('.segmented-active-pill');
      if (pill) {
        const r = pill.getBoundingClientRect();
        samples.push({ left: Math.round(r.left * 10) / 10, width: Math.round(r.width * 10) / 10 });
      }
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    return samples;
  });
  const minLeft = Math.min(...originSamples.map(s => s.left));
  const maxLeft = Math.max(...originSamples.map(s => s.left));
  assert.ok(
    originSamples.some(s => s.left > minLeft + 2 && s.left < maxLeft - 2),
    `Expected continuous intermediate sliding positions on AnimatedSegmentedControl: ${JSON.stringify(originSamples.slice(0, 10))}`,
  );
  // Simultaneous control keeps its own indicator inside Personalize container without cross-group jumping.
  const appearanceBox = await b5Page.locator('.appearance-segmented').boundingBox();
  const appearancePillBox = await b5Page.locator('.appearance-segmented .segmented-active-pill').boundingBox();
  assert.ok(
    appearancePillBox.x >= appearanceBox.x - 1 &&
      appearancePillBox.x + appearancePillBox.width <= appearanceBox.x + appearanceBox.width + 1,
  );
  // Rapid selection preemption cleanly settles on final click.
  const handBtn = b5Page.getByRole('group', { name: 'Component origin' }).getByRole('button', { name: 'Handcrafted', exact: true });
  const pgBtn = b5Page.getByRole('group', { name: 'Component origin' }).getByRole('button', { name: 'Playground', exact: true });
  const allOrigBtn = b5Page.getByRole('group', { name: 'Component origin' }).getByRole('button', { name: 'All origins', exact: true });
  await pgBtn.click();
  await handBtn.click();
  await allOrigBtn.click();
  await b5Page.waitForTimeout(220);
  assert.equal(await allOrigBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(await b5Page.locator('[aria-label="Component origin"] .segmented-active-pill').count(), 1);
  await b5Page.keyboard.press('Escape');

  // Reduced motion jumps synchronously without intermediate pill frames.
  await b5Page.emulateMedia({ reducedMotion: 'reduce' });
  await handBtn.click();
  assert.equal(await handBtn.getAttribute('aria-pressed'), 'true');
  await allOrigBtn.click();
  await b5Page.emulateMedia({ reducedMotion: 'no-preference' });

  // Open Tilt Card into Playground and verify Batch 5.1 minimal Prototype-only State Renaming + Global Eyedropper.
  await b5Page.locator('.lib-card').filter({ hasText: 'Tilt Card' }).getByRole('button', { name: /Inspect & code/i }).click();
  await b5Page.waitForFunction(() => location.hash === '#playground');
  await b5Page.locator('.artboard').waitFor();

  // Bottom dock must remain uncluttered: no pencil buttons, inline dock inputs, feedback banners, or right-click menus.
  const dockClutterCount = await b5Page.evaluate(() => ({
    renameBtns: document.querySelectorAll('.state-rename-btn').length,
    dockInputs: document.querySelectorAll('.state-rename-input').length,
    menus: document.querySelectorAll('.state-context-menu').length,
  }));
  assert.deepEqual(dockClutterCount, { renameBtns: 0, dockInputs: 0, menus: 0 });
  await b5Page.locator('.state-option').first().dblclick();
  assert.equal(await b5Page.locator('.state-rename-input').count(), 0);

  // Switch to Prototype tab: minimal click-to-edit inline button (no visible boxed form input at rest).
  await b5Page.getByRole('tab', { name: 'Prototype' }).click();
  assert.equal(await b5Page.locator('.proto-inspector .proto-text-input').count(), 0);
  const inlineNameBtn = b5Page.locator('.state-inline-name-btn');
  await inlineNameBtn.waitFor();
  assert.equal(await inlineNameBtn.locator('.file-edit-hint').evaluate(el => Number(getComputedStyle(el).opacity)) < 0.1, true);
  await inlineNameBtn.hover();
  await b5Page.waitForFunction(() => {
    const hint = document.querySelector('.state-inline-name-btn .file-edit-hint');
    return hint && Number(getComputedStyle(hint).opacity) > 0.9;
  });
  assert.equal(await b5Page.locator('.proto-inspector .state-pill').textContent(), 'Base · Default');

  // 1) Rename base state (Default -> 'Resting') via minimal click-to-edit + Enter.
  await inlineNameBtn.click();
  const stateInput = b5Page.locator('.state-inline-name-input');
  await stateInput.waitFor();
  await stateInput.fill('  Resting  ');
  await stateInput.press('Enter');
  await stateInput.waitFor({ state: 'detached' });
  assert.equal(await b5Page.locator('.canvas-label').textContent(), 'Resting');
  assert.equal(await b5Page.locator('.inspector-tab-head .state-pill').textContent(), 'Base · Resting');
  assert.equal(await b5Page.locator('.proto-inspector .state-pill').textContent(), 'Base · Resting');

  // 2) Select 'Hover' -> click inline name -> type -> Escape cancels without altering name.
  await b5Page.getByRole('button', { name: 'Hover', exact: true }).click();
  await inlineNameBtn.click();
  await stateInput.waitFor();
  await stateInput.fill('AbortedHover');
  await stateInput.press('Escape');
  await stateInput.waitFor({ state: 'detached' });
  assert.equal(await inlineNameBtn.locator('span:not([aria-hidden])').textContent(), 'Hover');

  // 3) Rename 'Hover' -> 'Raised Hover' via click outside (blur) commit.
  await inlineNameBtn.click();
  await stateInput.waitFor();
  await stateInput.fill('  Raised Hover  ');
  await b5Page.locator('.artboard').click({ position: { x: 20, y: 20 } });
  await stateInput.waitFor({ state: 'detached' });
  await b5Page.getByRole('button', { name: 'Raised Hover', exact: true }).waitFor();

  // 4) Select 'Selected' -> empty & duplicate validation keep editor open on Enter, then valid commit succeeds.
  await b5Page.getByRole('button', { name: 'Selected', exact: true }).click();
  await inlineNameBtn.click();
  await stateInput.waitFor();
  await stateInput.fill('   ');
  await stateInput.press('Enter');
  await b5Page.locator('.proto-field-error[role="alert"]').waitFor();
  await stateInput.fill('resting');
  await stateInput.press('Enter');
  assert.match(await b5Page.locator('.proto-field-error[role="alert"]').textContent(), /already exists/);
  await stateInput.fill('Picked "One"!');
  await stateInput.press('Enter');
  await stateInput.waitFor({ state: 'detached' });
  await b5Page.getByRole('button', { name: 'Picked "One"!', exact: true }).waitFor();

  // Verify Prototype reflects Base state rename + destination selector updates without breaking interaction links.
  await b5Page.getByRole('button', { name: 'Resting', exact: true }).click();
  assert.equal(await b5Page.locator('.proto-inspector .state-pill').textContent(), 'Base · Resting');
  await b5Page.getByRole('button', { name: 'Raised Hover', exact: true }).click();
  assert.match(await b5Page.locator('.interaction-summary-btn').first().textContent(), /Picked "One"!/);

  // Batch 5.1 Global Eyedropper verification across Shape, SVG/Icon, and Personalize seed pickers (native mock + unsupported fallback).
  await b5Page.getByRole('tab', { name: 'Design' }).click();
  await b5Page.getByRole('button', { name: 'Resting', exact: true }).click();
  await b5Page.locator('.layer-item[data-layer-kind=shape]').locator('.layer-row').click();
  await b5Page.getByRole('button', { name: 'Fill color', exact: true }).click();

  // Native EyeDropper mock: pick updates Shape Fill hex + spectrum cursor + swatch while preserving opacity, and AbortError cancels cleanly.
  await b5Page.evaluate(() => {
    window.__cacPickedQueue = [{ sRGBHex: '#2E7D32' }, 'ABORT'];
    window.EyeDropper = class MockEyeDropper {
      async open() {
        const next = window.__cacPickedQueue.shift();
        if (next === 'ABORT') {
          throw new DOMException('Aborted', 'AbortError');
        }
        return next;
      }
    };
  });
  await b5Page.getByRole('button', { name: 'Pick fill color with eyedropper', exact: true }).click();
  await b5Page.waitForFunction(
    () => (document.querySelector('[aria-label="Fill hex value"]')?.value ?? '') === '#2e7d32',
  );
  assert.equal(await b5Page.getByLabel('Fill hex value', { exact: true }).inputValue(), '#2e7d32');
  const spectrumSyncHex = await b5Page.locator('.prop-spectrum-popover .spectrum-sv-thumb').evaluate(el => getComputedStyle(el).backgroundColor);
  assert.equal(spectrumSyncHex, 'rgb(46, 125, 50)');

  const strokeBeforeCancel = await b5Page.getByLabel('Stroke hex value', { exact: true }).inputValue();
  const strokeDropper = b5Page.getByRole('button', { name: 'Pick stroke color with eyedropper', exact: true });
  await strokeDropper.click();
  await b5Page.waitForFunction(
    () => document.querySelector('[aria-label="Pick stroke color with eyedropper"]')?.getAttribute('data-eyedropper-state') === 'idle',
  );
  assert.equal(await b5Page.getByLabel('Stroke hex value', { exact: true }).inputValue(), strokeBeforeCancel);

  // Switch to SVG / Icon layer: verify unsupported browser DOM fallback picks page swatch & Escape cancels cleanly.
  await b5Page.evaluate(() => {
    delete window.EyeDropper;
    const probe = document.createElement('div');
    probe.id = 'cac-eyedropper-test-swatch';
    probe.style.cssText = 'position:fixed;top:12px;right:12px;width:28px;height:28px;background:#8e24aa;z-index:200;';
    document.body.appendChild(probe);
  });
  await b5Page.locator('.layer-item[data-layer-kind=icon]').locator('.layer-row').click();
  const iconFillDropper = b5Page.getByRole('button', { name: 'Pick fill color with eyedropper', exact: true });
  assert.equal(await iconFillDropper.getAttribute('data-eyedropper-supported'), 'fallback');
  await iconFillDropper.click();
  await b5Page.locator('.eyedropper-status-pill').waitFor();
  await b5Page.locator('#cac-eyedropper-test-swatch').click();
  await b5Page.locator('.eyedropper-status-pill').waitFor({ state: 'detached' });
  await b5Page.waitForFunction(
    () => (document.querySelector('[aria-label="Fill hex value"]')?.value ?? '') === '#8e24aa',
  );
  assert.equal(await b5Page.getByLabel('Fill hex value', { exact: true }).inputValue(), '#8e24aa');

  // Escape cancels active fallback sampler without mutating Stroke.
  const iconStrokeBeforeEsc = await b5Page.getByLabel('Stroke hex value', { exact: true }).inputValue();
  await b5Page.getByRole('button', { name: 'Pick stroke color with eyedropper', exact: true }).click();
  await b5Page.locator('.eyedropper-status-pill').waitFor();
  await b5Page.keyboard.press('Escape');
  await b5Page.locator('.eyedropper-status-pill').waitFor({ state: 'detached' });
  assert.equal(await b5Page.getByLabel('Stroke hex value', { exact: true }).inputValue(), iconStrokeBeforeEsc);

  // Personalize seed pickers (Primary / Secondary / Tertiary): test eyedropper sync + remove test DOM node.
  await b5Page.getByRole('button', { name: 'Personalize theme', exact: true }).click();
  await b5Page.getByRole('button', { name: 'Create custom theme', exact: true }).click();
  await b5Page.locator('.spectrum-sv').waitFor();
  await b5Page.getByRole('button', { name: 'Pick primary seed color with eyedropper', exact: true }).click();
  await b5Page.locator('.eyedropper-status-pill').waitFor();
  await b5Page.locator('#cac-eyedropper-test-swatch').click();
  await b5Page.locator('.eyedropper-status-pill').waitFor({ state: 'detached' });
  await b5Page.waitForFunction(
    () => (document.querySelector('[aria-label="Primary seed hex value"]')?.value ?? '') === '#8e24aa',
  );
  assert.equal(await b5Page.getByLabel('Primary seed hex value', { exact: true }).inputValue(), '#8e24aa');
  await b5Page.getByRole('tab', { name: /Secondary/ }).click();
  await b5Page.getByRole('button', { name: 'Pick secondary seed color with eyedropper', exact: true }).click();
  await b5Page.locator('.eyedropper-status-pill').waitFor();
  await b5Page.locator('#cac-eyedropper-test-swatch').click();
  await b5Page.locator('.eyedropper-status-pill').waitFor({ state: 'detached' });
  await b5Page.waitForFunction(
    () => (document.querySelector('[aria-label="Secondary seed hex value"]')?.value ?? '') === '#8e24aa',
  );
  assert.equal(await b5Page.getByLabel('Secondary seed hex value', { exact: true }).inputValue(), '#8e24aa');
  await b5Page.getByRole('tab', { name: /Tertiary/ }).click();
  await b5Page.getByRole('button', { name: 'Pick tertiary seed color with eyedropper', exact: true }).click();
  await b5Page.locator('.eyedropper-status-pill').waitFor();
  await b5Page.locator('#cac-eyedropper-test-swatch').click();
  await b5Page.locator('.eyedropper-status-pill').waitFor({ state: 'detached' });
  await b5Page.waitForFunction(
    () => (document.querySelector('[aria-label="Tertiary seed hex value"]')?.value ?? '') === '#8e24aa',
  );
  assert.equal(await b5Page.getByLabel('Tertiary seed hex value', { exact: true }).inputValue(), '#8e24aa');
  await b5Page.evaluate(() => document.getElementById('cac-eyedropper-test-swatch')?.remove());
  await b5Page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await b5Page.getByRole('button', { name: 'Close personalization panel', exact: true }).click();
  await b5Page.getByRole('tab', { name: 'Prototype' }).click();

  // Switch engine via AnimationEngineSelector and check reload persistence of renamed states & engine.
  await b5Page.getByRole('button', { name: 'Physics animation library', exact: true }).click();
  await b5Page.getByRole('listbox', { name: 'Physics animation library' }).locator('[data-engine-option="animejs"]').click();
  await b5Page.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  await b5Page.reload();
  await b5Page.locator('.artboard').waitFor();
  assert.deepEqual(await b5Page.locator('.state-option').allTextContents(), ['Resting', 'Raised Hover', 'Picked "One"!']);

  // Verify Live Preview still executes hover/click transitions across renamed states seamlessly.
  await b5Page.getByRole('button', { name: 'Preview', exact: true }).click();
  const b5Hit = b5Page.getByRole('button', { name: 'Interact with component preview', exact: true });
  await b5Hit.waitFor();
  await b5Page.mouse.move(4, 4);
  await b5Hit.hover();
  await b5Page.waitForFunction(() => document.querySelector('.canvas-label')?.textContent?.includes('Raised Hover'));
  await b5Hit.click();
  await b5Page.waitForFunction(() => document.querySelector('.canvas-label')?.textContent?.includes('Picked "One"!'));

  // Verify Export TSX keeps sanitized metadata & 375px mobile Export Modal / Engine dropdown zero horizontal overflow.
  await b5Page.setViewportSize({ width: 375, height: 667 });
  await b5Page.getByRole('button', { name: 'Export code', exact: true }).click();
  const b5Export = b5Page.getByRole('dialog');
  await b5Export.waitFor();
  const exportedSrc = await b5Export.locator('.export-code-box code').textContent();
  assert.ok(
    exportedSrc.includes(JSON.stringify('Resting')) &&
      exportedSrc.includes(JSON.stringify('Raised Hover')) &&
      exportedSrc.includes(JSON.stringify('Picked "One"!')),
  );
  await b5Export.getByRole('button', { name: 'Export animation engine', exact: true }).click();
  await b5Export.getByRole('listbox', { name: 'Export animation engine' }).waitFor();
  const mobileB5Overflow = await b5Page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mobileB5Overflow <= 0, `Mobile Batch 5 overflow with open engine dropdown: ${mobileB5Overflow}px`);
  await b5Page.keyboard.press('Escape');
  await b5Page.keyboard.press('Escape');
  assert.deepEqual(b5Errors, [], `Unexpected page errors in Batch 5 E2E: ${JSON.stringify(b5Errors)}`);
  await b5Ctx.close();

  // Verify Phase 3 Batch 1: logo.svg native SVG paint model, Selection Colors, override/zero-stroke fixes, CloudStack state crossfade & persistence.
  const vecCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await vecCtx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const vecPage = await vecCtx.newPage();
  const vecErrors = [];
  vecPage.on('pageerror', err => vecErrors.push(err.message));

  await vecPage.goto(origin + '/#playground');
  await vecPage.locator('.artboard').waitFor();

  const LOGO_FIXTURE = `<svg width="294" height="201" viewBox="0 0 294 201" fill="none" xmlns="http://www.w3.org/2000/svg"><g id="logo"><path id="A" d="M122 115L135 153" stroke="black" stroke-width="16" stroke-linecap="round" stroke-linejoin="bevel"/><path id="C1" d="M225 103C219 94 156 140 229 173" stroke="black" stroke-width="16" stroke-linejoin="bevel"/><path id="C2" d="M126 17C100 8 44 64 73 144" stroke="black" stroke-width="16" stroke-linejoin="bevel"/><path id="eye1" d="M188 39L188 68" stroke="black" stroke-width="16" stroke-linecap="round"/><path id="eye2" d="M229 39L229 68" stroke="black" stroke-width="16" stroke-linecap="round"/></g></svg>`;
  await vecPage.getByRole('button', { name: 'Import SVG', exact: true }).click();
  await vecPage.locator('textarea').fill(LOGO_FIXTURE);
  await vecPage.getByRole('button', { name: 'Add SVG to canvas', exact: true }).click();
  await vecPage.locator('.artboard .canvas-layer svg path').first().waitFor();

  assert.match(await vecPage.locator('.layer-type-caption').textContent(), /^Imported SVG ·/);
  assert.equal(await vecPage.getByRole('button', { name: 'Change Material Symbol' }).count(), 0);
  const preserveCheckbox = vecPage.locator('.inspector').getByLabel('Preserve original SVG colors');
  assert.equal(await preserveCheckbox.isChecked(), true);
  assert.equal(await vecPage.getByLabel('Fill hex value', { exact: true }).count(), 0);
  assert.equal(await vecPage.getByLabel('Stroke hex value', { exact: true }).count(), 0);
  assert.equal(await vecPage.getByLabel('Stroke thickness', { exact: true }).count(), 0);

  const initialLogoAttrs = await vecPage.locator('.artboard .canvas-layer svg #A').evaluate(el => ({
    fill: el.getAttribute('fill'),
    stroke: el.getAttribute('stroke'),
    strokeWidth: el.getAttribute('stroke-width'),
    strokeLinejoin: el.getAttribute('stroke-linejoin'),
  }));
  assert.deepEqual(initialLogoAttrs, {
    fill: null,
    stroke: 'black',
    strokeWidth: '16',
    strokeLinejoin: 'bevel',
  });
  assert.equal(
    await vecPage.locator('.artboard .canvas-layer svg g').first().getAttribute('fill'),
    'none',
  );

  // Selection Colors edit & individual Reset
  const slot1Hex = vecPage.getByLabel('Selection color 1 (Stroke) hex value', { exact: true });
  const slot1Op = vecPage.getByLabel('Selection color 1 (Stroke) opacity', { exact: true });
  assert.equal(await slot1Hex.inputValue(), '#000000');
  assert.match(await vecPage.locator('.selection-color-tag').first().textContent(), /5 paths/);
  await slot1Hex.fill('#e53935');
  await slot1Op.fill('80');
  await vecPage.waitForFunction(
    () => document.querySelector('.artboard .canvas-layer svg #A')?.getAttribute('stroke') === 'rgba(229, 57, 53, 0.8)',
  );
  await vecPage.getByRole('button', { name: 'Reset Selection color 1 (Stroke)', exact: true }).click();
  await vecPage.waitForFunction(
    () => document.querySelector('.artboard .canvas-layer svg #A')?.getAttribute('stroke') === 'black',
  );

  // Switch to override mode: seeded cleanly, zero stroke hides outline, Fill works independently, single-pass opacity, revert preserves original
  await preserveCheckbox.uncheck();
  assert.equal(await vecPage.getByLabel('Stroke hex value', { exact: true }).inputValue(), '#000000');
  assert.equal(await vecPage.getByLabel('Fill hex value', { exact: true }).count(), 0);
  assert.equal(await fieldValue(vecPage.getByLabel('Stroke join', { exact: true })), 'bevel');
  const seededStrokeW = Number(await vecPage.getByLabel('Stroke thickness', { exact: true }).inputValue());
  assert.ok(seededStrokeW >= 4 && seededStrokeW <= 16, `Expected proportional seeded stroke thickness on logo.svg, got ${seededStrokeW}`);
  const overrideSvgStrokeW = Number(await vecPage.locator('.artboard .canvas-layer svg #A').getAttribute('stroke-width'));
  assert.ok(overrideSvgStrokeW >= 14 && overrideSvgStrokeW <= 18, `Expected SVG DOM stroke-width matching original ~16, got ${overrideSvgStrokeW}`);
  assert.equal(await vecPage.locator('.none-paint-btn[aria-pressed="true"]').count(), 1);

  await vecPage.getByLabel('Stroke thickness', { exact: true }).fill('0');
  await vecPage.waitForFunction(() => {
    const p = document.querySelector('.artboard .canvas-layer svg #A');
    return p?.getAttribute('stroke') === 'none' && p?.getAttribute('stroke-width') === '0';
  });

  await vecPage.getByLabel('Stroke thickness', { exact: true }).fill('10');
  await vecPage.getByLabel('Stroke hex value', { exact: true }).fill('#ff6f00');
  await vecPage.getByLabel('Stroke opacity', { exact: true }).fill('50');
  await vecPage.getByLabel('Layer opacity', { exact: true }).fill('80');
  await vecPage.getByLabel('Layer opacity', { exact: true }).press('Enter');
  await vecPage.waitForFunction(() => {
    const layer = document.querySelector('.artboard .canvas-layer');
    const p = document.querySelector('.artboard .canvas-layer svg #A');
    return layer?.style.opacity === '0.8' && p?.getAttribute('stroke') === 'rgba(255, 111, 0, 0.5)' && p?.getAttribute('fill') === 'none';
  });

  // Enable Fill explicitly while keeping Stroke intact (Fill must not mutate Stroke or add fill-opacity attr)
  await vecPage.getByRole('button', { name: 'Set Fill to none', exact: true }).click();
  assert.notEqual(await vecPage.getByLabel('Fill hex value', { exact: true }).inputValue(), '#df5936');
  await vecPage.getByLabel('Fill hex value', { exact: true }).fill('#00bfa5');
  await vecPage.waitForFunction(() => {
    const p = document.querySelector('.artboard .canvas-layer svg #A');
    return p?.getAttribute('fill') === 'rgba(0, 191, 165, 1)' && p?.getAttribute('stroke') === 'rgba(255, 111, 0, 0.5)' && !p?.hasAttribute('fill-opacity') && !p?.hasAttribute('stroke-opacity');
  });

  // Re-enabling Preserve original SVG colors restores original black 16px bevel stroke non-destructively
  await preserveCheckbox.check();
  await vecPage.waitForFunction(() => {
    const p = document.querySelector('.artboard .canvas-layer svg #A');
    return p?.getAttribute('stroke') === 'black' && p?.getAttribute('stroke-width') === '16' && p?.getAttribute('stroke-linejoin') === 'bevel';
  });
  await preserveCheckbox.uncheck();
  await vecPage.waitForFunction(
    () => document.querySelector('.artboard .canvas-layer svg #A')?.getAttribute('fill') === 'rgba(0, 191, 165, 1)',
  );

  // Verify persistence across reload, live Preview, and TSX export
  await vecPage.waitForFunction(() => document.querySelector('.save-status')?.getAttribute('data-save-status') === 'saved');
  await vecPage.reload();
  await vecPage.locator('.artboard .canvas-layer svg #A').waitFor();
  const reloadedFill = await vecPage.locator('.artboard .canvas-layer svg #A').getAttribute('fill');
  assert.equal(reloadedFill, 'rgba(0, 191, 165, 1)');
  await vecPage.getByRole('button', { name: 'Preview', exact: true }).click();
  await vecPage.locator('.preview-hit svg #A').waitFor();
  assert.equal(await vecPage.locator('.preview-hit svg #A').getAttribute('fill'), 'rgba(0, 191, 165, 1)');
  await vecPage.getByRole('button', { name: 'Export code', exact: true }).click();
  const logoExportSrc = await vecPage.getByRole('dialog').locator('.export-code-box code').textContent();
  assert.ok(logoExportSrc.includes('rgba(0, 191, 165, 1)') && logoExportSrc.includes('rgba(255, 111, 0, 0.5)'));
  await vecPage.keyboard.press('Escape');

  // Open CloudStack from Library & test Collapsed override <-> Expanded preserve/Selection Colors across canvas & Preview
  await vecPage.locator('nav a[href="#library"]').click();
  await vecPage.locator('.lib-card').filter({ hasText: 'Cloud Stack' }).getByRole('button', { name: /Inspect & code/i }).click();
  await vecPage.waitForFunction(() => location.hash === '#playground');
  await vecPage.locator('.artboard').waitFor();

  await vecPage.locator('.layer-item').filter({ hasText: 'Azure Outline Icon' }).locator('.layer-row').click();
  assert.equal(await vecPage.locator('.inspector').getByLabel('Preserve original SVG colors').isChecked(), false);
  assert.equal(await vecPage.getByLabel('Fill hex value', { exact: true }).inputValue(), '#131317');
  assert.equal(await vecPage.getByLabel('Stroke hex value', { exact: true }).inputValue(), '#5a5d7b');

  await vecPage.getByRole('button', { name: 'Expanded', exact: true }).click();
  await vecPage.locator('.layer-item[data-layer-id="cs-azure-icon"] .layer-row').click();
  assert.equal(await vecPage.locator('.inspector').getByLabel('Preserve original SVG colors').isChecked(), true);
  assert.ok((await vecPage.locator('.artboard .canvas-layer svg linearGradient stop').count()) >= 4);

  await vecPage.locator('.layer-item').filter({ hasText: 'AWS Icon' }).locator('.layer-row').click();
  const awsMultiHex = vecPage.getByLabel('Selection color 1 (Fill) hex value', { exact: true });
  assert.equal(await awsMultiHex.inputValue(), '#434343');
  assert.match(await vecPage.locator('.selection-color-tag').first().textContent(), /3 paths/);
  await awsMultiHex.fill('#7c4dff');
  await vecPage.waitForFunction(
    () => document.querySelectorAll('.artboard .canvas-layer svg path[fill="rgba(124, 77, 255, 1)"]').length === 3,
  );

  // Switch back to Collapsed & verify Preview hover toggles Collapsed (#131317) <-> Expanded (#7c4dff)
  await vecPage.getByRole('button', { name: 'Collapsed', exact: true }).click();
  await vecPage.locator('.layer-item').filter({ hasText: 'AWS Outline Icon' }).locator('.layer-row').click();
  assert.equal(await vecPage.locator('.inspector').getByLabel('Preserve original SVG colors').isChecked(), false);
  await vecPage.getByRole('button', { name: 'Preview', exact: true }).click();
  const cloudPreviewHit = vecPage.getByRole('button', { name: 'Interact with component preview', exact: true });
  await vecPage.mouse.move(4, 4);
  await cloudPreviewHit.hover();
  await vecPage.waitForFunction(() => document.querySelector('.canvas-label')?.textContent?.includes('Expanded'));
  assert.equal(await cloudPreviewHit.locator('path[fill="rgba(124, 77, 255, 1)"]').count(), 3);
  await vecPage.waitForFunction(() => {
    const editedPath = document.querySelector('.preview-hit path[fill="rgba(124, 77, 255, 1)"]');
    const artwork = editedPath?.closest('svg')?.parentElement?.parentElement?.parentElement;
    return artwork && Number(getComputedStyle(artwork).opacity) > 0.9 &&
      Number(getComputedStyle(artwork.previousElementSibling).opacity) < 0.1;
  });

  await vecPage.getByRole('button', { name: 'Design', exact: true }).click();
  await vecPage.getByRole('button', { name: 'Expanded', exact: true }).click();
  await vecPage.locator('.layer-item').filter({ hasText: 'AWS Icon' }).locator('.layer-row').click();
  await vecPage.getByRole('button', { name: 'Reset all', exact: true }).click();
  await vecPage.waitForFunction(
    () => document.querySelectorAll('.artboard .canvas-layer svg path[fill="#434343"]').length === 3,
  );

  assert.deepEqual(vecErrors, [], `Unexpected page errors in Phase 3 Batch 1 Vector E2E: ${JSON.stringify(vecErrors)}`);
  await vecCtx.close();

  console.log('Passed: Revised Component Library, Batch 5 AnimationEngineSelector, AnimatedSegmentedControl, animeJsIcon.svg, stylus_fountain_pen, State Variant Renaming, Batch 5.1 UI Refinements & Phase 3 Batch 1 Vector Paint/Selection Colors.');

  // Verify Phase 3 Batch 2: Floating EditorToolbar, Multi-Selection, Nested Grouping, Duplication, Clipboard, Undo/Redo, Shortcut Isolation, Zoom/Pan & Responsive Layout.
  const gCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await gCtx.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const gPage = await gCtx.newPage();
  const gErrors = [];
  gPage.on('pageerror', err => gErrors.push(err.message));

  await gPage.goto(origin + '/#playground');
  const artboard = gPage.locator('.artboard');
  const editorTools = gPage.getByRole('toolbar', { name: 'Editor tools' });
  await artboard.waitFor();
  const canvasCursor = () => artboard.evaluate(el => getComputedStyle(el).cursor);
  const toolIconWidth = button => button.locator('.symbol').first().evaluate(el => el.getBoundingClientRect().width);
  for (const tool of ['select', 'pan']) {
    assert.ok(await toolIconWidth(gPage.locator(`[data-tool-id="${tool}"]`)) >= 24);
  }
  assert.match(await canvasCursor(), /^url\(.+\) 6 2, default$/);
  const cursorAssets = await artboard.evaluate(async el => {
    const original = el.dataset.canvasCursor;
    try {
      const loaded = [];
      for (const mode of ['select', 'pan', 'panning', 'pen']) {
        el.dataset.canvasCursor = mode;
        const value = getComputedStyle(el).cursor;
        const match = /^url\("?(.*?)"?\) (\d+ \d+), (.+)$/.exec(value);
        if (!match) throw Error('Missing cursor asset or hotspot for ' + mode);
        const [, src, hotspot, fallback] = match;
        const image = new Image();
        image.src = src;
        await image.decode();
        const svg = new DOMParser().parseFromString(await (await fetch(src)).text(), 'image/svg+xml').documentElement;
        const path = svg.querySelector('path');
        if (path.getAttribute('fill') !== '#202124' || path.getAttribute('stroke') !== '#fff') {
          throw Error('Expected a filled cursor with a contrasting edge for ' + mode);
        }
        if (mode === 'pen') {
          const transform = path.transform.baseVal.consolidate().matrix;
          const tip = new DOMPoint(480, -883).matrixTransform(transform);
          const [x, y] = hotspot.split(' ').map(Number);
          if (Math.hypot(tip.x / 40 - x, (tip.y + 960) / 40 - y) > 0.001) {
            throw Error('Pen hotspot must align with the tip of the nib');
          }
          const length = path.getTotalLength();
          const edge = Number(path.getAttribute('stroke-width')) * Math.hypot(transform.a, transform.b) / 2;
          for (let step = 0; step <= 100; step++) {
            const point = path.getPointAtLength(length * step / 100).matrixTransform(transform);
            if (point.x < edge || point.x > 960 - edge || point.y < -960 + edge || point.y > -edge) {
              throw Error('Rotated nib and edge must fit within the cursor viewport');
            }
          }
        }
        loaded.push([mode, image.naturalWidth, image.naturalHeight, svg.getAttribute('viewBox'), hotspot, fallback]);
      }
      return loaded;
    } finally {
      el.dataset.canvasCursor = original;
    }
  });
  assert.deepEqual(cursorAssets, [
    ['select', 24, 24, '0 -960 960 960', '6 2', 'default'],
    ['pan', 24, 24, '0 -960 960 960', '12 13', 'grab'],
    ['panning', 24, 24, '0 0 24 24', '12 13', 'grabbing'],
    ['pen', 24, 24, '0 -960 960 960', '5 19', 'crosshair'],
  ]);
  const selectTool = editorTools.getByRole('button', { name: 'Select tool (V)' });
  const panTool = editorTools.getByRole('button', { name: 'Pan tool (H)' });
  const disabledUndo = editorTools.getByRole('button', { name: 'Undo (Ctrl+Z)' });
  const fillTarget = button => button.locator('.symbol').evaluate(el => getComputedStyle(el).getPropertyValue('--symbol-fill').trim());
  assert.equal(await selectTool.getAttribute('aria-pressed'), 'true');
  assert.equal(await fillTarget(selectTool), '0');
  assert.equal(await panTool.locator('.symbol').getAttribute('data-symbol'), 'pan_tool');
  await panTool.hover();
  assert.equal(await fillTarget(panTool), '1');
  await gPage.mouse.move(0, 0);
  assert.equal(await fillTarget(panTool), '0');
  await disabledUndo.hover();
  assert.ok(await disabledUndo.isDisabled());
  assert.equal(await fillTarget(disabledUndo), '0');
  await gPage.emulateMedia({ reducedMotion: 'reduce' });
  await gPage.keyboard.press('Tab');
  await selectTool.focus();
  assert.equal(await fillTarget(selectTool), '1');
  assert.equal(await selectTool.locator('.symbol').evaluate(el => getComputedStyle(el).transitionDuration), '0s');
  await gPage.emulateMedia({ reducedMotion: 'no-preference' });
  await selectTool.evaluate(el => el.blur());
  await gPage.keyboard.down('Space');
  await gPage.waitForFunction(() => document.querySelector('.artboard').dataset.canvasCursor === 'pan');
  const spacePanBox = await artboard.boundingBox();
  await gPage.mouse.move(spacePanBox.x + spacePanBox.width / 2, spacePanBox.y + spacePanBox.height / 2);
  await gPage.mouse.down();
  await gPage.waitForFunction(() => document.querySelector('.artboard').dataset.canvasCursor === 'panning');
  await gPage.mouse.up();
  await gPage.keyboard.up('Space');
  await gPage.waitForFunction(() => document.querySelector('.artboard').dataset.canvasCursor === 'select');
  const toolAlignment = await editorTools.locator('[data-tool-id="select"], [data-tool-id="pan"]').evaluateAll(buttons =>
    buttons.map(button => {
      const target = button.getBoundingClientRect();
      const icon = button.querySelector('.symbol').getBoundingClientRect();
      return Math.abs((target.top + target.height / 2) - (icon.top + icon.height / 2));
    }));
  assert.ok(toolAlignment.every(delta => delta <= 1), 'Expected centered tool glyphs');

  // 1. Floating bottom EditorToolbar presence, centering, empty workbar-center, and the Design-only Pen tool.
  assert.equal(await gPage.locator('.workbar-center button').count(), 0);
  assert.equal(await editorTools.getByRole('button', { name: 'Pen Tool (P)' }).locator('[data-symbol="stylus_fountain_pen"]').count(), 1);
  const toolbarGeom = await gPage.evaluate(() => {
    const shell = document.querySelector('.canvas-stage-shell').getBoundingClientRect();
    const tb = document.querySelector('.editor-floating-toolbar').getBoundingClientRect();
    const hud = document.querySelector('.zoom-hud-group').getBoundingClientRect();
    return {
      centerDelta: Math.abs((tb.left + tb.width / 2) - (shell.left + shell.width / 2)),
      bottomGap: shell.bottom - tb.bottom,
      hudVisible: hud.width > 0 && hud.height > 0,
    };
  });
  assert.ok(toolbarGeom.centerDelta <= 2, `Expected centered floating toolbar, delta=${toolbarGeom.centerDelta}`);
  assert.ok(toolbarGeom.bottomGap >= 0 && toolbarGeom.bottomGap <= 180);
  assert.equal(toolbarGeom.hudVisible, true);

  // Shape flyout exposes quick shapes + All 27 shapes; arming Rectangle with R lets user draw on canvas & auto-returns to Select (V).
  await gPage.getByRole('button', { name: 'Add shape', exact: true }).click();
  await gPage.getByRole('menu', { name: 'Shape tools menu' }).waitFor();
  await gPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await gPage.getByRole('dialog', { name: 'Add Shape' }).getByRole('button', { name: 'Cancel' }).click();

  await gPage.keyboard.press('r');
  await gPage.waitForFunction(() => document.querySelector('[data-tool-id="shape"]')?.getAttribute('aria-pressed') === 'true');
  assert.equal(await canvasCursor(), 'crosshair');
  const artBox = await gPage.locator('.artboard').boundingBox();
  await gPage.mouse.move(artBox.x + artBox.width * 0.25, artBox.y + artBox.height * 0.35);
  await gPage.mouse.down();
  await gPage.mouse.move(artBox.x + artBox.width * 0.25 + 110, artBox.y + artBox.height * 0.35 + 80);
  await gPage.mouse.up();
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 1);
  assert.equal(await gPage.locator('[data-tool-id="select"]').getAttribute('aria-pressed'), 'true');

  // Add second shape via flyout -> All 27 shapes -> Circle and move it right so shapes don't overlap.
  await gPage.getByRole('button', { name: 'Add shape', exact: true }).click();
  await gPage.getByRole('menuitem', { name: /All 27 shapes/ }).click();
  await gPage.getByRole('button', { name: 'Select shape Circle' }).click();
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 2);
  await gPage.getByLabel('X', { exact: true }).fill('110');
  await gPage.getByLabel('Y', { exact: true }).fill('30');
  await gPage.getByLabel('Rotation', { exact: true }).fill('15');

  // Empty canvas click clears selection and opens the board controls.
  await gPage.mouse.click(artBox.x + 18, artBox.y + 18);
  await gPage.getByLabel('Board background hex value', { exact: true }).waitFor();

  // 2. Multi-selection via Shift+Click in Layers, "Mixed" inspector values, Marquee drag, and Arrow nudges.
  const rows = gPage.locator('.layer-panel .layer-item .layer-row');
  await rows.nth(0).click();
  await rows.nth(1).click({ modifiers: ['Shift'] });
  await gPage.locator('.multi-selection-box').waitFor();
  assert.equal(await gPage.getByLabel('X', { exact: true }).getAttribute('placeholder'), 'Mixed');
  assert.ok((await gPage.locator('.inspector .mixed-badge').count()) >= 1);

  // Nudge right (+1px) and Shift+Up (+10px), verify first layer's X and Y moved.
  await gPage.mouse.click(artBox.x + 18, artBox.y + 18);
  await rows.nth(0).click();
  const rectXBeforeNudge = Number(await gPage.getByLabel('X', { exact: true }).inputValue());
  const rectYBeforeNudge = Number(await gPage.getByLabel('Y', { exact: true }).inputValue());
  await gPage.keyboard.press('ArrowRight');
  await gPage.keyboard.press('Shift+ArrowUp');
  const rectXAfterNudge = Number(await gPage.getByLabel('X', { exact: true }).inputValue());
  const rectYAfterNudge = Number(await gPage.getByLabel('Y', { exact: true }).inputValue());
  assert.equal(rectXAfterNudge, rectXBeforeNudge + 1);
  assert.equal(rectYAfterNudge, rectYBeforeNudge + 10);

  // Marquee drag selection across canvas center + right area selects both shapes.
  await gPage.mouse.click(artBox.x + 18, artBox.y + 18);
  await gPage.mouse.move(artBox.x + 30, artBox.y + 30);
  await gPage.mouse.down();
  await gPage.mouse.move(artBox.x + artBox.width - 30, artBox.y + artBox.height - 30);
  await gPage.mouse.up();
  await gPage.locator('.multi-selection-box').waitFor();
  assert.equal(await gPage.locator('.layer-panel .layer-item.is-selected').count(), 2);
  assert.ok(await toolIconWidth(editorTools.getByRole('button', { name: /^Group selection/ })) >= 24);

  // 3. Group with Ctrl+G, Rename group, Collapse/Expand, Double-click canvas child select, Hover transform, & Ungroup preserving Hover world position!
  await gPage.keyboard.press('ControlOrMeta+g');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 3);
  assert.ok(await toolIconWidth(editorTools.getByRole('button', { name: /^Ungroup/ })) >= 24);
  const groupRow = gPage.locator('.layer-panel .layer-item').first();
  await groupRow.locator('.layer-row').dblclick();
  const renameInput = gPage.locator('.layer-rename-input');
  await renameInput.fill('CardGroup');
  await renameInput.press('Enter');
  await gPage.getByRole('button', { name: 'Collapse CardGroup', exact: true }).click();
  assert.equal(await gPage.locator('.layer-panel .layer-item').count(), 1);
  await gPage.getByRole('button', { name: 'Expand CardGroup', exact: true }).click();
  assert.equal(await gPage.locator('.layer-panel .layer-item').count(), 3);

  // Double-click group on canvas -> enters group and selects child independently.
  const firstChildBox = await gPage.locator('.artboard .canvas-layer:not(.is-group)').first().boundingBox();
  await gPage.mouse.dblclick(firstChildBox.x + firstChildBox.width / 2, firstChildBox.y + firstChildBox.height / 2);
  await gPage.locator('.artboard .canvas-layer.is-entered-group').waitFor();
  await gPage.getByLabel('Fill hex value', { exact: true }).waitFor();

  // Select CardGroup, add Hover state, rotate & scale CardGroup, record settled child world rect, then Ungroup (Ctrl+Shift+G) and assert world rect preserved!
  await gPage.locator('.layer-panel .layer-item').first().locator('.layer-row').click();
  await gPage.locator('.state-add-btn').click();
  await gPage.getByLabel('Rotation', { exact: true }).fill('30');
  await gPage.getByLabel('Scale', { exact: true }).fill('1.25');
  await gPage.getByLabel('Layer opacity', { exact: true }).fill('75');
  await gPage.getByLabel('Layer opacity', { exact: true }).blur();
  const waitForSettledFirstChild = async () => {
    let prev = await gPage.locator('.artboard .canvas-layer:not(.is-group)').first().boundingBox();
    for (let i = 0; i < 12; i++) {
      await gPage.waitForTimeout(80);
      const curr = await gPage.locator('.artboard .canvas-layer:not(.is-group)').first().boundingBox();
      if (
        prev &&
        curr &&
        Math.abs(curr.x - prev.x) < 0.25 &&
        Math.abs(curr.y - prev.y) < 0.25 &&
        Math.abs(curr.width - prev.width) < 0.25 &&
        Math.abs(curr.height - prev.height) < 0.25
      ) {
        return curr;
      }
      prev = curr;
    }
    return prev;
  };
  const childRectBeforeUngroup = await waitForSettledFirstChild();
  await gPage.keyboard.press('ControlOrMeta+Shift+g');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 2);
  const childRectAfterUngroup = await waitForSettledFirstChild();
  assert.ok(
    Math.abs(childRectBeforeUngroup.x - childRectAfterUngroup.x) <= 2 &&
      Math.abs(childRectBeforeUngroup.y - childRectAfterUngroup.y) <= 2 &&
      Math.abs(childRectBeforeUngroup.width - childRectAfterUngroup.width) <= 2,
    `Ungroup altered child Hover world geometry: before=${JSON.stringify(childRectBeforeUngroup)} after=${JSON.stringify(childRectAfterUngroup)}`,
  );

  // 4. Alt+Drag duplication + Ctrl+D step-and-repeat + Copy/Paste + Delete + Undo/Redo.
  await gPage.locator('.layer-panel .layer-item').first().locator('.layer-row').click();
  const dragBox = await gPage.locator('.artboard .canvas-layer').first().boundingBox();
  await gPage.mouse.move(dragBox.x + dragBox.width / 2, dragBox.y + dragBox.height / 2);
  await gPage.keyboard.down('Alt');
  await gPage.mouse.down();
  await gPage.mouse.move(dragBox.x + dragBox.width / 2 + 40, dragBox.y + dragBox.height / 2 + 24);
  await gPage.mouse.up();
  await gPage.keyboard.up('Alt');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 3);

  await gPage.keyboard.press('ControlOrMeta+d');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 4);

  await gPage.keyboard.press('ControlOrMeta+c');
  await gPage.keyboard.press('ControlOrMeta+v');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 5);

  await gPage.keyboard.press('Delete');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 4);

  await gPage.keyboard.press('ControlOrMeta+z');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 5);
  await gPage.keyboard.press('ControlOrMeta+Shift+z');
  await gPage.waitForFunction(() => document.querySelectorAll('.layer-panel .layer-item').length === 4);

  // 5. Shortcut isolation during inline rename & Preview mode.
  await gPage.locator('.layer-panel .layer-item').first().locator('.layer-row').dblclick();
  await gPage.locator('.layer-rename-input').fill('v h r');
  await gPage.keyboard.press('Backspace');
  assert.equal(await gPage.locator('[data-tool-id="select"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await gPage.locator('.layer-panel .layer-item').count(), 4);
  await gPage.locator('.layer-rename-input').press('Enter');

  await gPage.getByRole('button', { name: 'Preview', exact: true }).click();
  assert.equal(await artboard.getAttribute('data-canvas-cursor'), null);
  assert.equal(await gPage.locator('.editor-floating-toolbar').count(), 0);
  assert.equal(await gPage.locator('.zoom-hud-group').count(), 0);
  await gPage.keyboard.press('ControlOrMeta+g');
  await gPage.keyboard.press('Delete');
  assert.equal(await gPage.locator('.layer-panel .layer-item').count(), 4);
  await gPage.getByRole('button', { name: 'Design', exact: true }).click();

  // 6. Viewport Zoom & Pan (Hand tool H, Ctrl+Scroll cursor-centered zoom, HUD Fit/Sel/Reset, accurate drag at 200% zoom, Export isolation, Mobile 375px).
  await gPage.locator('.layer-panel .layer-item').first().locator('.layer-row').click();
  const xBeforePan = await gPage.getByLabel('X', { exact: true }).inputValue();
  const yBeforePan = await gPage.getByLabel('Y', { exact: true }).inputValue();

  await gPage.keyboard.press('h');
  await gPage.waitForFunction(() => document.querySelector('[data-tool-id="pan"]')?.getAttribute('aria-pressed') === 'true');
  assert.match(await canvasCursor(), /^url\(.+\) 12 13, grab$/);
  await gPage.mouse.move(artBox.x + artBox.width / 2, artBox.y + artBox.height / 2);
  await gPage.mouse.down();
  await gPage.waitForFunction(() => document.querySelector('.artboard').dataset.canvasCursor === 'panning');
  assert.match(await canvasCursor(), /^url\(.+\) 12 13, grabbing$/);
  await gPage.mouse.move(artBox.x + artBox.width / 2 + 70, artBox.y + artBox.height / 2 + 40);
  await gPage.mouse.up();
  await gPage.waitForFunction(() => document.querySelector('.artboard').dataset.canvasCursor === 'pan');
  assert.equal(await gPage.getByLabel('X', { exact: true }).inputValue(), xBeforePan);
  assert.equal(await gPage.getByLabel('Y', { exact: true }).inputValue(), yBeforePan);

  // Ctrl+Wheel off-center cursor zoom keeps world origin delta anchored around pointer
  const vpTransformBeforeWheel = await gPage.locator('.canvas-viewport').evaluate(el => el.style.transform);
  await gPage.evaluate(() => {
    const el = document.querySelector('.artboard');
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      deltaY: -240,
      clientX: r.left + r.width * 0.72,
      clientY: r.top + r.height * 0.3,
    }));
  });
  await gPage.waitForFunction(() => !document.querySelector('.zoom-hud-pct')?.textContent?.includes('100%'));
  const vpTransformAfterWheel = await gPage.locator('.canvas-viewport').evaluate(el => el.style.transform);
  assert.notEqual(vpTransformAfterWheel, vpTransformBeforeWheel);

  // Reset to 100%, zoom in to ~156% / Fit artwork / Zoom to selection, and verify Export TSX omits editor chrome.
  await gPage.locator('.zoom-hud-pct').click();
  await gPage.waitForFunction(() => document.querySelector('.zoom-hud-pct')?.textContent?.trim() === '100%');
  await gPage.getByRole('button', { name: 'Fit artwork', exact: true }).click();
  await gPage.getByRole('button', { name: 'Zoom to selection', exact: true }).click();
  await gPage.locator('.zoom-hud-pct').click();

  await gPage.keyboard.press('v');
  await gPage.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await gPage.getByRole('button', { name: 'Zoom in', exact: true }).click();
  const topmostBox = await gPage.locator('.artboard .canvas-layer:not(.is-group)').last().boundingBox();
  // Select the topmost layer explicitly before measuring its X delta across a 50px screen drag.
  await gPage.mouse.click(topmostBox.x + topmostBox.width / 2, topmostBox.y + topmostBox.height / 2);
  const xBeforeZoomMove = Number(await gPage.getByLabel('X', { exact: true }).inputValue());
  await gPage.mouse.move(topmostBox.x + topmostBox.width / 2, topmostBox.y + topmostBox.height / 2);
  await gPage.mouse.down();
  await gPage.mouse.move(topmostBox.x + topmostBox.width / 2 + 50, topmostBox.y + topmostBox.height / 2);
  await gPage.mouse.up();
  const xAfterZoomMove = Number(await gPage.getByLabel('X', { exact: true }).inputValue());
  // Under ~1.5625x zoom, a 50px screen drag moves canvas X by ~32px (definitely < 45px, > 20px).
  const dxCanvas = xAfterZoomMove - xBeforeZoomMove;
  assert.ok(dxCanvas > 20 && dxCanvas < 45, `Expected zoom-scaled canvas delta (~32px), got ${dxCanvas}`);

  await gPage.getByRole('button', { name: 'Export code', exact: true }).click();
  const gExportCode = await gPage.getByRole('dialog').locator('.export-code-box code').textContent();
  assert.equal(/editor-floating-toolbar|zoom-hud-group|multi-selection-box|marquee-selection-box|data-canvas-cursor|Material Symbols Outlined/.test(gExportCode), false);
  await gPage.keyboard.press('Escape');

  // Mobile 375px check on floating toolbar & layout overflow
  await gPage.setViewportSize({ width: 375, height: 667 });
  await gPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const mobileBatch2 = await gPage.evaluate(() => {
    const tb = document.querySelector('.editor-floating-toolbar').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      tbLeft: tb.left,
      tbRight: tb.right,
      vw: window.innerWidth,
    };
  });
  assert.ok(mobileBatch2.overflow <= 0, `Mobile Batch 2 horizontal overflow: ${mobileBatch2.overflow}`);
  assert.ok(mobileBatch2.tbLeft >= 0 && mobileBatch2.tbRight <= mobileBatch2.vw, `Floating toolbar clipped on mobile: ${JSON.stringify(mobileBatch2)}`);

  assert.deepEqual(gErrors, [], `Unexpected page errors in Phase 3 Batch 2 E2E: ${JSON.stringify(gErrors)}`);
  await gCtx.close();

  const touchContext = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, deviceScaleFactor: 2 });
  await touchContext.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const touchPage = await touchContext.newPage();
  await touchPage.goto(origin + '/#playground');
  const touchPan = touchPage.getByRole('button', { name: 'Pan tool (H)' });
  await touchPan.tap();
  assert.equal(await touchPan.getAttribute('aria-pressed'), 'true');
  assert.equal(await touchPage.locator('.artboard').getAttribute('data-canvas-cursor'), 'pan');
  await checkRenderedSymbols(touchPage);
  await touchContext.close();

  console.log('Passed: Phase 3 Batch 2 Floating Toolbar, Multi-Selection, Nested Groups, Duplication, Clipboard, Undo/Redo, Shortcut Isolation & Viewport Zoom/Pan.');
} finally {
  await browser?.close();
  await site.close();
}
