import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
});

try {
  const { normalizeNativeTextRuns: normalize, patchNativeTextRange: patch, rebaseNativeTextRuns: rebase } =
    await server.ssrLoadModule('/src/playground/nativeTextRuns.ts');
  const { normalizeProject } = await server.ssrLoadModule('/src/playground/storage.ts');
  const { createInitialProject } = await server.ssrLoadModule('/src/playground/defaults.ts');
  const { buildClipboardPayload, duplicateSelectionInProject, pasteClipboardIntoProject } =
    await server.ssrLoadModule('/src/playground/duplication.ts');
  const { createEmptyHistory, pushHistoryEntry, undoHistoryStep, redoHistoryStep } =
    await server.ssrLoadModule('/src/playground/history.ts');

  const text = 'CAC';
  const original = [{ id: 'a', start: 0, end: 3, style: { size: 32 } }];
  const styled = patch(text, original, 1, 2, { fill: 'F00', fillOpacity: 0, underline: false });
  assert.deepEqual(styled.map(run => run.style), [
    { size: 32 }, { size: 32, fill: '#ff0000', fillOpacity: 0, underline: false }, { size: 32 },
  ]);
  assert.equal(styled[0].id, 'a');
  assert.equal(new Set(styled.map(run => run.id)).size, 3);
  assert.deepEqual(patch(text, styled, 1, 2, { fill: undefined, fillOpacity: undefined, underline: undefined }), original);
  assert.equal(patch(text, original, 0, 3, { size: undefined }), undefined);
  assert.deepEqual(normalize(text, JSON.parse(JSON.stringify(styled))), styled);
  assert.equal(normalize(text, [{ id: 'invalid', start: 0, end: 4, style: { size: 10 } }]), undefined);
  assert.equal(normalize(text, [{ id: 'invalid', start: 0, end: 3, style: { fill: 'url(other)', size: Infinity } }]), undefined);
  assert.equal(normalize(text, [{ ...original[0], style: { underline: false, tracking: { unit: 'percent', value: -200 } } }])[0].style.tracking.value, -100);
  const collide = normalize(text, [{ ...original[0], end: 2 }, { ...original[0], start: 1, style: { size: 22 } }]);
  assert.deepEqual(collide.map(({ start, end }) => [start, end]), [[0, 2], [2, 3]]);
  assert.notEqual(collide[0].id, collide[1].id);

  const multilingual = 'e\u0301👩🏽‍💻কো कि العربية';
  for (const offset of [1, 3, 4, 5, 6, 7, 8, 10, 13]) {
    assert.equal(patch(multilingual, undefined, offset, multilingual.length, { size: 20 }), undefined, `unsafe offset ${offset}`);
  }
  const multilingualRuns = patch(multilingual, undefined, 2, 9, { fillOpacity: 0.5 });
  assert.equal(multilingual.slice(multilingualRuns[0].start, multilingualRuns[0].end), '👩🏽‍💻');

  assert.deepEqual(rebase(text, 'XCAC', styled).map(run => [run.start, run.end]), [[1, 2], [2, 3], [3, 4]]);
  assert.deepEqual(rebase(text, 'CXAC', original), [{ ...original[0], end: 4 }]);
  assert.deepEqual(rebase(text, 'C', styled, { start: 0, end: 2 }), [{ ...styled[2], start: 0, end: 1 }]);
  assert.deepEqual(rebase('AAA', 'AA', styled, { start: 0, end: 1 }).map(run => run.id), [styled[1].id, styled[2].id]);
  assert.deepEqual(rebase('eX', 'e\u0301X', [{ ...original[0], end: 1 }], { start: 1, end: 1 }), [{ ...original[0], end: 2 }]);

  const layer = { id: 'text', name: 'Text', kind: 'text', visible: true, text };
  const legacy = { ...createInitialProject(), schemaVersion: 1, layers: [layer] };
  assert.equal(normalizeProject(legacy).layers[0].runs, undefined);
  const project = { ...legacy, schemaVersion: 2, layers: [{ ...layer, runs: original }] };
  const changed = { ...project, layers: [{ ...layer, runs: styled }] };
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(changed))).layers[0].runs, styled);
  let nextId = 0;
  const id = () => `new-${++nextId}`;
  const duplicated = duplicateSelectionInProject(changed, ['text'], { dx: 0, dy: 0 }, id);
  assert.deepEqual(duplicated.project.layers.find(item => item.id === duplicated.duplicatedIds[0]).runs, styled);
  const clipboard = buildClipboardPayload(changed, ['text'], 'source');
  const pasted = pasteClipboardIntoProject(createInitialProject(), JSON.parse(JSON.stringify(clipboard)), id);
  assert.deepEqual(pasted.project.layers[0].runs, styled);
  const selection = { type: 'layers', ids: ['text'], primaryId: 'text' };
  const stack = pushHistoryEntry(createEmptyHistory(), project, selection, 'Edit text style');
  const undone = undoHistoryStep(stack, changed, selection);
  assert.deepEqual(undone.project.layers[0].runs, original);
  assert.deepEqual(redoHistoryStep(undone.stack, undone.project, selection).project.layers[0].runs, styled);
  const { editSharedText, resolveStateText, typographyStatePatch } = await server.ssrLoadModule('/src/playground/stateTypography.ts');
  const { normalizeNativeTypography } = await server.ssrLoadModule('/src/playground/nativeTextModel.ts');
  const shared = { ...layer, text: 'AAA', runs: [{ id: 'shared', start: 0, end: 3, style: { size: 40 } }] };
  const secondary = { id: 'hover', name: 'Hover', root: {}, layers: { text: {
    textTypography: { size: 55, letterSpacing: 2 },
    textRuns: [{ id: 'first', start: 0, end: 1, style: { fill: '#ff0000' } },
      { id: 'second', start: 1, end: 2, style: { size: 48, axes: { wdth: 76 } } }],
  } } };
  const stateProject = { ...project, layers: [shared], states: [...project.states, secondary] };
  const restored = normalizeProject(JSON.parse(JSON.stringify(stateProject)));
  assert.deepEqual(restored.states[1].layers.text.textRuns, secondary.layers.text.textRuns);
  const stateText = resolveStateText(restored.layers[0], restored.states, 1);
  assert.equal(stateText.typography.size, 55);
  assert.deepEqual(stateText.runs.map(run => run.style.size), [40, 48, 40]);
  const remapped = editSharedText(stateProject, shared, 'AA', original.map(run => ({ ...run, end: 2 })),
    [{ text: 'AA', range: { start: 0, end: 1 } }]);
  assert.deepEqual(remapped.states[1].layers.text.textRuns, [{ ...secondary.layers.text.textRuns[1], start: 0, end: 1 }]);
  const sameText = editSharedText(stateProject, shared, 'AAA', shared.runs, [
    { text: 'AA', range: { start: 0, end: 1 } }, { text: 'AAA', range: { start: 2, end: 2 } },
  ]);
  assert.deepEqual(sameText.states[1].layers.text.textRuns, remapped.states[1].layers.text.textRuns);
  const defaultType = normalizeNativeTypography(shared.typography);
  assert.deepEqual(typographyStatePatch(defaultType, stateText.typography, { ...stateText.typography, size: defaultType.size },
    secondary.layers.text.textTypography), { letterSpacing: 2 });
  const duplicateStateText = duplicateSelectionInProject(stateProject, ['text'], { dx: 0, dy: 0 }, id);
  assert.deepEqual(duplicateStateText.project.states[1].layers[duplicateStateText.duplicatedIds[0]].textRuns, secondary.layers.text.textRuns);
  const copiedStateText = buildClipboardPayload(stateProject, ['text'], 'source');
  const targetWithHover = { ...createInitialProject(), states: [project.states[0], { ...secondary, layers: {} }] };
  const pastedStateText = pasteClipboardIntoProject(targetWithHover, JSON.parse(JSON.stringify(copiedStateText)), id);
  assert.deepEqual(pastedStateText.project.states[1].layers[pastedStateText.project.layers[0].id].textRuns, secondary.layers.text.textRuns);
  console.log('Native text run normalization, multilingual grapheme boundaries, editing, persistence, clipboard, duplication and history passed.');
} finally {
  await server.close();
}
