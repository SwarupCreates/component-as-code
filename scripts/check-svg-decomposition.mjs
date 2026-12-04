import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'vite';

const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 150 100" width="450" height="300">
  <defs><linearGradient id="accent"><stop stop-color="#b64"/><stop offset="1" stop-color="#254"/></linearGradient></defs>
  <g transform="translate(3 4) rotate(4)" fill="url(#accent)" stroke="#17324a" stroke-width="1.5">
    <rect x="3" y="2" width="26" height="18" rx="4" ry="7"/>
    <circle cx="44" cy="11" r="9"/>
    <ellipse cx="70" cy="15" rx="11" ry="6"/>
    <line x1="86" y1="4" x2="101" y2="22"/>
    <polyline points="2,37 14,24 24,34 27,26" fill="none"/>
    <polygon points="39,27 51,38 35,44"/>
    <path fill-rule="evenodd" d="M55 27h27v23H55z m7 6 12 0 0 10 -12 0Z"/>
    <path fill="none" d="M3 63 c7e0-12 14-12 19 0 s11 12 17 0 Q47 45 55 63 t15 0"/>
    <path fill="none" d="M85 54 A12 8 0 0 1 106 54"/>
    <rect x="90%" y="68" width="2" height="2"/>
  </g>
</svg>`;

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
try {
  await server.listen();
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage();
      const origin = server.resolvedUrls.local[0];
      await page.goto(origin);
      const report = await page.evaluate(async markup => {
        const { parseSvgToGraphic } = await import('/src/playground/svgToReact.ts');
        const { analyzeSvgDecomposition } = await import('/src/playground/svgDecomposition.ts');
        const { compileSubpath } = await import('/src/playground/vectorPath.ts');
        const document = new DOMParser().parseFromString(markup, 'image/svg+xml');
        const svg = document.documentElement;
        const { graphic } = parseSvgToGraphic(markup);
        const before = JSON.stringify(graphic);
        const [definitions, group] = analyzeSvgDecomposition(graphic);
        const native = group.children.filter(node => node.kind === 'native-geometry');
        const compound = native[6].geometry;
        const draw = async text => {
          const canvas = window.document.createElement('canvas');
          canvas.width = 450;
          canvas.height = 300;
          const ctx = canvas.getContext('2d');
          const image = new Image();
          image.src = 'data:image/svg+xml,' + encodeURIComponent(text);
          await image.decode();
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, 450, 300).data;
        };
        const baseline = await draw(markup);
        const output = svg.cloneNode(true);
        window.document.body.append(output);
        const authored = [...output.querySelector('g').children];
        const lengths = [];
        group.children.forEach((entry, index) => {
          if (entry.kind !== 'native-geometry') return;
          const original = authored[index];
          const path = document.createElementNS(svg.namespaceURI, 'path');
          for (const { name, value } of original.attributes) {
            if (name === 'fill' || name === 'fill-rule') path.setAttribute(name, value);
          }
          path.setAttribute('d', entry.geometry.subpaths.map(contour => compileSubpath(contour)).join(' '));
          path.setAttribute('transform', `translate(${entry.center.x} ${-entry.center.y})`);
          const expectedLength = original.getTotalLength();
          original.replaceWith(path);
          lengths.push([original.localName, expectedLength, path.getTotalLength(), path.getAttribute('d'), path.getAttribute('transform')]);
        });
        const converted = await draw(new XMLSerializer().serializeToString(output));
        let alphaDelta = 0;
        let ink = 0;
        for (let i = 3; i < baseline.length; i += 4) {
          alphaDelta += Math.abs(baseline[i] - converted[i]);
          ink += baseline[i];
        }
        const malformed = analyzeSvgDecomposition({
          ...graphic,
          nodes: ['M 0 0 L 10', 'M 0 0 L 10 0 !', 'M 0 0 L 1e999 4'].map(d =>
            ({ tag: 'path', attrs: { d }, children: [] })),
        });
        return {
          reasons: [definitions, ...group.children.slice(-2)].map(entry => entry.reason),
          unchanged: before === JSON.stringify(graphic),
          count: native.length,
          contours: compound.subpaths.map(contour => contour.closed),
          rule: compound.fillRule,
          malformed: malformed.every(node => node.kind === 'preserve'),
          lengths,
          relativeAlphaDelta: alphaDelta / ink,
        };
      }, source);
      assert.deepEqual(report.reasons, ['unsupported-element', 'unsupported-geometry', 'unsupported-geometry']);
      assert.equal(report.count, 8);
      assert.deepEqual(report.contours, [true, true]);
      assert.equal(report.rule, 'evenodd');
      assert.ok(report.unchanged && report.malformed);
      assert.ok(report.relativeAlphaDelta < 0.008, JSON.stringify(report));
      console.log(engine.name() + ' passed SVG geometry, preservation and pixel parity', report.relativeAlphaDelta);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
