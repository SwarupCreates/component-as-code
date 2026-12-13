import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
const { code: registryModule } = await transform(
  await readFile(new URL('../src/components/iconRegistry.ts', import.meta.url), 'utf8'),
  { loader: 'ts', format: 'esm' },
);
const { iconRegistry } = await import('data:text/javascript,' + encodeURIComponent(registryModule));
export const officialSymbols = [...new Set(Object.values(iconRegistry))];
assert.ok(officialSymbols.every(name => /^[a-z][a-z0-9_]*$/.test(name)));

export async function checkRenderedSymbols(page, names = []) {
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
