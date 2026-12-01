import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webkit } from 'playwright-core';
import { preview } from 'vite';

// Exercise the built site, including its real HTTP headers and popup handoff.
const site = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
let browser;
try {
  browser = await webkit.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  const page = await context.newPage();
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(origin + '/#library');
  await page.locator('.nav-shell').waitFor();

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
  await page.locator('.empty-board-hint').waitFor();
  // Verify empty initial drawing board.
  assert.equal(await page.locator('.layer-item').count(), 0);
  assert.equal(await page.locator('.state-option').count(), 1);
  const emptyOriginDelta = await page.evaluate(() => {
    const dot = document.querySelector('.origin-dot').getBoundingClientRect();
    const comp = document.querySelector('.artboard > .composition-root').getBoundingClientRect();
    const hint = document.querySelector('.empty-board-hint').getBoundingClientRect();
    const dotX = dot.left + dot.width / 2;
    const dotY = dot.top + dot.height / 2;
    return {
      compDx: Math.abs(comp.left - dotX),
      compDy: Math.abs(comp.top - dotY),
      hintDx: Math.abs((hint.left + hint.width / 2) - dotX),
      hintDy: Math.abs((hint.top + hint.height / 2) - dotY),
    };
  });
  assert.ok(emptyOriginDelta.compDx <= 1 && emptyOriginDelta.compDy <= 1, `Expected centered empty origin, got ${JSON.stringify(emptyOriginDelta)}`);
  assert.ok(emptyOriginDelta.hintDx <= 1 && emptyOriginDelta.hintDy <= 1, `Expected centered empty hint, got ${JSON.stringify(emptyOriginDelta)}`);

  // Verify Phase 1 Batch 1 layout, state card alignment, and save status behavior.
  assert.equal(await page.locator('.layer-panel .panel-head button').count(), 0);
  const blankSaveStatus = await page.locator('.save-status-btn').getAttribute('data-save-status');
  assert.equal(blankSaveStatus, 'unsaved');
  const orderCheck = await page.evaluate(() => {
    const kids = [...document.querySelector('.workbar-left').children];
    const nameIdx = kids.findIndex(el => el.classList.contains('file-name-btn'));
    const newIdx = kids.findIndex(el => el.classList.contains('workbar-new-btn'));
    const saveIdx = kids.findIndex(el => el.classList.contains('save-status-btn'));
    return { nameIdx, newIdx, saveIdx };
  });
  assert.equal(orderCheck.newIdx, orderCheck.nameIdx + 1);
  assert.equal(orderCheck.saveIdx, orderCheck.newIdx + 1);
  const centerDelta = await page.evaluate(() => {
    const bar = document.querySelector('.workbar').getBoundingClientRect();
    const mid = document.querySelector('.workbar-center').getBoundingClientRect();
    return Math.abs((mid.left + mid.width / 2) - (bar.left + bar.width / 2));
  });
  assert.ok(centerDelta <= 2, `Expected centered toolbar actions, got delta ${centerDelta}`);

  await button('Add shape').click();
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
  await page.locator('.layer-item').first().locator('.layer-row').click();
  const reselectTransform = await page.evaluate(() => getComputedStyle(document.querySelector('.shape-insert-wrap')).transform);
  assert.ok(reselectTransform === 'none' || reselectTransform === 'matrix(1, 0, 0, 1, 0, 0)');
  await page.waitForFunction(() => document.querySelector('.save-status-btn')?.getAttribute('data-save-status') === 'saved');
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
  const fillSelect = iconsDialog.getByLabel('Fill style');
  assert.equal(await fillSelect.inputValue(), 'outline');
  await roundedBtn.click();
  assert.equal(await roundedBtn.getAttribute('aria-pressed'), 'true');
  await fillSelect.selectOption('filled');
  assert.equal(await fillSelect.inputValue(), 'filled');
  assert.equal(await roundedBtn.getAttribute('aria-pressed'), 'true');
  await sharpBtn.click();
  assert.equal(await sharpBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(await fillSelect.inputValue(), 'filled');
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
  await page.getByLabel('State name', { exact: true }).fill('Hover');
  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await button('Add interaction').click();
  await page.getByLabel('Interaction trigger').last().selectOption('while-hovering');
  await page.getByLabel('Destination state').last().selectOption({ label: 'Hover' });

  await button('Hover').click();
  await button('Add state').click();
  await page.getByRole('tab', { name: 'Prototype' }).click();
  await page.getByLabel('State name', { exact: true }).fill('Selected');
  await page.getByRole('tab', { name: 'Design' }).click();
  await page.locator('.layer-panel .root-row').click();
  await page.getByLabel('Rotation', { exact: true }).fill('0');
  await page.locator('.layer-item').first().locator('.layer-row').click();
  await page.getByLabel('Fill hex value', { exact: true }).fill('#abcfab');

  await page.getByRole('button', { name: /Edit Default interactions/ }).click();
  await button('Add interaction').click();
  await page.getByLabel('Interaction trigger').last().selectOption('on-click');
  await page.getByLabel('Destination state').last().selectOption({ label: 'Selected' });

  await page.getByRole('button', { name: /Edit Hover interactions/ }).click();
  await button('Add interaction').click();
  await page.getByLabel('Interaction trigger').last().selectOption('on-click');
  await page.getByLabel('Destination state').last().selectOption({ label: 'Selected' });

  await page.getByRole('button', { name: /Edit Selected interactions/ }).click();
  await button('Add interaction').click();
  await page.getByLabel('Interaction trigger').last().selectOption('on-click');
  await page.getByLabel('Destination state').last().selectOption({ label: 'Default' });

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
    const svgRect = delBtn.querySelector('svg').getBoundingClientRect();
    return {
      heightDiff: Math.abs(stateRect.height - addRect.height),
      plusAboveLabel: addIconRect.bottom <= addLabelRect.top + 1,
      dx: Math.abs((svgRect.left + svgRect.width / 2) - (delRect.left + delRect.width / 2)),
      dy: Math.abs((svgRect.top + svgRect.height / 2) - (delRect.top + delRect.height / 2)),
    };
  });
  assert.ok(dockMetrics.heightDiff <= 2, `Expected matching Add State height, diff=${dockMetrics.heightDiff}`);
  assert.ok(dockMetrics.plusAboveLabel, 'Expected plus slot above Add state label');
  assert.ok(dockMetrics.dx <= 1 && dockMetrics.dy <= 1, `Expected centered delete cross, dx=${dockMetrics.dx}, dy=${dockMetrics.dy}`);
  await page.waitForFunction(() => document.querySelector('.save-status-btn')?.getAttribute('data-save-status') === 'saved');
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
  await page.getByRole('button', { name: /^Saved components \(1\)/ }).click();
  const savedDialog = page.getByRole('dialog');
  await savedDialog.getByText('Exported TSX').waitFor();
  await savedDialog.getByRole('button', { name: 'New blank board' }).click();
  assert.equal(await page.locator('.layer-item').count(), 0);
  assert.equal(await page.locator('.state-option').count(), 1);
  await page.getByRole('button', { name: /^Saved components \(1\)/ }).click();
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
  await page.waitForFunction(() => document.querySelector('.save-status-btn')?.getAttribute('data-save-status') === 'error');
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__origSetItem;
  });
  await page.getByRole('button', { name: /File name:/ }).click();
  await page.getByLabel('Component file name').fill('Very Long Component Studio Name');
  await page.getByLabel('Component file name').press('Enter');
  await page.waitForFunction(() => document.querySelector('.save-status-btn')?.getAttribute('data-save-status') === 'saved');
  const longTitleCenterDelta = await page.evaluate(() => {
    const bar = document.querySelector('.workbar').getBoundingClientRect();
    const mid = document.querySelector('.workbar-center').getBoundingClientRect();
    return Math.abs((mid.left + mid.width / 2) - (bar.left + bar.width / 2));
  });
  assert.ok(longTitleCenterDelta <= 2, `Expected centered toolbar independent of title width, got ${longTitleCenterDelta}`);
  await page.getByRole('button', { name: /File name:/ }).click();
  await page.getByLabel('Component file name').fill('Untitled');
  await page.getByLabel('Component file name').press('Enter');
  await page.waitForFunction(() => document.querySelector('.save-status-btn')?.getAttribute('data-save-status') === 'saved');

  // Verify Root offset indicator and Center Root action when inspecting a child layer.
  await page.locator('.layer-panel .root-row').click();
  await page.getByLabel('Y', { exact: true }).fill('80');
  await page.locator('.layer-item').first().locator('.layer-row').click();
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
  await page.getByLabel('Interaction trigger').last().selectOption('key-gamepad');
  await button('Capture key or gamepad button').last().click();
  await page.keyboard.press('k');
  await page.getByLabel('Destination state').last().selectOption({ label: 'State 4' });
  await page.getByLabel('Transition easing').last().selectOption('custom-bezier');
  await page.locator('.bezier-tuple-input').last().waitFor();
  await page.getByLabel('Transition easing').last().selectOption('custom-spring');
  await page.getByLabel('Spring stiffness').last().fill('240');
  await page.getByLabel('State entry delay ms').fill('30');
  await button('Preview').click();
  await page.keyboard.press('k');
  await editorCard.locator(':scope > [style*="rotate(-15deg)"]').waitFor({ state: 'attached' });

  await button('Design').click();
  // Verify Batch 4 TechStackLogo integration in engine selector, ExportModal, and light/dark inversion.
  assert.equal(await page.locator('.engine-pills [data-tech-id="framer-motion"] svg').count(), 1);
  assert.equal(await page.locator('.engine-pills [data-tech-id="animejs"].is-fallback svg').count(), 1);
  assert.equal(await page.locator('.engine-pills [data-tech-id="css"] svg').count(), 1);
  assert.equal(await page.locator('[data-tech-id="angular"]').count(), 0);

  // Inverted Motion pill uses 'dark' (white) SVG in Light mode and 'light' (dark) SVG in Dark mode.
  assert.equal(await page.locator('.nav-right .theme-switcher').count(), 0);
  await page.getByRole('button', { name: 'Framer Motion' }).first().click();
  await button('Personalize theme').click();
  await button('Dark theme').click();
  await page.keyboard.press('Escape');
  await button('Export code').click();
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.getByRole('group', { name: 'Export animation engine' }).locator('[data-tech-id="framer-motion"]').getAttribute('data-tech-variant'), 'light');
  await page.keyboard.press('Escape');
  await button('Personalize theme').click();
  await button('Light theme').click();
  await page.keyboard.press('Escape');
  await button('Anime.js').click();
  await button('Export code').click();
  assert.equal(await dialog.locator('[data-tech-id="react"] svg').count(), 2);
  assert.equal(await dialog.locator('[data-tech-id="typescript"] svg').count(), 1);
  assert.equal(await dialog.locator('[data-tech-id="animejs"].is-fallback svg').count(), 1);
  assert.equal(await dialog.getByRole('group', { name: 'Export animation engine' }).locator('[data-tech-id="framer-motion"]').getAttribute('data-tech-variant'), 'light');
  await button('Framer Motion').last().click();
  assert.equal(await dialog.getByRole('group', { name: 'Export animation engine' }).locator('[data-tech-id="framer-motion"]').getAttribute('data-tech-variant'), 'dark');
  await button('Anime.js').last().click();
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

  await dialog.getByRole('button', { name: 'CSS', exact: true }).click();
  const cssCode = await dialog.locator('.export-code-box code').textContent();
  assert.ok(!cssCode.includes('framer-motion') && !cssCode.includes('animejs'), 'Expected zero-dep CSS export');
  await page.keyboard.press('Escape');

  // Verify Batch 3: continuous hamburger X animation, rapid toggle, mobile nav harmony, sticky header & reduced motion.
  await page.setViewportSize({ width: 375, height: 667 });
  const hamburgerFrames = await page.evaluate(async () => {
    const btn = document.querySelector('.mobile-menu');
    btn.click();
    const samples = [];
    const started = performance.now();
    while (performance.now() - started < 550) {
      const top = document.querySelector('.hamburger-line-top');
      const mid = document.querySelector('.hamburger-line-mid');
      samples.push({
        topTransform: getComputedStyle(top).transform,
        midOpacity: Number(getComputedStyle(mid).opacity),
      });
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    return samples;
  });
  assert.ok(hamburgerFrames.some(f => f.midOpacity > 0.05 && f.midOpacity < 0.95), 'Expected continuous hamburger spring opacity transition');
  assert.ok(hamburgerFrames.at(-1).midOpacity < 0.05, 'Expected middle hamburger bar hidden when open');
  assert.ok(hamburgerFrames.at(-1).topTransform !== 'none', 'Expected rotated top bar when open');

  const mobileNavMetrics = await page.evaluate(() => {
    const links = [...document.querySelectorAll('nav a')];
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      styles: links.map(a => {
        const s = getComputedStyle(a);
        const r = a.getBoundingClientRect();
        return {
          text: a.textContent.trim(),
          borderTop: s.borderTopWidth,
          height: Math.round(r.height),
          current: a.getAttribute('aria-current'),
        };
      }),
    };
  });
  assert.ok(mobileNavMetrics.overflow <= 0, `Expected zero mobile overflow with nav open, got ${mobileNavMetrics.overflow}px`);
  assert.ok(mobileNavMetrics.styles.every(s => s.borderTop === '1px'), `Expected consistent 1px link cards on mobile: ${JSON.stringify(mobileNavMetrics.styles)}`);
  assert.equal(mobileNavMetrics.styles.find(s => s.current === 'page')?.text.includes('Playground'), true);

  // Rapid repeated toggle closes cleanly back to resting state.
  await button('Close navigation').click();
  await button('Open navigation').click();
  await button('Close navigation').click();
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.hamburger-line-mid')).opacity) > 0.98);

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
  await pPage.getByRole('button', { name: 'Midnight' }).click();
  await pPage.getByRole('button', { name: 'Dark theme' }).click();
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
  await pPage.getByRole('button', { name: 'Select shape Rectangle' }).click();
  await pPage.locator('.shape-surface').first().waitFor();
  const baselineShapeFill = await pPage.evaluate(() => getComputedStyle(document.querySelector('.shape-surface')).backgroundColor);
  const baselineArtboardBg = await pPage.evaluate(() => getComputedStyle(document.querySelector('.artboard')).backgroundColor);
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
  assert.ok(!reloadUrls.some(u => u.includes('material-color-utilities')), 'Expected persisted custom theme reload with zero lazy chunk fetch');

  // User artboard, shape fill, and TSX export remain 100% isolated under custom theme + dark appearance.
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
    const panelGlyphs = [...panel.querySelectorAll('svg.editor-svg-glyph')];
    return {
      dotCount: document.querySelectorAll('.personalize-fab-dot').length,
      panelSymbolCount: panel.querySelectorAll('.symbol').length,
      panelGlyphCount: panelGlyphs.length,
      fabSymWidthOk: fabSymRect.width <= fabFs * 1.35,
      footWidthDiff: Math.abs(foot.getBoundingClientRect().width - panel.clientWidth),
    };
  });
  assert.equal(panelUiAudit.dotCount, 0);
  assert.equal(panelUiAudit.panelSymbolCount, 0);
  assert.ok(panelUiAudit.panelGlyphCount >= 6);
  assert.equal(panelUiAudit.fabSymWidthOk, true, `Expected single square ligature for palette FAB: ${JSON.stringify(panelUiAudit)}`);
  assert.ok(panelUiAudit.footWidthDiff <= 2, `Expected full-width personalize-foot: ${JSON.stringify(panelUiAudit)}`);

  // Mobile viewport check (375x667): panel fits viewport cleanly with zero horizontal overflow.
  await pPage.setViewportSize({ width: 375, height: 667 });
  const mobilePersonalize = await pPage.evaluate(() => {
    const panel = document.querySelector('.personalize-panel').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      left: panel.left,
      right: panel.right,
      top: panel.top,
      bottom: panel.bottom,
      vw: window.innerWidth,
      vh: window.innerHeight,
    };
  });
  assert.ok(mobilePersonalize.overflow <= 0, `Mobile overflow with Personalize open: ${mobilePersonalize.overflow}`);
  assert.ok(mobilePersonalize.left >= 0 && mobilePersonalize.right <= mobilePersonalize.vw);
  assert.ok(mobilePersonalize.top >= 0 && mobilePersonalize.bottom <= mobilePersonalize.vh);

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

  // Clicking Add shape opens the ShapeModal (instead of directly inserting a rectangle).
  await sButton('Add shape').click();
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
  await shapeDialog.waitFor();
  await shapeDialog.getByRole('button', { name: 'All' }).click();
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
  await sPage.getByLabel('Shape type').selectOption('hexagon');
  await sPage.getByLabel('Sides', { exact: true }).waitFor();

  // Insert Curved line: hides Fill group, exposes Y1/X1/Curve X/Curve Y.
  await sButton('Add shape').click();
  await shapeDialog.waitFor();
  await shapeDialog.getByRole('button', { name: 'Lines & curves' }).click();
  assert.equal(await shapeDialog.locator('.shape-modal-tile').count(), 6);
  await shapeDialog.getByRole('button', { name: 'Select shape Curved line' }).click();
  assert.equal(await sPage.locator('.layer-item').count(), 2);
  assert.equal(await sPage.getByLabel('Fill hex value').count(), 0);
  await sPage.getByLabel('Curve X', { exact: true }).waitFor();

  // Reload persistence check preserves vector shapes & custom types cleanly.
  await sPage.waitForFunction(() => document.querySelector('.save-status-btn')?.getAttribute('data-save-status') === 'saved');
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
} finally {
  await browser?.close();
  await site.close();
}
