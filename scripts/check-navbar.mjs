import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webkit } from 'playwright-core';
import { preview } from 'vite';

const reference = await readFile(new URL('./fixtures/CACLogoAnimation1.tsx', import.meta.url), 'utf8');
const component = await readFile(new URL('../src/components/AnimatedCACLogo.tsx', import.meta.url), 'utf8');

function section(source, start, end) {
  const startIndex = source.indexOf(start);
  const endIndex = source.indexOf(end, startIndex);
  assert.notEqual(startIndex, -1, `Missing source marker: ${start}`);
  assert.notEqual(endIndex, -1, `Missing source marker: ${end}`);
  return source.slice(startIndex, endIndex).replaceAll('\r\n', '\n');
}

const authoredStates = 'const states: StateSpec[] = [';
const controller = 'const [activeStateId, setActiveStateId]';
const authoredFrames = 'const rootStates: Record<string, RootFrame> = {';
const frameRuntime = 'const layerCssTiming';
assert.equal(section(component, authoredStates, controller), section(reference, authoredStates, controller));
assert.equal(section(component, authoredFrames, frameRuntime), section(reference, authoredFrames, frameRuntime));
assert.deepEqual(
  [...section(reference, authoredStates, controller).matchAll(/"name": "([^"]+)"/g)].map(match => match[1]),
  ['Default', 'State 2', 'State 3', 'State 4', 'State 5', 'State 6', 'State 7', 'State 8', 'State 9'],
);
assert.deepEqual(
  [...section(reference, authoredStates, controller).matchAll(/"delayMs": (\d+)/g)].map(match => Number(match[1])),
  [500, 500, 500, 400, 300, 300, 300, 400],
);

