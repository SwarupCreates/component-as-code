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
  // Verify empty initial drawing board.
  assert.equal(await page.locator('.layer-item').count(), 0);
  assert.equal(await page.locator('.state-option').count(), 1);
  await page.locator('.empty-board-hint').waitFor();

  await button('Add shape').click();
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

  // Verify Saved Components persistence (Exported badge, New blank board reset, Reopen saved component).
  await page.setViewportSize({ width: 1280, height: 900 });
  await button('Design').click();
  await page.getByRole('button', { name: 'Saved components (1)' }).click();
  const savedDialog = page.getByRole('dialog');
  await savedDialog.getByText('Exported TSX').waitFor();
  await savedDialog.getByRole('button', { name: 'New blank board' }).click();
  assert.equal(await page.locator('.layer-item').count(), 0);
  assert.equal(await page.locator('.state-option').count(), 1);
  await page.getByRole('button', { name: 'Saved components (1)' }).click();
  await savedDialog.getByRole('button', { name: 'Open Untitled' }).click();
  assert.equal(await page.locator('.layer-item').count(), 2);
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
  await button('Anime.js').click();
  await button('Export code').click();
  const dialog = page.getByRole('dialog');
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

  await page.setViewportSize({ width: 375, height: 667 });
  await button('Open navigation').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Component Library' }).click();
  await page.locator('.library-page').waitFor();
  console.log('Passed: Prototype triggers/delays, Curve/Spring editors, Anime.js & CSS exports, standalone parity, header & mobile nav.');
} finally {
  await browser?.close();
  await site.close();
}
