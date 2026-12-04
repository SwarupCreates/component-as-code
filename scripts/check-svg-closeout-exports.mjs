import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { buildStarter } from './build-starter.mjs';

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { generateComponentCode } = await server.ssrLoadModule('/src/playground/codegen.ts');
  const { createStarterZip } = await server.ssrLoadModule('/src/playground/starterZip.ts');
  const { createExpressiveCacLogoProject } = await server.ssrLoadModule('/src/library/templates/expressiveCacLogo.ts');
  const { createIconDefaults } = await server.ssrLoadModule('/src/playground/defaults.ts');
  const id = 'closeout-svg';

  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const project = createExpressiveCacLogoProject(engine);
    project.layers.push({ id, kind: 'icon', name: 'Transformed SVG gradient', visible: true, graphic: {
      name: 'Transformed SVG gradient', sourceKind: 'svg', viewBox: '10 15 100 55', paths: [], nodes: [
        { tag: 'rect', attrs: { x: '12', y: '18', width: '45', height: '48', fill: '#dd8857' }, children: [] },
        { tag: 'g', attrs: { transform: 'translate(70 15) scale(0.8 1.2)' }, children: [
          { tag: 'rect', attrs: { width: '45', height: '43', fill: '#5b8bc2' }, children: [] },
        ] },
      ],
    } });
    project.states[0].layers[id] = { ...createIconDefaults(), x: 180, width: 100, height: 55, svgEditMode: 'preserve' };
    project.states[1].layers[id] = { svgEditMode: 'override', fillPaint: { kind: 'gradient', gradientId: 'closeout', opacity: 1,
      definition: { kind: 'radial', cx: .6, cy: .5, r: .7, x1: 0, y1: 0, x2: 1, y2: 1,
        stops: [{ offset: 0, color: '#155e75', opacity: 1 }, { offset: 1, color: '#dbeafe', opacity: .75 }] },
    } };
    for (const format of ['tsx', 'jsx']) {
      const output = generateComponentCode(project, format);
      assert.match(output.code, /<ArtworkPaintLayers/);
      assert.match(output.code, /matrix\(/);
      const archive = Buffer.from(createStarterZip(output, format));
      assert.ok(archive.includes(Buffer.from(output.code)), 'ZIP should contain the generated component verbatim');
      await buildStarter(archive, engine, format);
      console.log(engine + ' ' + format + ' starter compiled with native logo morph and whole-artwork gradient');
    }
  }
} finally {
  await server.close();
}
