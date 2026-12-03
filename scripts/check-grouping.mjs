import assert from 'node:assert/strict';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { createServer } from 'vite';

// Minimal XML DOMParser shim so parseSvgToGraphic runs cleanly under Node.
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

function checkStrictTsx(source, fileName = 'GroupedCheck.tsx') {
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

const SAMPLE_SVG = `<svg width="100" height="80" viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
  <g id="logo">
    <path id="A" d="M10 10 L50 10 L30 60 Z" stroke="#111111" stroke-width="6" stroke-linejoin="bevel" />
    <circle id="eye" cx="72" cy="35" r="14" stroke="#E53935" stroke-width="5" />
  </g>
</svg>`;

const modules = new Map();
const server = await createServer({
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
  plugins: [{
    name: 'grouping-components-under-test',
    resolveId: id => (modules.has(id) ? id : null),
    load: id => modules.get(id),
  }],
});

try {
  const { createInitialProject } = await server.ssrLoadModule('/src/playground/defaults.ts');
  const { parseSvgToGraphic } = await server.ssrLoadModule('/src/playground/svgToReact.ts');
  const { seedLayerPropsFromSvg } = await server.ssrLoadModule('/src/playground/svgPaint.ts');
  const { normalizeProject } = await server.ssrLoadModule('/src/playground/storage.ts');
  const {
    canReparentLayer,
    getTopmostSelectedIds,
    groupLayers,
    normalizeHierarchy,
    reparentLayer,
    ungroupLayers,
  } = await server.ssrLoadModule('/src/playground/hierarchy.ts');
  const {
    composeSrt,
    getLayerRootRelativeSrt,
    getLayerWorldSrt,
    relativeSrt,
  } = await server.ssrLoadModule('/src/playground/transforms.ts');
  const {
    findLayersIntersectingMarquee,
    resolveCanvasHitTarget,
    selectRangeInList,
    toggleLayerInSelection,
  } = await server.ssrLoadModule('/src/playground/selection.ts');
  const {
    DEFAULT_DUPLICATION_DISPLACEMENT,
    buildClipboardPayload,
    duplicateSelectionInProject,
    parseClipboardPayload,
    pasteClipboardIntoProject,
  } = await server.ssrLoadModule('/src/playground/duplication.ts');
  const {
    createEmptyHistory,
    pushHistoryEntry,
    redoHistoryStep,
    undoHistoryStep,
  } = await server.ssrLoadModule('/src/playground/history.ts');
  const {
    INITIAL_VIEWPORT,
    clampZoom,
    clientToCanvasCartesian,
    computeFitViewport,
    zoomViewportAtClientPoint,
  } = await server.ssrLoadModule('/src/playground/viewport.ts');
  const {
    EDITOR_TOOL_REGISTRY,
    isEditableEventTarget,
    matchEditorCommand,
  } = await server.ssrLoadModule('/src/playground/commands.ts');
  const { generateComponentCode } = await server.ssrLoadModule('/src/playground/codegen.ts');
  const { createStarterZip } = await server.ssrLoadModule('/src/playground/starterZip.ts');

  let seq = 0;
  const createId = prefix => `${prefix}-${++seq}`;

  // -------------------------------------------------------------------------
  // Suite A: Nested Grouping, Multi-State World-Space Preservation & Ungrouping
  // -------------------------------------------------------------------------
  let project = createInitialProject();
  project.fileName = 'GroupedBadge';
  const baseStateId = project.states[0].id;
  const hoverStateId = 'state-hover';
  project.states.push({
    id: hoverStateId,
    name: 'Hover',
    isBase: false,
    trigger: 'hover',
    returnTrigger: 'none',
    transition: { type: 'timing', durationMs: 320, delayMs: 0, easing: [0.22, 1, 0.36, 1] },
    layers: {},
  });

  const parsedSvg = parseSvgToGraphic(SAMPLE_SVG, 'BrandLogo');
  assert.ok(parsedSvg);
  const graphic = parsedSvg.graphic;
  const svgSeed = seedLayerPropsFromSvg(graphic, 100, 80);
  project.layers = [
    { id: 'shape-a', name: 'Card', kind: 'shape', shapeType: 'rounded-rectangle', visible: true },
    { id: 'shape-b', name: 'Badge', kind: 'shape', shapeType: 'star-5', visible: true },
    { id: 'svg-logo', name: 'Brand Logo', kind: 'icon', visible: true, graphic },
  ];
  project.states[0].layers = {
    'shape-a': { x: -80, y: 35, width: 120, height: 80, rotation: 15, scale: 1.1, opacity: 1, fill: '#2563eb', radius: 14 },
    'shape-b': { x: 65, y: -25, width: 70, height: 70, rotation: -30, scale: 0.9, opacity: 0.9, fill: '#f59e0b' },
    'svg-logo': {
      ...svgSeed,
      x: 110,
      y: 75,
      width: 100,
      height: 80,
      rotation: 20,
      scale: 1,
      opacity: 1,
      svgEditMode: 'preserve',
    },
  };
  project.states[1].layers = {
    'shape-a': { x: -45, y: 60, rotation: 40, scale: 1.25 },
    'shape-b': { x: 95, y: -45, rotation: 18, scale: 1.15, opacity: 0.75 },
    'svg-logo': {
      x: 140,
      y: 95,
      rotation: -12,
      scale: 1.1,
      svgEditMode: 'preserve',
      svgPaintOverrides: {
        [graphic.paintSlots[0].id]: { paint: { kind: 'solid', color: '#10b981', opacity: 1 } },
      },
    },
  };

  const snapWorlds = (p, ids) =>
    [0, 1].map(sIdx =>
      Object.fromEntries(ids.map(id => [id, getLayerWorldSrt(p.layers, p.states, sIdx, id)])),
    );
  const assertClose = (a, b, tol, msg) => {
    assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ~= ${b} (diff ${Math.abs(a - b)})`);
  };
  const assertSrtMatches = (actual, expected, context) => {
    assertClose(actual.x, expected.x, 0.25, `${context} x`);
    assertClose(actual.y, expected.y, 0.25, `${context} y`);
    const rotDiff = Math.abs(((actual.rotation - expected.rotation + 540) % 360) - 180);
    assert.ok(rotDiff <= 0.2, `${context} rotation diff ${rotDiff}`);
    assertClose(actual.scale, expected.scale, 0.01, `${context} scale`);
    assert.equal(Boolean(actual.flipX), Boolean(expected.flipX), `${context} horizontal reflection`);
    assert.equal(Boolean(actual.flipY), Boolean(expected.flipY), `${context} vertical reflection`);
  };

  const preGroupWorlds = snapWorlds(project, ['shape-a', 'shape-b', 'svg-logo']);

  // Group shape-a + shape-b -> Inner Group
  const g1 = groupLayers(project, ['shape-a', 'shape-b'], createId, 'InnerGroup');
  assert.equal(g1.ok, true);
  project = g1.project;
  const innerGroupId = g1.groupId;

  // Verify exact world coords after InnerGroup across both Base & Hover!
  for (let sIdx = 0; sIdx < 2; sIdx++) {
    for (const id of ['shape-a', 'shape-b']) {
      assertSrtMatches(
        getLayerWorldSrt(project.layers, project.states, sIdx, id),
        preGroupWorlds[sIdx][id],
        `After InnerGroup state ${sIdx} ${id}`,
      );
    }
  }

  // Transform InnerGroup in Hover state (rotate + scale + opacity) before nesting in OuterGroup
  project.states[1].layers[innerGroupId] = {
    ...(project.states[1].layers[innerGroupId] ?? {}),
    x: (project.states[1].layers[innerGroupId]?.x ?? project.states[0].layers[innerGroupId].x) + 28,
    y: (project.states[1].layers[innerGroupId]?.y ?? project.states[0].layers[innerGroupId].y) - 16,
    rotation: 32,
    scale: 1.35,
    opacity: 0.65,
  };

  const preOuterWorlds = snapWorlds(project, ['shape-a', 'shape-b', 'svg-logo', innerGroupId]);

  // Group InnerGroup + svg-logo -> OuterGroup (2-level nesting!)
  const g2 = groupLayers(project, [innerGroupId, 'svg-logo'], createId, 'OuterGroup');
  assert.equal(g2.ok, true);
  project = g2.project;
  const outerGroupId = g2.groupId;
  const reflected = structuredClone(project);
  reflected.states[0].layers[outerGroupId].flipX = true;
  reflected.states[1].layers[outerGroupId] = { ...reflected.states[1].layers[outerGroupId], flipX: false, flipY: true };
  reflected.states[0].layers['shape-a'].flipY = true;
  const reflectedWorlds = snapWorlds(reflected, ['shape-a', 'svg-logo']);
  const movedIntoReflection = reparentLayer(reflected, 'svg-logo', innerGroupId);
  assert.equal(movedIntoReflection.ok, true);
  const reflectedUngroup = ungroupLayers(movedIntoReflection.project, [outerGroupId, innerGroupId]);
  assert.equal(reflectedUngroup.ok, true);
  for (let state = 0; state < 2; state++) for (const id of ['shape-a', 'svg-logo']) {
    assertSrtMatches(getLayerWorldSrt(movedIntoReflection.project.layers, movedIntoReflection.project.states, state, id),
      reflectedWorlds[state][id], `Reflected reparent ${state} ${id}`);
    assertSrtMatches(getLayerWorldSrt(reflectedUngroup.project.layers, reflectedUngroup.project.states, state, id),
      reflectedWorlds[state][id], `Reflected ungroup ${state} ${id}`);
  }

  const mapAfterOuter = new Map(project.layers.map(l => [l.id, l]));
  assert.equal(mapAfterOuter.get(innerGroupId).parentId, outerGroupId);
  assert.equal(mapAfterOuter.get('shape-a').parentId, innerGroupId);
  assert.equal(mapAfterOuter.get('svg-logo').parentId, outerGroupId);

  for (let sIdx = 0; sIdx < 2; sIdx++) {
    for (const id of ['shape-a', 'shape-b', 'svg-logo', innerGroupId]) {
      assertSrtMatches(
        getLayerWorldSrt(project.layers, project.states, sIdx, id),
        preOuterWorlds[sIdx][id],
        `After OuterGroup state ${sIdx} ${id}`,
      );
    }
  }

  // Test Ungroup OuterGroup and then InnerGroup -> preserves multi-state world SRTs & opacity distribution!
  const ugOuter = ungroupLayers(project, [outerGroupId]);
  assert.equal(ugOuter.ok, true);
  const ugInner = ungroupLayers(ugOuter.project, [innerGroupId]);
  assert.equal(ugInner.ok, true);
  for (let sIdx = 0; sIdx < 2; sIdx++) {
    for (const id of ['shape-a', 'shape-b', 'svg-logo']) {
      assertSrtMatches(
        getLayerWorldSrt(ugInner.project.layers, ugInner.project.states, sIdx, id),
        preOuterWorlds[sIdx][id],
        `After full Ungroup state ${sIdx} ${id}`,
      );
    }
  }
  // Opacity from InnerGroup in Hover (0.65) should distribute cleanly to shape-a (~0.65) and shape-b (0.75 * 0.65 = 0.488).
  assertClose(ugInner.project.states[1].layers['shape-a'].opacity, 0.65, 0.02, 'Ungroup distributed opacity shape-a');
  assertClose(ugInner.project.states[1].layers['shape-b'].opacity, 0.488, 0.02, 'Ungroup distributed opacity shape-b');

  // -------------------------------------------------------------------------
  // Suite B: Cycle Prevention, Zero-Scale Guard, v1->v2 Migration & Overlapping Selection
  // -------------------------------------------------------------------------
  assert.equal(canReparentLayer(project.layers, outerGroupId, innerGroupId), false);
  assert.equal(canReparentLayer(project.layers, outerGroupId, 'shape-a'), false);
  assert.equal(canReparentLayer(project.layers, innerGroupId, innerGroupId), false);
  const cycleAttempt = reparentLayer(project, outerGroupId, innerGroupId);
  assert.equal(cycleAttempt.ok, false);

  // Zero-scale parent guard
  const zeroScaleProj = structuredClone(project);
  zeroScaleProj.states[1].layers[outerGroupId] = {
    ...(zeroScaleProj.states[1].layers[outerGroupId] ?? {}),
    scale: 0,
  };
  const badReparent = reparentLayer(zeroScaleProj, 'shape-a', outerGroupId);
  assert.equal(badReparent.ok, false);

  // Overlapping selection collapse prevents double-moves when parent group & child both selected
  const topmost = getTopmostSelectedIds(project.layers, [outerGroupId, innerGroupId, 'shape-a', 'svg-logo']);
  assert.deepEqual(topmost, [outerGroupId]);

  // Hierarchy cycle repair
  const cyclic = normalizeHierarchy([
    { id: 'g1', name: 'G1', kind: 'group', visible: true, parentId: 'g2', childrenIds: ['g2'] },
    { id: 'g2', name: 'G2', kind: 'group', visible: true, parentId: 'g1', childrenIds: ['g1'] },
  ]);
  assert.equal(cyclic.filter(l => !l.parentId).length >= 1, true, 'Cycle repair breaks circular parent chain');

  // Non-destructive v1 -> v2 storage migration
  const v1Raw = {
    id: 'legacy-1',
    fileName: 'LegacyIcon',
    motionEngine: 'framer-motion',
    layers: [
      { id: 'svg-legacy', name: 'Logo', kind: 'icon', visible: true, graphic },
    ],
    states: [
      {
        id: 'default',
        name: 'Default',
        isBase: true,
        trigger: 'none',
        returnTrigger: 'none',
        transition: { type: 'spring', durationMs: 320, delayMs: 0, easing: [0.22, 1, 0.36, 1] },
        layers: {
          'svg-legacy': {
            x: 10,
            y: -5,
            width: 100,
            height: 80,
            svgEditMode: 'slots',
            paintSlots: graphic.paintSlots,
          },
        },
      },
    ],
  };
  const migrated = normalizeProject(v1Raw);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.layers[0].id, 'svg-legacy');
  assert.equal(migrated.states[0].layers['svg-legacy'].paintSlots.length, graphic.paintSlots.length);

  // -------------------------------------------------------------------------
  // Suite C: Duplication, Cross-Project Clipboard, Selection, History, Viewport & Commands
  // -------------------------------------------------------------------------
  const dupRes = duplicateSelectionInProject(project, [outerGroupId, 'shape-a'], DEFAULT_DUPLICATION_DISPLACEMENT, createId);
  assert.equal(dupRes.duplicatedIds.length, 1);
  const dupOuterId = dupRes.duplicatedIds[0];
  assert.notEqual(dupOuterId, outerGroupId);
  // Copied Outer group shifted by +16, -16 in Base state
  assertClose(
    dupRes.project.states[0].layers[dupOuterId].x,
    project.states[0].layers[outerGroupId].x + DEFAULT_DUPLICATION_DISPLACEMENT.dx,
    0.05,
    'Duplicated Outer x',
  );
  assertClose(
    dupRes.project.states[0].layers[dupOuterId].y,
    project.states[0].layers[outerGroupId].y + DEFAULT_DUPLICATION_DISPLACEMENT.dy,
    0.05,
    'Duplicated Outer y',
  );
  // Copied SVG leaf inherits cloned svgPaintOverrides without sharing object reference
  const dupSvgLayer = dupRes.project.layers.find(l => l.kind === 'icon' && l.id !== 'svg-logo');
  assert.ok(dupSvgLayer, 'Expected duplicated nested SVG leaf');
  assert.equal(dupRes.project.states[1].layers[dupSvgLayer.id].svgPaintOverrides[graphic.paintSlots[0].id].paint.color, '#10b981');

  // Cross-project clipboard with matched state (case/whitespace insensitive) + omitted unmatched state
  const sourceWithExtraState = structuredClone(project);
  sourceWithExtraState.states.push({
    id: 'state-pressed',
    name: 'Pressed',
    isBase: false,
    trigger: 'press',
    returnTrigger: 'none',
    transition: { type: 'spring', durationMs: 260, delayMs: 0, easing: [0.22, 1, 0.36, 1] },
    layers: {
      [outerGroupId]: { scale: 0.9, opacity: 0.7 },
    },
  });
  const clipPayload = buildClipboardPayload(sourceWithExtraState, [outerGroupId], project.id);
  const roundTripClip = parseClipboardPayload('CAC_LAYERS_V1:' + JSON.stringify(clipPayload));
  assert.ok(roundTripClip);

  const destProject = createInitialProject();
  destProject.states.push({
    id: 'different-hover-id',
    name: '  hover  ',
    isBase: false,
    trigger: 'hover',
    returnTrigger: 'none',
    transition: { type: 'timing', durationMs: 300, delayMs: 0, easing: [0.22, 1, 0.36, 1] },
    layers: {},
  });
  const pasteRes = pasteClipboardIntoProject(destProject, roundTripClip, createId);
  assert.equal(pasteRes.pastedIds.length, 1);
  assert.equal(pasteRes.unmatchedSourceStateCount, 1, 'Expected unmatched Pressed state omitted cleanly');
  const pastedOuterId = pasteRes.pastedIds[0];
  assert.ok(pasteRes.project.states[0].layers[pastedOuterId]);
  assert.ok(Object.keys(pasteRes.project.states[1].layers).length > 0, 'Matched Hover props copied');
  assert.equal(pasteRes.project.states.length, 2, 'Should never fabricate unmatched source states');

  // History Undo/Redo + selection pruning
  let hist = createEmptyHistory();
  const selA = { type: 'layers', ids: [outerGroupId], anchorId: outerGroupId };
  hist = pushHistoryEntry(hist, project, selA, 'Rename group');
  const mutatedProj = structuredClone(project);
  mutatedProj.layers = mutatedProj.layers.map(l => (l.id === outerGroupId ? { ...l, name: 'Renamed' } : l));
  const undone = undoHistoryStep(hist, mutatedProj, selA);
  assert.ok(undone);
  assert.equal(undone.project.layers.find(l => l.id === outerGroupId).name, 'OuterGroup');
  const redone = redoHistoryStep(undone.stack, undone.project, undone.selection);
  assert.ok(redone);
  assert.equal(redone.project.layers.find(l => l.id === outerGroupId).name, 'Renamed');

  // Viewport pointer-invariant zoom & clamping
  assert.equal(clampZoom(0.01), 0.1);
  assert.equal(clampZoom(20), 8);
  const artRect = { left: 100, top: 80, width: 800, height: 600 };
  const clientPt = { x: 640, y: 260 };
  const beforeWorldPt = clientToCanvasCartesian(clientPt.x, clientPt.y, artRect, INITIAL_VIEWPORT);
  const zoomedVp = zoomViewportAtClientPoint(INITIAL_VIEWPORT, 2.25, clientPt.x, clientPt.y, artRect);
  const afterWorldPt = clientToCanvasCartesian(clientPt.x, clientPt.y, artRect, zoomedVp);
  assertClose(afterWorldPt.x, beforeWorldPt.x, 0.01, 'Zoom cursor invariance x');
  assertClose(afterWorldPt.y, beforeWorldPt.y, 0.01, 'Zoom cursor invariance y');
  const fitVp = computeFitViewport(
    { minX: -200, maxX: 200, minY: -150, maxY: 150, width: 400, height: 300, centerX: 0, centerY: 0 },
    { width: 800, height: 600 },
  );
  assert.ok(fitVp.zoom > 1 && fitVp.zoom <= 4);

  // Command registry & isolation
  const penTool = EDITOR_TOOL_REGISTRY.find(t => t.id === 'pen');
  assert.equal(penTool?.enabled, true);
  const penKey = { key: 'p', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  assert.equal(matchEditorCommand(penKey, { preview: false, modalOpen: false, target: null })?.command, 'tool.pen');
  assert.equal(matchEditorCommand(penKey, { preview: true, modalOpen: false, target: null }), null);
  assert.equal(matchEditorCommand(penKey, { preview: false, modalOpen: true, target: null }), null);
  assert.equal(matchEditorCommand({ key: 'g', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }, { preview: true, modalOpen: false, target: null }), null);
  assert.equal(matchEditorCommand({ key: 'v', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }, { preview: false, modalOpen: false, target: null })?.command, 'tool.select');
  assert.equal(matchEditorCommand({ key: 'g', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }, { preview: false, modalOpen: false, target: null })?.command, 'edit.group');
  assert.equal(matchEditorCommand({ key: 'g', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, { preview: false, modalOpen: false, target: null })?.command, 'edit.ungroup');
  assert.equal(matchEditorCommand({ key: '!', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false }, { preview: false, modalOpen: false, target: null })?.command, 'view.fitArtwork');
  assert.equal(matchEditorCommand({ key: '@', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false }, { preview: false, modalOpen: false, target: null })?.command, 'view.zoomToSelection');
  assert.equal(isEditableEventTarget(null), false);

  // Selection helpers (nested hit-testing + range + toggle + marquee)
  const hitRoot = resolveCanvasHitTarget(project.layers, 'shape-a', null, false);
  assert.equal(hitRoot.targetId, outerGroupId);
  const hitInOuter = resolveCanvasHitTarget(project.layers, 'shape-a', outerGroupId, false);
  assert.equal(hitInOuter.targetId, innerGroupId);
  const hitDeep = resolveCanvasHitTarget(project.layers, 'shape-a', null, true);
  assert.equal(hitDeep.targetId, 'shape-a');
  const rangeSel = selectRangeInList([outerGroupId, innerGroupId, 'shape-a', 'shape-b', 'svg-logo'], { type: 'layers', ids: [innerGroupId], anchorId: innerGroupId }, 'shape-b');
  assert.deepEqual(rangeSel.ids, [innerGroupId, 'shape-a', 'shape-b']);
  const toggledOff = toggleLayerInSelection({ type: 'layers', ids: ['shape-a'], anchorId: 'shape-a' }, 'shape-a');
  assert.equal(toggledOff.type, 'none');
  const marqueeHits = findLayersIntersectingMarquee(
    project.layers,
    project.states,
    0,
    { minX: -500, maxX: 500, minY: -500, maxY: 500, width: 1000, height: 1000, centerX: 0, centerY: 0 },
    null,
  );
  assert.deepEqual(marqueeHits, [outerGroupId]);

  // Verify composeSrt + relativeSrt exact round-trip
  const srtA = { x: 45, y: -32, rotation: 27, scale: 1.4 };
  const srtB = { x: -18, y: 24, rotation: -63, scale: 0.85 };
  const inv = relativeSrt(srtA, composeSrt(srtA, srtB));
  assert.equal(inv.degenerate, false);
  assertSrtMatches(inv.srt, srtB, 'compose/relative roundtrip');

  // -------------------------------------------------------------------------
  // Suite D: 3-Engine Codegen, Strict tsc, Nested DOM SSR & Starter ZIP
  // -------------------------------------------------------------------------
  for (const engine of ['framer-motion', 'animejs', 'css']) {
    const sized = { ...project, motionEngine: engine };
    const tsx = generateComponentCode(sized, 'tsx');
    const jsx = generateComponentCode(sized, 'jsx');
    const diags = checkStrictTsx(tsx.code, `Grouped-${engine}.tsx`);
    assert.deepEqual(diags, [], `Strict tsc errors on nested group export (${engine}): ${diags.join('; ')}`);

    assert.ok(tsx.code.includes('OuterGroup'), `Expected OuterGroup comment/label in ${engine} TSX`);
    assert.ok(tsx.code.includes('InnerGroup'), `Expected InnerGroup comment/label in ${engine} TSX`);
    assert.ok(jsx.code.length > 200, `Expected non-empty JSX export for ${engine}`);
    for (const forbidden of ['editor-floating-toolbar', 'canvas-zoom-hud', 'marquee-selection-box', 'selection-box', 'is-entered-group']) {
      assert.equal(tsx.code.includes(forbidden), false, `Export (${engine}) must not leak editor UI token ${forbidden}`);
    }

    assert.ok(tsx.code.includes('GroupLayerFrame'), `Expected GroupLayerFrame type in ${engine} TSX`);
    assert.ok(tsx.code.includes('0.65'), `Expected group state opacity 0.65 in ${engine} TSX`);
    const vMod = `virtual:grouped-check-${engine}.tsx`;
    modules.set(vMod, tsx.code);
    const modExports = await server.ssrLoadModule(vMod);
    const Comp = modExports.GroupedBadge ?? modExports.default;
    const html = renderToStaticMarkup(createElement(Comp));
    const divCount = (html.match(/<div\b/g) ?? []).length;
    assert.ok(divCount >= 5, `Expected nested root + group + child divs (>=5) in SSR output (${engine}), got ${divCount}`);
    assert.ok(html.includes('<svg'), `Expected grouped SVG artwork in SSR output (${engine})`);
    assert.ok(html.includes('M10 10 L50 10 L30 60 Z'), `Expected SVG path inside nested group (${engine})`);
    const hoverHtml = renderToStaticMarkup(createElement(Comp, { stateOverride: 'Hover' }));
    assert.ok(hoverHtml.includes('#10b981') || hoverHtml.includes('16, 185, 129'), `Expected grouped SVG Hover Selection Color inside nested group (${engine})`);

    const zip = createStarterZip(tsx, 'tsx');
    const decodedFiles = new TextDecoder().decode(zip);
    assert.ok(decodedFiles.includes('src/components/GroupedBadge.tsx'), `Missing component file in Starter ZIP (${engine})`);
  }

  console.log('Passed: Phase 3 Batch 2 nested grouping math, multi-state ungroup, cycle guard, duplication, cross-project clipboard, history, viewport, commands & 3-engine grouped SSR/TSX.');
} finally {
  await server.close();
}
