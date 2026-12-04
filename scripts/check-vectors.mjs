import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { createElement, Fragment } from 'react';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as MotionReact from 'motion/react';
import * as AnimeJs from 'animejs';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { transform } from 'esbuild';
import { createServer } from 'vite';
import { buildStarter } from './build-starter.mjs';



// Minimal XML DOMParser shim for Node so parseSvgToGraphic runs identically on static SVG fixtures.
if (typeof globalThis.DOMParser === 'undefined') {
  class MiniElement {
    constructor(tagName, attrs = {}) {
      this.nodeType = 1;
      this.tagName = tagName;
      this._attrs = attrs;
      this.attributes = Object.entries(attrs).map(([name, value]) => ({ name, value }));
      this.childNodes = [];
    }
    get children() {
      return this.childNodes.filter(c => c.nodeType === 1);
    }
    get textContent() {
      return this.childNodes.map(c => c.textContent ?? '').join('');
    }
    getAttribute(name) {
      return Object.hasOwn(this._attrs, name) ? this._attrs[name] : null;
    }
    querySelector(sel) {
      const target = sel.toLowerCase();
      if (this.tagName.toLowerCase() === target) return this;
      for (const child of this.childNodes) {
        if (child.nodeType === 1) {
          const hit = child.querySelector(sel);
          if (hit) return hit;
        }
      }
      return null;
    }
  }
  class MiniText {
    constructor(textContent) {
      this.nodeType = 3;
      this.textContent = textContent;
    }
  }
  globalThis.DOMParser = class MiniDOMParser {
    parseFromString(markup) {
      const root = new MiniElement('#document');
      const stack = [root];
      const tagRe = /<!--[\s\S]*?-->|<\/([A-Za-z_:][\w:.-]*)\s*>|<([A-Za-z_:][\w:.-]*)((?:\s+[A-Za-z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g;
      const attrRe = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let match;
      while ((match = tagRe.exec(markup)) !== null) {
        if (match[0].startsWith('<!--')) continue;
        if (match[1]) {
          if (stack.length > 1) stack.pop();
        } else if (match[2]) {
          const attrs = {};
          let aMatch;
          while ((aMatch = attrRe.exec(match[3] ?? '')) !== null) {
            attrs[aMatch[1]] = aMatch[2] ?? aMatch[3] ?? '';
          }
          const el = new MiniElement(match[2], attrs);
          stack[stack.length - 1].childNodes.push(el);
          if (!match[4]) stack.push(el);
        } else if (match[5]) {
          stack[stack.length - 1].childNodes.push(new MiniText(match[5]));
        }
      }
      return root;
    }
  };
}

const LOGO_SVG = readFileSync(new URL('./fixtures/logo.svg', import.meta.url), 'utf8');

function checkStrictTsx(source, fileName = 'VectorCheck.tsx') {
  const options = {
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    skipLibCheck: true,
    noEmit: true,
  };
  const host = ts.createCompilerHost(options, true);
  const origGetSourceFile = host.getSourceFile.bind(host);
  const absName = path.resolve(process.cwd(), 'src', '__virtual__', fileName);
  host.fileExists = f => path.resolve(f) === absName || ts.sys.fileExists(f);
  host.readFile = f => (path.resolve(f) === absName ? source : ts.sys.readFile(f));
  host.getSourceFile = (f, langVersion, onError, shouldCreate) =>
    path.resolve(f) === absName ? ts.createSourceFile(absName, source, langVersion) : origGetSourceFile(f, langVersion, onError, shouldCreate);
  const program = ts.createProgram([absName], options, host);
  return ts.getPreEmitDiagnostics(program, program.getSourceFile(absName)).map(d =>
    ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  );
}

const modules = new Map();
const server = await createServer({
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
  plugins: [{
    name: 'vector-components-under-test',
    resolveId: id => (modules.has(id) ? id : null),
    load: id => modules.get(id),
  }],
});

try {
  const { parseSvgToGraphic } = await server.ssrLoadModule('/src/playground/svgToReact.ts');
  const { analyzeSvgDecomposition } = await server.ssrLoadModule('/src/playground/svgDecomposition.ts');
  const { materializeSvg } = await server.ssrLoadModule('/src/playground/materializeSvg.ts');
  const { extractSvgPaintSlots, seedLayerPropsFromSvg, resolveSvgAppearance } = await server.ssrLoadModule('/src/playground/svgPaint.ts');
  const { BUILTIN_ICONS } = await server.ssrLoadModule('/src/playground/defaults.ts');
  const { isImportedSvgGraphic } = await server.ssrLoadModule('/src/playground/types.ts');
  const { normalizeProject } = await server.ssrLoadModule('/src/playground/storage.ts');
  const { generateComponentCode, generateSvgLayerModule } = await server.ssrLoadModule('/src/playground/codegen.ts');
  const { viewBoxSize, graphicStroke } = await server.ssrLoadModule('/src/playground/composition.ts');
  const { createCloudStackProject } = await server.ssrLoadModule('/src/library/templates/cloudStackTemplate.ts');

  // 1. Discriminate Material Symbols vs Imported SVGs
  assert.equal(isImportedSvgGraphic(BUILTIN_ICONS.star), false);
  assert.equal(isImportedSvgGraphic(BUILTIN_ICONS.favorite), false);

  // 2. Parse logo.svg & verify seeded paint / slot extraction
  const parsedLogo = parseSvgToGraphic(LOGO_SVG, 'CAC Logo');
  assert.ok(parsedLogo, 'logo.svg should parse cleanly');
  const logoGraphic = parsedLogo.graphic;
  const [logoRoot] = analyzeSvgDecomposition(logoGraphic);
  const [logoGroup] = logoRoot.children;
  assert.equal(logoGroup.source.attrs.id, 'logo');
  assert.deepEqual(logoGroup.children.map(node => node.source.attrs.id), ['A', 'C1', 'C2', 'eye1', 'eye2']);
  for (const node of logoGroup.children) {
    assert.equal(node.kind, 'native-geometry');
    assert.equal(node.source.attrs.strokeWidth, '16');
  }
  assert.equal(logoGroup.children[0].source.attrs.strokeLinejoin, 'bevel');
  const nestedLogoProject = {
    schemaVersion: 2, fileName: 'Nested CAC', boardBackground: '#123456',
    layers: [
      { id: 'parent', kind: 'group', name: 'Parent', visible: true, childrenIds: ['icon', 'overlap'] },
      { id: 'icon', kind: 'icon', name: 'Logo', visible: true, parentId: 'parent', graphic: logoGraphic },
      { id: 'overlap', kind: 'shape', name: 'Overlap', visible: true, parentId: 'parent', shapeType: 'rectangle' },
    ],
    states: [
      { id: 'base', name: 'Default', isBase: true, root: {}, layers: {
        parent: { rotation: 10, scale: 1.4 }, icon: { width: 294, height: 201, svgEditMode: 'preserve' },
      }, interactions: [{
        id: 'go', trigger: 'on-click', action: 'change-to', destinationStateId: 'next',
        transition: { animation: 'smart-animate', easing: 'linear', durationMs: 250,
          layerTiming: { icon: { durationMs: 700, delayMs: 60, opacity: { durationMs: 200 } } } },
      }] },
      { id: 'next', name: 'Next', root: {}, layers: { icon: { width: 320, x: 20, flipX: true, opacity: 0.6 } } },
    ],
  };
  const priorSvg = structuredClone(nestedLogoProject);
  const conversion = materializeSvg(nestedLogoProject, 'icon');
  assert.equal(conversion.paths, 5);
  assert.deepEqual(nestedLogoProject, priorSvg);
  assert.equal(conversion.project.boardBackground, priorSvg.boardBackground);
  assert.deepEqual(conversion.project.layers[0].childrenIds, ['icon', 'overlap']);
  assert.equal(conversion.project.layers.find(layer => layer.id === 'icon').parentId, 'parent');
  assert.deepEqual(conversion.project.states[1].layers.icon, priorSvg.states[1].layers.icon);
  const proxy = conversion.project.layers.find(layer => layer.sourceSvgId === 'logo').id;
  const timing = conversion.project.states[0].interactions[0].transition.layerTiming;
  assert.deepEqual(timing.icon, priorSvg.states[0].interactions[0].transition.layerTiming.icon);
  assert.deepEqual(timing[proxy], { durationMs: 700, delayMs: 60 });
  const changingPaint = structuredClone(priorSvg);
  changingPaint.states[1].layers.icon.svgEditMode = 'override';
  assert.match(materializeSvg(changingPaint, 'icon').blocked, /paint mode or appearance across states/);
  assert.equal(logoGraphic.sourceKind, 'svg');
  assert.equal(isImportedSvgGraphic(logoGraphic), true);
  const logoVb = viewBoxSize(logoGraphic.viewBox);
  assert.equal(logoVb.w, 294);
  assert.equal(logoVb.h, 201);

  const { ungroupLayers } = await server.ssrLoadModule('/src/playground/hierarchy.ts');
  const logoAssetId = 'cac-source';
  const materializedLogo = materializeSvg({
    schemaVersion: 2, fileName: 'Expressive CAC Logo',
    layers: [{ id: logoAssetId, kind: 'icon', name: 'CAC source', visible: true, graphic: logoGraphic }],
    states: [{ id: 'state-default', name: 'Default', isBase: true, root: {}, layers: {
      [logoAssetId]: { width: 294, height: 201, svgEditMode: 'preserve' },
    } }],
  }, logoAssetId);
  assert.equal(materializedLogo.paths, 5);
  assert.equal(materializedLogo.preserved, 0);
  const unwrappedLogo = ungroupLayers(materializedLogo.project, [logoAssetId]);
  assert.equal(unwrappedLogo.ok, true);
  const neutralLogo = { layers: unwrappedLogo.project.layers, props: unwrappedLogo.project.states[0].layers };
  const neutralFile = new URL('../src/library/templates/cacLogoNeutral.json', import.meta.url);
  if (process.argv.includes('--write-neutral-logo')) writeFileSync(neutralFile, JSON.stringify(neutralLogo, null, 2) + '\n');
  assert.deepEqual(JSON.parse(readFileSync(neutralFile, 'utf8')), JSON.parse(JSON.stringify(neutralLogo)),
    'The Library neutral pose must match SVG materialization and ungrouping');
  const { createExpressiveCacLogoProject } = await server.ssrLoadModule('/src/library/templates/expressiveCacLogo.ts');
  const { pathTopology: logoTopology } = await server.ssrLoadModule('/src/playground/vectorPath.ts');
  const { resolveLayerTimings } = await server.ssrLoadModule('/src/playground/layerTiming.ts');
  const character = createExpressiveCacLogoProject();
  assert.deepEqual(character.layers, JSON.parse(JSON.stringify(neutralLogo.layers)));
  assert.deepEqual(character.states[0].layers, neutralLogo.props);
  const strokes = character.layers.filter(layer => layer.kind === 'path');
  assert.deepEqual(strokes.map(layer => layer.name), ['A', 'C1', 'C2', 'eye1', 'eye2']);
  for (const variant of character.states.slice(1)) {
    for (const layer of strokes) {
      const geometry = variant.layers[layer.id].pathGeometry;
      if (!geometry) continue;
      assert.equal(logoTopology(geometry), logoTopology(layer.geometry));
      const ids = shape => shape.subpaths.flatMap(path => [path.id, ...path.anchors.map(anchor => anchor.id)]);
      assert.deepEqual(ids(geometry), ids(layer.geometry));
      assert.ok(variant.layers[layer.id].scale > 0);
    }
  }
  const hoverTiming = resolveLayerTimings(character.layers, character.states[0].interactions[0].transition, 1);
  assert.deepEqual(strokes.map(layer => hoverTiming.get(layer.id).motion.delayMs), [63, 36, 24, 12, 0]);
  assert.equal(createExpressiveCacLogoProject().states[1].layers[strokes[3].id].pathGeometry.subpaths[0].anchors[0].id,
    strokes[3].geometry.subpaths[0].anchors[0].id);
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    for (const format of ['tsx', 'jsx']) {
      const output = generateComponentCode(createExpressiveCacLogoProject(engine), format);
      if (format === 'tsx') assert.deepEqual(checkStrictTsx(output.code, 'ExpressiveCACLogo.tsx'), []);
      const id = 'virtual:expressive-logo-' + engine + '.' + format;
      modules.set(id, format === 'tsx' ? output.code : (await transform(output.code, { loader: 'jsx', jsx: 'automatic' })).code);
      const { [output.componentName]: Logo } = await server.ssrLoadModule(id);
      const html = renderToStaticMarkup(createElement(Fragment, null, createElement(Logo), createElement(Logo, { stateOverride: 'Press' })));
      assert.equal((html.match(/<path\b/g) ?? []).length, 10);
      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
      assert.equal(new Set(ids).size, ids.length);
    }
  }

  const logoSlots = extractSvgPaintSlots(logoGraphic.nodes);
  assert.equal(logoSlots.length, 1, `Expected 1 stroke paint slot in logo.svg, got ${JSON.stringify(logoSlots)}`);
  assert.equal(logoSlots[0].channel, 'stroke');
  assert.deepEqual(logoSlots[0].paint, { kind: 'solid', color: '#000000', opacity: 1 });
  assert.equal(logoSlots[0].nodePaths.length, 5);

  const logoSeed = seedLayerPropsFromSvg(logoGraphic, logoVb.w, logoVb.h);
  assert.equal(logoSeed.svgEditMode, 'preserve');
  assert.deepEqual(logoSeed.fillPaint, { kind: 'none' });
  assert.notEqual(logoSeed.fill, '#df5936');
  assert.deepEqual(logoSeed.strokePaint, { kind: 'solid', color: '#000000', opacity: 1 });
  assert.ok(logoSeed.strokeWidth > 12 && logoSeed.strokeWidth <= 16, `Expected proportional seeded strokeWidth, got ${logoSeed.strokeWidth}`);
  assert.ok(Math.abs(graphicStroke(logoGraphic.viewBox, logoVb.w, logoVb.h, logoSeed.strokeWidth) - 16) < 0.1);
  assert.equal(logoSeed.strokeLinejoin, 'bevel');

  // 3. Inline CSS style fill-opacity / stroke-opacity parsing without double multiplication
  const styledSvg = parseSvgToGraphic(
    `<svg width="48" height="48" viewBox="0 0 48 48"><rect x="4" y="4" width="40" height="40" style="fill:#ff0000;fill-opacity:0.5;stroke:navy;stroke-opacity:0.4;stroke-width:3"/></svg>`,
    'StyledRect',
  );
  assert.ok(styledSvg);
  assert.equal(styledSvg.graphic.paintSlots.length, 2);
  const fillSlotStyled = styledSvg.graphic.paintSlots.find(s => s.channel === 'fill');
  const strokeSlotStyled = styledSvg.graphic.paintSlots.find(s => s.channel === 'stroke');
  assert.deepEqual(fillSlotStyled?.paint, { kind: 'solid', color: '#ff0000', opacity: 0.5 });
  assert.deepEqual(strokeSlotStyled?.paint, { kind: 'solid', color: '#000080', opacity: 0.4 });

  // 4. logo.svg multi-engine export & SSR verification covering all 7 SVG bugs
  const logoProject = {
    fileName: 'LogoTest',
    motionEngine: 'framer-motion',
    layers: [
      {
        id: 'layer-logo',
        name: 'CAC Logo',
        kind: 'icon',
        visible: true,
        graphic: logoGraphic,
      },
    ],
    states: [
      {
        id: 'state-base',
        name: 'Base',
        isBase: true,
        interactions: [
          {
            id: 'tx-hover',
            trigger: 'while-hovering',
            action: 'change-to',
            destinationStateId: 'state-override',
            transition: { engine: 'css', animation: 'smart-animate', durationMs: 320, delayMs: 40, easing: 'ease-out' },
          },
          {
            id: 'tx-click',
            trigger: 'on-click',
            action: 'change-to',
            destinationStateId: 'state-zero',
            transition: { engine: 'css', animation: 'smart-animate', durationMs: 280, delayMs: 0, easing: 'ease-in-out' },
          },
        ],
        root: { x: 0, y: 0, rotation: 0, scale: 1 },
        layers: {
          'layer-logo': {
            x: 0,
            y: 0,
            width: 294,
            height: 201,
            rotation: 0,
            scale: 1,
            ...logoSeed,
            svgPaintOverrides: {
              [logoSlots[0].id]: { paint: { kind: 'solid', color: '#e53935', opacity: 0.8 } },
            },
          },
        },
      },
      {
        id: 'state-override',
        name: 'Override',
        interactions: [],
        root: { x: 0, y: 0, rotation: 0, scale: 1 },
        layers: {
          'layer-logo': {
            svgEditMode: 'override',
            opacity: 0.75,
            fillPaint: { kind: 'solid', color: '#00bfa5', opacity: 0.6 },
            fill: '#00bfa5',
            fillOpacity: 0.6,
            strokePaint: { kind: 'solid', color: '#ff6f00', opacity: 0.4 },
            stroke: '#ff6f00',
            strokeOpacity: 0.4,
            strokeWidth: 8,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          },
        },
      },
      {
        id: 'state-zero',
        name: 'ZeroStroke',
        interactions: [],
        root: { x: 0, y: 0, rotation: 0, scale: 1 },
        layers: {
          'layer-logo': {
            svgEditMode: 'override',
            fillPaint: { kind: 'none' },
            fill: 'none',
            strokePaint: { kind: 'solid', color: '#112233', opacity: 0.5 },
            stroke: '#112233',
            strokeWidth: 0,
          },
        },
      },
    ],
  };

  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const outTsx = generateComponentCode({ ...logoProject, motionEngine: engine }, 'tsx');
    const diags = checkStrictTsx(outTsx.code, `Logo-${engine}.tsx`);
    assert.deepEqual(diags, [], `Strict tsc errors on LogoTest (${engine}): ${diags.join('; ')}`);
    const outJsx = generateComponentCode({ ...logoProject, motionEngine: engine }, 'jsx');
    assert.ok(outJsx.code.includes('export function LogoTest'), `Expected JSX component output for ${engine}`);

    if (engine === 'css') {
      assert.equal(outTsx.code.includes('var(--cac-export-transition'), false, 'CSS export must not use hardcoded --cac-export-transition fallback');
    }

    const vMod = `virtual:logo-${engine}.tsx`;
    modules.set(vMod, outTsx.code);
    const { LogoTest } = await server.ssrLoadModule(vMod);

    const baseHtml = renderToStaticMarkup(createElement(LogoTest));
    // Preserve Selection Color edit applies stroke rgba(229, 57, 53, 0.8) & keeps fill="none" & stroke-linejoin="bevel" & stroke-width="16"
    assert.match(baseHtml, /rgba\(229, 57, 53, 0\.8\)/);
    assert.match(baseHtml, /stroke-linejoin="bevel"/);
    assert.match(baseHtml, /stroke-width="16"/);

    // Override mode: Fill works cleanly even when original SVG had root fill="none", and single-pass opacity (0.75 on wrapper, 0.6 fill, 0.4 stroke, no stroke-opacity/fill-opacity attrs)
    const overrideHtml = renderToStaticMarkup(createElement(LogoTest, { stateOverride: 'Override' }));
    assert.match(overrideHtml, /rgba\(0, 191, 165, 0\.6\)/);
    assert.match(overrideHtml, /rgba\(255, 111, 0, 0\.4\)/);
    assert.match(overrideHtml, /opacity:0\.75/);
    assert.equal(/fill-opacity|stroke-opacity/.test(overrideHtml), false, 'Must not emit redundant fill/stroke opacity attributes');

    // Zero stroke width: stroke="none" & stroke-width="0" in override mode
    const zeroHtml = renderToStaticMarkup(createElement(LogoTest, { stateOverride: 'ZeroStroke' }));
    assert.match(zeroHtml, /stroke="none"/);
    assert.match(zeroHtml, /stroke-width="0"/);
  }

  const gradientLogo = structuredClone(logoProject);
  const gradientStroke = state => ({ kind: 'gradient', gradientId: 'stroke', opacity: 0.6, definition: {
    kind: state, x1: 0, y1: 0, x2: 1, y2: 1, cx: 0.5, cy: 0.5, r: 0.5,
    stops: [{ offset: 0, color: '#ec1156', opacity: 0.8 }, { offset: 1, color: '#3d2ee8', opacity: 1 }],
  } });
  gradientLogo.layers[0].graphic.nodes = [{ tag: 'g', attrs: { transform: 'translate(20 30) skewX(20)' }, children: gradientLogo.layers[0].graphic.nodes }];
  gradientLogo.states[1].layers['layer-logo'].strokePaint = gradientStroke('linear');
  gradientLogo.states[2].layers['layer-logo'].strokePaint = gradientStroke('radial');
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    for (const format of ['tsx', 'jsx']) {
      const output = generateComponentCode({ ...gradientLogo, motionEngine: engine }, format);
      if (format === 'tsx') assert.deepEqual(checkStrictTsx(output.code, 'GradientLogo.tsx'), [], engine);
      const id = 'virtual:artwork-gradient-' + engine + '.' + format;
      modules.set(id, format === 'tsx' ? output.code : (await transform(output.code, { loader: 'jsx', jsx: 'automatic' })).code);
      const { LogoTest } = await server.ssrLoadModule(id);
      const html = renderToStaticMarkup(createElement(Fragment, null,
        createElement(LogoTest, { stateOverride: 'Override' }),
        createElement(LogoTest, { stateOverride: 'Override' })));
      const ids = [...html.matchAll(/\bid="([^"]+-artwork-[^"]+)"/g)].map(match => match[1]);
      assert.ok(ids.length > 3);
      assert.equal(new Set(ids).size, ids.length);
      for (const reference of html.matchAll(/(?:href="#|url\(#)([^"\)]+-artwork-[^"\)]+)["\)]/g)) assert.ok(ids.includes(reference[1]));
      assert.match(html, /gradientTransform="matrix\(1 0 -0\.36/);
      assert.match(html, /stroke-opacity="0.6"/);
      assert.match(html, /stroke="none" stroke-opacity="0.6" stroke-width="0"/);
    }
  }
  const gradientModuleProject = { ...gradientLogo, states: [gradientLogo.states[1]] };
  for (const format of ['tsx', 'jsx']) {
    const source = generateSvgLayerModule(gradientModuleProject.layers, format, gradientModuleProject.states);
    if (format === 'tsx') assert.deepEqual(checkStrictTsx(source, 'ArtworkSvg.tsx'), []);
    else await transform(source, { loader: 'jsx', jsx: 'automatic' });
    assert.match(source, /<ArtworkPaintLayers/);
  }

  // Verify resetting slot override restores original black stroke in Base
  const resetLogoProject = structuredClone(logoProject);
  resetLogoProject.states[0].layers['layer-logo'].svgPaintOverrides = {};
  const resetTsx = generateComponentCode(resetLogoProject, 'tsx');
  modules.set('virtual:logo-reset.tsx', resetTsx.code);
  const { LogoTest: LogoReset } = await server.ssrLoadModule('virtual:logo-reset.tsx');
  const resetHtml = renderToStaticMarkup(createElement(LogoReset));
  assert.match(resetHtml, /stroke="black"/);
  assert.match(resetHtml, /stroke-width="16"/);
  assert.equal(/rgba\(229, 57, 53/.test(resetHtml), false);

  // 5. CloudStack template: Selection Colors extraction, state mode contrast & 3-engine crossfade verification
  const cloud = createCloudStackProject();
  const azureLayer = cloud.layers.find(l => l.id === 'cs-azure-icon');
  const awsLayer = cloud.layers.find(l => l.id === 'cs-aws-icon');
  const gcpLayer = cloud.layers.find(l => l.id === 'cs-gcp-icon');
  assert.equal(azureLayer.graphic.sourceKind, 'svg');
  assert.equal(awsLayer.graphic.sourceKind, 'svg');
  assert.equal(gcpLayer.graphic.sourceKind, 'svg');

  const gcpFills = gcpLayer.graphic.paintSlots.filter(s => s.channel === 'fill').map(s => s.paint.color);
  assert.equal(gcpFills.length, 4, `Expected 4 brand fills in GCP SVG, got ${JSON.stringify(gcpFills)}`);
  const awsDarkSlot = awsLayer.graphic.paintSlots.find(s => s.channel === 'fill' && s.paint.color === '#434343');
  assert.ok(awsDarkSlot && awsDarkSlot.nodePaths.length === 3, 'AWS shared #434343 paths should share one slot');
  const azureStops = azureLayer.graphic.paintSlots.filter(s => s.channel === 'stop');
  assert.ok(azureStops.length >= 4, 'Azure SVG gradients should expose stop slots');

  // Verify Collapsed Base resolves to override & Expanded resolves to preserve
  const outlineAws = cloud.layers.find(l => l.id === 'cs-aws-outline-icon');
  const collapsedAws = resolveSvgAppearance(outlineAws, cloud.states, 0);
  const expandedAws = resolveSvgAppearance(awsLayer, cloud.states, 1);
  assert.equal(collapsedAws.mode, 'override');
  assert.equal(collapsedAws.fillCss, 'rgba(19, 19, 23, 1)');
  assert.equal(collapsedAws.strokeCss, 'rgba(90, 93, 123, 1)');
  assert.equal(expandedAws.mode, 'preserve');
  assert.equal(expandedAws.hasMixedModesAcrossStates, false);
  assert.equal(cloud.states[0].layers['cs-outline'].opacity, 1);
  assert.equal(cloud.states[1].layers['cs-outline'].opacity, 0);
  assert.equal(cloud.states[0].layers['cs-brand'].opacity, 0);
  assert.equal(cloud.states[1].layers['cs-brand'].opacity, 1);

  // Edit Selection Colors in Expanded state & compile across all 3 engines
  const editedCloud = structuredClone(cloud);
  editedCloud.states[1].layers['cs-aws-icon'].svgPaintOverrides = {
    [awsDarkSlot.id]: { paint: { kind: 'solid', color: '#7c4dff', opacity: 1 } },
  };
  editedCloud.states[1].layers['cs-azure-icon'].svgPaintOverrides = {
    [azureStops[0].id]: { paint: { kind: 'solid', color: '#00e5ff', opacity: 1 } },
  };

  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const cTsx = generateComponentCode({ ...editedCloud, motionEngine: engine }, 'tsx');
    const diags = checkStrictTsx(cTsx.code, `Cloud-${engine}.tsx`);
    assert.deepEqual(diags, [], `Strict tsc errors on edited CloudStack (${engine}): ${diags.join('; ')}`);

    const vMod = `virtual:cloud-vec-${engine}.tsx`;
    modules.set(vMod, cTsx.code);
    const { CloudStack } = await server.ssrLoadModule(vMod);

    const dualBase = renderToStaticMarkup(createElement(Fragment, null, createElement(CloudStack), createElement(CloudStack)));
    const gradIds = [...dualBase.matchAll(/<linearGradient id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(gradIds.length, 4, `Expected 4 deduplicated gradient defs across 2 CloudStack instances (${engine}), got ${gradIds.length}`);
    assert.equal(new Set(gradIds).size, 4, 'All gradient IDs must be unique');
    assert.match(dualBase, /rgba\(19, 19, 23, 1\)/, `Collapsed outline fill missing (${engine})`);
    assert.match(dualBase, /rgba\(90, 93, 123, 1\)/, `Collapsed outline stroke missing (${engine})`);

    const expandedSingle = renderToStaticMarkup(createElement(CloudStack, { stateOverride: 'Expanded' }));
    assert.match(expandedSingle, /rgba\(124, 77, 255, 1\)/, `Expanded AWS Selection Color edit missing (${engine})`);
    assert.match(expandedSingle, /#00e5ff/, `Expanded Azure stop Selection Color edit missing (${engine})`);
  }

  // 6. v1 Legacy Project Migration (storage.ts)
  const v1PreservedSvg = {
    fileName: 'LegacyLogo',
    layers: [
      {
        id: 'svg-1',
        name: 'Logo',
        kind: 'icon',
        visible: true,
        graphic: {
          ...logoGraphic,
          sourceKind: undefined,
          paintSlots: undefined,
          preserveColors: true,
        },
      },
    ],
    states: [
      {
        id: 'st-0',
        name: 'Default',
        isBase: true,
        root: { x: 0, y: 0, rotation: 0, scale: 1 },
        layers: {
          'svg-1': {
            x: 0,
            y: 0,
            width: 294,
            height: 201,
            rotation: 0,
            scale: 1,
            fill: '#df5936',
            fillOpacity: 1,
            stroke: '#22231e',
            strokeOpacity: 1,
            strokeWidth: 0,
            cornerRadius: 0,
          },
        },
      },
    ],
  };
  const migratedPreserved = normalizeProject(v1PreservedSvg);
  assert.equal(migratedPreserved.layers[0].graphic.sourceKind, 'svg');
  assert.equal(migratedPreserved.states[0].layers['svg-1'].svgEditMode, 'preserve');
  assert.deepEqual(migratedPreserved.states[0].layers['svg-1'].fillPaint, { kind: 'none' });
  assert.ok(Math.abs(graphicStroke(logoGraphic.viewBox, 294, 201, migratedPreserved.states[0].layers['svg-1'].strokeWidth) - 16) < 0.1);
  assert.equal(migratedPreserved.states[0].layers['svg-1'].strokeLinejoin, 'bevel');

  const v1OverriddenSvg = structuredClone(v1PreservedSvg);
  v1OverriddenSvg.layers[0].graphic.preserveColors = false;
  v1OverriddenSvg.states[0].layers['svg-1'].fill = '#123456';
  v1OverriddenSvg.states[0].layers['svg-1'].strokeWidth = 4;
  const migratedOverridden = normalizeProject(v1OverriddenSvg);
  assert.equal(migratedOverridden.states[0].layers['svg-1'].svgEditMode, 'override');
  assert.equal(migratedOverridden.states[0].layers['svg-1'].fillPaint?.color, '#123456');
  assert.equal(migratedOverridden.states[0].layers['svg-1'].strokeWidth, 4);

  const { compileSubpath, compileVectorPath, pathSegments, pointOnSegment, splitSegment, frameSubpath, moveBezierHandle, rekeyVectorGeometry } =
    await server.ssrLoadModule('/src/playground/vectorPath.ts');
  const { getWorldBoundingBox } = await server.ssrLoadModule('/src/playground/transforms.ts');
  const { duplicateSelectionInProject, buildClipboardPayload, pasteClipboardIntoProject } = await server.ssrLoadModule('/src/playground/duplication.ts');
  const { createStarterZip } = await server.ssrLoadModule('/src/playground/starterZip.ts');
  const corner = (id, x, y) => ({ id, x, y, handleMode: 'corner' });
  const open = { id: 'ink', closed: false, anchors: [
    { ...corner('a', -40, -10), handleMode: 'independent', outHandle: { dx: 25, dy: 45 } },
    { ...corner('b', 35, 10), handleMode: 'independent', inHandle: { dx: -10, dy: -25 } },
  ] };
  const closed = { id: 'outline', closed: true, anchors: [corner('c', -36, -18), corner('d', 28, -18), corner('e', 0, 44)] };
  assert.equal(compileSubpath(open), 'M -40 10 C -15 -35 25 15 35 -10');
  assert.equal(compileSubpath(closed), 'M -36 18 L 28 18 L 0 -44 Z');
  const split = splitSegment(open, 0, 0.37, 'inserted');
  const originalSegment = pathSegments(open)[0];
  const [left, right] = pathSegments(split);
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    const sample = pointOnSegment(originalSegment, t);
    const subdivided = t <= 0.37 ? pointOnSegment(left, t / 0.37) : pointOnSegment(right, (t - 0.37) / 0.63);
    assert.ok(Math.hypot(sample.x - subdivided.x, sample.y - subdivided.y) < 1e-9);
  }
  assert.deepEqual(moveBezierHandle({ ...corner('a', 0, 0), handleMode: 'mirrored' }, 'outHandle', { dx: 9, dy: -4 }).inHandle, { dx: -9, dy: 4 });
  assert.equal(frameSubpath(open).geometry.subpaths[0].anchors[0].id, 'a');
  const geometry = { width: 100, height: 100, fillRule: 'evenodd', subpaths: [open, closed] };
  const vector = { id: 'native', name: 'Native', kind: 'path', visible: true, parentId: 'inner', geometry };
  const native = normalizeProject({
    schemaVersion: 2, fileName: 'NativeInk', layers: [
      { id: 'outer', name: 'Outer', kind: 'group', visible: true, childrenIds: ['inner'] },
      { id: 'inner', name: 'Inner', kind: 'group', visible: true, parentId: 'outer', childrenIds: ['native'] },
      vector,
    ],
    states: [
      { id: 'base', name: 'Default', isBase: true, root: {}, layers: {
        outer: { rotation: 30, scale: 1.25 }, inner: { x: 30, scale: 0.8 },
        native: { width: 100, height: 100, fill: '#ff0000', fillOpacity: 1, stroke: '#000000', strokeOpacity: 1, strokeWidth: 3 },
      } },
      { id: 'hover', name: 'Hover', root: {}, layers: { native: { x: 15, fill: '#00ff00', stroke: '#0000ff', strokeWidth: 6, opacity: 0.5 } } },
    ],
  });
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(native))).layers, native.layers);
  const box = getWorldBoundingBox(native.layers, native.states, 0, ['native']);
  assert.ok(box.width > 50 && box.height > 35);
  let nextId = 0;
  const makeId = prefix => prefix + '-test-' + ++nextId;
  const duplicated = duplicateSelectionInProject(native, ['outer'], { dx: 10, dy: 12 }, makeId).project;
  const copy = duplicated.layers.filter(l => l.kind === 'path').at(-1);
  assert.notEqual(copy.geometry.subpaths[0].anchors[0].id, 'a');
  assert.equal(compileVectorPath(copy.geometry).openD, compileSubpath(open));
  const payload = buildClipboardPayload(native, ['outer'], 'source');
  const pasted = pasteClipboardIntoProject(native, payload, makeId).project;
  const pastedPath = pasted.layers.filter(l => l.kind === 'path').at(-1);
  assert.notEqual(pastedPath.geometry.subpaths[0].id, copy.geometry.subpaths[0].id);
  assert.equal(compileVectorPath(pastedPath.geometry).d, compileSubpath(closed));
  assert.notEqual(rekeyVectorGeometry(geometry, 'other').subpaths[0].id, open.id);
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const project = { ...native, motionEngine: engine };
    const tsx = generateComponentCode(project, 'tsx');
    const jsx = generateComponentCode(project, 'jsx');
    assert.deepEqual(checkStrictTsx(tsx.code, 'NativeInk.tsx'), [], engine);
    for (const [format, out] of [['tsx', tsx], ['jsx', jsx]]) {
      assert.doesNotMatch(out.code, /vector-editor-overlay|anchorIds|canvas-viewport/);
      const id = `virtual:native-${engine}.${format}`;
      modules.set(id, format === 'jsx' ? (await transform(out.code, { loader: 'jsx', jsx: 'automatic' })).code : out.code);
      const { NativeInk } = await server.ssrLoadModule(id);
      const html = renderToStaticMarkup(createElement(Fragment, null,
        createElement(NativeInk, { stateOverride: 'Default' }),
        createElement(NativeInk, { stateOverride: 'Hover' })));
      assert.ok(html.includes(compileSubpath(open)));
      assert.ok(html.includes(compileSubpath(closed)));
      assert.match(html, /fill="none"/);
      assert.match(html, /rgba\(0, 255, 0, 1\)/);
      assert.match(html, /stroke-width="6"/);
      assert.match(html, /opacity:0\.5/);
      assert.ok(Buffer.from(createStarterZip(out, format)).includes(Buffer.from(out.code)));
    }
  }

  const { resolveStrokeTrim, compileStrokeContours } = await server.ssrLoadModule('/src/playground/strokeTrim.ts');
  assert.equal(resolveStrokeTrim({}).length, 1);
  assert.equal(resolveStrokeTrim({ strokeTrimStart: 0.5, strokeTrimEnd: 0.5 }).length, 0);
  assert.equal(resolveStrokeTrim({ strokeTrimStart: 0.75, strokeTrimEnd: 0.25 }).length, 0);
  assert.equal(resolveStrokeTrim({ strokeTrimEnd: 0.25, strokeTrimDirection: 'reverse' }).position, 0.75);
  assert.equal(resolveStrokeTrim({ strokeTrimStart: 0.25, strokeTrimEnd: 0.75, strokeTrimOffset: 1 }).position, 1.25);
  assert.equal(compileStrokeContours(geometry).length, 2);
  assert.equal(compileStrokeContours({
    ...geometry, subpaths: [{ ...open, anchors: open.anchors.map(anchor => ({
      ...anchor, x: 0, y: 0, inHandle: undefined, outHandle: undefined,
    })) }],
  }).length, 0);
  const inkId = native.layers.find(layer => layer.kind === 'path').id;
  const trimmed = {
    ...native,
    states: native.states.map((state, index) => ({
      ...state, layers: {
        ...state.layers,
        [inkId]: { ...state.layers[inkId], strokeTrimEnd: index === 0 ? 0 : 0.5, strokeTrimDirection: 'reverse' },
      },
    })),
  };
  const { pathTopology } = await server.ssrLoadModule('/src/playground/vectorPath.ts');
  const { resolveLayerProps } = await server.ssrLoadModule('/src/playground/types.ts');
  const override = {
    ...geometry, subpaths: geometry.subpaths.map(path => ({
      ...path, anchors: path.anchors.map((anchor, i) => i === 0 ? { ...anchor, x: anchor.x + 8 } : anchor),
    })),
  };
  assert.equal(pathTopology(override), pathTopology(geometry));
  assert.notEqual(pathTopology({ ...geometry, subpaths: geometry.subpaths.slice(1) }), pathTopology(geometry));
  assert.notEqual(pathTopology({ ...geometry, subpaths: [...geometry.subpaths].reverse() }), pathTopology(geometry));
  const morph = {
    ...trimmed,
    states: trimmed.states.map((state, i) => ({
      ...state, layers: { ...state.layers, [inkId]: { ...state.layers[inkId], ...(i === 0 ? {} : { pathGeometry: override }) } },
    })),
  };
  assert.equal(resolveLayerProps(morph.states, 0, inkId).pathGeometry, undefined);
  assert.deepEqual(resolveLayerProps(morph.states, 1, inkId).pathGeometry, override);
  const pastedMorph = pasteClipboardIntoProject(morph, buildClipboardPayload(morph, ['outer'], 'morph-source'), makeId).project;
  const pastedMorphPath = pastedMorph.layers.filter(layer => layer.kind === 'path').at(-1);
  assert.equal(pathTopology(pastedMorphPath.geometry), pathTopology(resolveLayerProps(pastedMorph.states, 1, pastedMorphPath.id).pathGeometry));
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    for (const format of ['tsx', 'jsx']) {
      const output = generateComponentCode({ ...morph, motionEngine: engine }, format);
      if (format === 'tsx') assert.deepEqual(checkStrictTsx(output.code, 'TrimmedInk.tsx'), [], engine);
      const id = 'virtual:trimmed-' + engine + '.' + format;
      modules.set(id, format === 'jsx' ? (await transform(output.code, { loader: 'jsx', jsx: 'automatic' })).code : output.code);
      const { NativeInk } = await server.ssrLoadModule(id);
      const html = renderToStaticMarkup(createElement(NativeInk, { stateOverride: 'Hover' }));
      assert.equal((html.match(/pathLength="1"/g) ?? []).length, 2);
      assert.match(html, /stroke-dasharray(?::|=")0\.5px[ ,]+0\.501px/);
      assert.match(html, /stroke-dashoffset(?::|=")-0\.5/);
      assert.doesNotMatch(html, /stroke-opacity/);
      assert.ok(Buffer.from(createStarterZip(output, format)).includes(Buffer.from(output.code)));
    }
  }

  const { defaultGradient, nativePaintFrames } = await server.ssrLoadModule('/src/playground/nativePaint.ts');
  const ink = morph.layers.find(layer => layer.id === inkId);
  const painted = {
    ...morph,
    states: morph.states.map((state, i) => ({
      ...state,
      layers: {
        ...state.layers,
        outer: { ...state.layers.outer, flipY: i === 1 },
        [inkId]: {
          ...state.layers[inkId],
          flipX: i === 0,
          strokePattern: i ? 'dotted' : 'dashed',
          strokeGapLength: 7,
          fillPaint: { kind: 'gradient', gradientId: 'fill', opacity: 0.7,
            definition: { ...defaultGradient(i ? 'radial' : 'linear', '#a53372'), cx: 0.3 } },
          strokePaint: { kind: 'gradient', gradientId: 'stroke', opacity: 0.6,
            definition: { ...defaultGradient('linear', '#996611'), y2: 0.2 } },
        },
      },
    })),
  };
  const frames = nativePaintFrames(painted.states, ink);
  assert.equal(frames[0].find(track => track.key === 'fill-linear-2').opacity, 0.7);
  assert.equal(frames[1].find(track => track.key === 'fill-linear-2').opacity, 0);
  assert.equal(frames[0].find(track => track.key === 'fill-radial-2').opacity, 0);
  assert.equal(frames[1].find(track => track.key === 'fill-radial-2').opacity, 0.7);
  const paintVariant = (name, paint) => ({ id: name, name, root: {}, layers: { [inkId]: { fillPaint: paint } } });
  const threeStops = defaultGradient('linear', '#a53372');
  threeStops.stops.splice(1, 0, { offset: 0.5, color: '#bb88cc', opacity: 0.5 });
  const compatibility = nativePaintFrames([
    painted.states[0],
    paintVariant('three-stops', { kind: 'gradient', gradientId: 'fill', opacity: 1, definition: threeStops }),
    paintVariant('solid', { kind: 'solid', color: '#010203', opacity: 0.4 }),
    paintVariant('none', { kind: 'none' }),
  ], ink);
  assert.deepEqual(compatibility.map(frame => frame.filter(track => track.channel === 'fill' && track.opacity > 0).map(track => track.key)),
    [['fill-linear-2'], ['fill-linear-3'], ['fill-solid'], []]);
  const target = {
    ...painted, layers: [],
    states: painted.states.map(state => ({ ...state, id: 'target-' + state.id, layers: {} })),
  };
  const pastedPaint = pasteClipboardIntoProject(target, buildClipboardPayload(painted, ['outer'], 'paint-origin'), makeId).project;
  const pastedInk = pastedPaint.layers.find(layer => layer.kind === 'path');
  assert.deepEqual(pastedPaint.states[1].layers[pastedInk.id].fillPaint, painted.states[1].layers[inkId].fillPaint);
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    for (const format of ['tsx', 'jsx']) {
      const output = generateComponentCode({ ...painted, motionEngine: engine }, format);
      if (format === 'tsx') assert.deepEqual(checkStrictTsx(output.code, 'PaintedInk.tsx'), [], engine);
      const id = 'virtual:painted-' + engine + '.' + format;
      modules.set(id, format === 'jsx' ? (await transform(output.code, { loader: 'jsx', jsx: 'automatic' })).code : output.code);
      const { NativeInk } = await server.ssrLoadModule(id);
      const html = renderToStaticMarkup(createElement(Fragment, null,
        createElement(NativeInk, { stateOverride: 'Default' }),
        createElement(NativeInk, { stateOverride: 'Hover' })));
      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
      assert.equal(new Set(ids).size, ids.length);
      for (const reference of html.matchAll(/(?:href="#|url\(#)([^"\)]+)["\)]/g)) {
        assert.ok(ids.includes(reference[1]), 'Missing SVG definition ' + reference[1]);
      }
      assert.match(html, /<linearGradient/);
      assert.match(html, /<radialGradient/);
      assert.match(html, /gradientUnits="userSpaceOnUse"/);
      assert.match(html, /data-artwork-reflection="true"/);
      assert.match(html, /<mask [^>]*-reveal"/);
      assert.match(html, /stroke-dasharray:0px 7px/);
      const archive = Buffer.from(createStarterZip(output, format));
      assert.ok(archive.includes(Buffer.from(output.code)));
      await buildStarter(archive, engine, format);
    }
  }

  console.log('Passed: SVG paint, v1 migration, native geometry and paint, SVG ID isolation, clipboard correspondence, compound trim, nesting and three-engine TSX/JSX/ZIP.');
} finally {
  await server.close();
}