const app = await preview({ preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  const origin = `http://127.0.0.1:${app.httpServer.address().port}`;
  browser = await webkit.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'no-preference',
  });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  await context.addInitScript(() => {
    Math.random = () => 0.5;
  });
  const page = await context.newPage();
  await page.clock.install({ time: new Date('2024-01-01T00:00:00') });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto(origin + '/#library');
  const mark = page.locator('.brand-mark');
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoPlaying === 'true');
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoPlaying === 'false');
  await page.locator('.cac-startup').waitFor({state:'hidden'});
  await mark.waitFor();
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoReady === 'true');
  assert.equal(await mark.getAttribute('data-cac-logo-state'), 'state-default');
  assert.equal(await mark.getAttribute('data-cac-logo-playing'), 'false');
  assert.equal(await mark.locator('button').count(), 0, 'Navbar link must not contain a nested button');

  const frameBounds = await mark.boundingBox();
  const assertArtworkFits = async label => {
    const markBounds = await mark.boundingBox();
    const artworkBounds = await mark.locator('.brand-animation-scene svg').evaluateAll(elements =>
      elements.map(element => {
        const bounds = element.getBoundingClientRect();
        return { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom };
      }),
    );
    for (const bounds of artworkBounds) {
      assert.ok(bounds.left >= markBounds.x - 1 && bounds.right <= markBounds.x + markBounds.width + 1, `Logo artwork fits horizontally (${label})`);
      assert.ok(bounds.top >= markBounds.y - 1 && bounds.bottom <= markBounds.y + markBounds.height + 1, `Logo artwork fits vertically (${label})`);
    }
  };
  for (const width of [240, 260, 280, 320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await mark.boundingBox();
    assert.ok(bounds.width > 0 && bounds.height > 0, `Navbar logo has a size at ${width}px`);
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, `Navbar logo remains in viewport at ${width}px`);
    if (width === 375) {
      const shell = await page.locator('.nav-shell').boundingBox();
      assert.ok(Math.abs(bounds.width - 33.6) <= 0.5, `Mobile navbar logo grows to 2.1rem: ${bounds.width}px`);
      assert.ok(Math.abs(shell.x - 16) <= 0.5, `Mobile navbar starts with 16px inset: ${shell.x}px`);
    }
    await assertArtworkFits(`${width}px`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  assert.deepEqual(await mark.boundingBox(), frameBounds, 'Responsive checks must not alter the logo box');

  await page.getByRole('button', { name: 'Personalize theme' }).click();
  const initialThemeColor = await mark.evaluate(element => getComputedStyle(element).color);
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  const darkThemeColor = await mark.evaluate(element => getComputedStyle(element).color);
  const animatedStroke = await mark.locator('.brand-animation-scene svg path').first()
    .evaluate(element => getComputedStyle(element).stroke);
  assert.notEqual(darkThemeColor, initialThemeColor, 'Theme switch must change navbar logo color');
  assert.equal(animatedStroke, darkThemeColor, 'Authored logo strokes inherit the active theme color');
  await page.getByRole('button', { name: 'Light theme' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');

  await mark.hover();
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoState === 'state-mx93bltb-3');
  await page.mouse.move(0, 0);
  await mark.hover();
  assert.equal(await mark.getAttribute('data-cac-logo-state'), 'state-mx93bltb-3', 'Triggers during playback must not restart it');
  await page.mouse.move(0, 0);
  const sequence = [
    [500, 'state-mx93cnq4-5'],
    [500, 'state-mx93d523-6'],
    [500, 'state-mx93dv48-7'],
    [400, 'state-mx93e6zb-8'],
    [300, 'state-mx93gqfh-9'],
    [300, 'state-mx93h6ej-10'],
    [300, 'state-mx93i6of-11'],
    [400, 'state-default'],
  ];
  for (const [delay, state] of sequence) {
    await page.clock.runFor(delay);
    assert.equal(await mark.getAttribute('data-cac-logo-state'), state, `Expected state ${state} after ${delay} ms`);
    await assertArtworkFits(state);
    if (['state-mx93e6zb-8', 'state-mx93h6ej-10'].includes(state)) {
      for (const eyeIndex of [3, 4]) {
        const eye = mark.locator('.brand-animation-scene svg').nth(eyeIndex);
        assert.equal(await eye.locator('path').first().evaluate(path => getComputedStyle(path).stroke), 'none');
        const trim = eye.locator('.shape-trim-stroke');
        const trimStyle = await trim.evaluate(path => ({
          computedStroke: getComputedStyle(path).stroke,
          inlineStroke: path.style.stroke,
          dash: getComputedStyle(path).strokeDasharray,
          visibility: getComputedStyle(path).visibility,
        }));
        assert.equal(trimStyle.computedStroke, 'rgba(0, 0, 0, 0)', `${state} must preserve the authored closed-eye trim: ${JSON.stringify(trimStyle)}`);
      }
    }
    if (['state-mx93gqfh-9', 'state-mx93i6of-11'].includes(state)) {
      for (const eyeIndex of [3, 4]) {
        const eye = mark.locator('.brand-animation-scene svg').nth(eyeIndex);
        assert.equal(await eye.locator('path').first().evaluate(path => getComputedStyle(path).stroke), 'none');
        assert.equal(
          await eye.locator('.shape-trim-stroke').evaluate(path => getComputedStyle(path).stroke),
          await mark.evaluate(element => getComputedStyle(element).color),
          `${state} must restore the theme-colored open-eye trim`,
        );
      }
    }
  }
  await page.clock.runFor(800);
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoPlaying === 'false');
  assert.deepEqual(await mark.boundingBox(), frameBounds, 'Playback must not cause navbar layout shift');

  await page.clock.runFor(209999);
  assert.equal(await mark.getAttribute('data-cac-logo-state'), 'state-default', 'Autoplay must respect its randomized idle delay');
  await page.clock.runFor(1);
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoState === 'state-mx93bltb-3');
  assert.equal(await mark.getAttribute('data-cac-logo-playing'), 'true');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(240000);
  assert.equal(await mark.getAttribute('data-cac-logo-state'), 'state-mx93bltb-3', 'Hidden tabs must suspend playback');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(4000);
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoPlaying === 'false');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('.brand-mark')?.dataset.cacLogoState === 'state-default');
  await mark.hover();
  await page.clock.runFor(240000);
  assert.equal(await mark.getAttribute('data-cac-logo-state'), 'state-default', 'Reduced motion must keep the logo static');
  assert.deepEqual(pageErrors, [], `Unexpected navbar page errors: ${JSON.stringify(pageErrors)}`);

  await context.close();
  console.log('Passed: navbar branding, authored animation fidelity, theme color, playback sequence, autoplay timing, collision guard, visibility, reduced motion and responsive layout.');
} finally {
  await browser?.close();
  await app.close();
}
