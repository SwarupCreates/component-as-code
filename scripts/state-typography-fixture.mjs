const axisRuns = values => values.map((axes, index) => ({
  id: 'letter-' + index, start: index, end: index + 1, style: { axes },
}));
const transition = { animation: 'smart-animate', easing: 'linear', durationMs: 1400 };
const state = (id, name, interactions, layers, isBase = false) => ({
  id, name, interactions, layers, isBase, root: { x: 0, y: 0, rotation: 0, scale: 1 },
});
const interaction = (trigger, destinationStateId) => ({
  id: trigger + destinationStateId, trigger, action: 'change-to', destinationStateId, transition,
});
const hover = axisRuns([{ wght: 860, wdth: 142 }, { wght: 250, wdth: 54 }, { slnt: -10 }]);
const pressed = axisRuns([{ wght: 310, wdth: 64 }, { wght: 740, wdth: 135 }, { wght: 620, slnt: -4 }]);
export const project = {
  fileName: 'State Typography Fixture', motionEngine: 'framer-motion',
  layers: [{ id: 'cac', name: 'CAC', kind: 'text', visible: true, text: 'CAC',
    font: { family: 'Roboto Flex', weight: 400, style: 'normal', metadata: {
      variants: [{ style: 'normal', weight: 400 }], scripts: ['Latin'], axes: [
        { tag: 'wght', min: 100, max: 1000, initial: 400 },
        { tag: 'wdth', min: 25, max: 151, initial: 100 },
        { tag: 'slnt', min: -10, max: 0, initial: 0 },
      ],
    } },
    typography: { size: 84, lineHeight: 1.25, wrap: true, align: 'center', letterSpacing: 0, sizing: 'auto-width' } },
  { id: 'nested', name: 'Rotated and reflected', kind: 'group', visible: true, childrenIds: ['wrapped'] },
  { id: 'wrapped', name: 'Auto height', kind: 'text', visible: true, parentId: 'nested', text: 'Wrapped text across multiple lines',
    typography: { size: 18, lineHeight: 1.25, wrap: true, align: 'start', letterSpacing: 0, sizing: 'auto-height' } },
  { id: 'fixed', name: 'Fixed', kind: 'text', visible: true, text: 'Fixed frame',
    typography: { size: 20, lineHeight: 1.25, wrap: true, align: 'start', letterSpacing: 0, sizing: 'fixed' } }],
  states: [
    state('rest', 'Default', [interaction('while-hovering', 'hover')], {
      cac: { width: 220, height: 120 },
      nested: { width: 160, height: 120, x: -230, rotation: 17, flipX: true },
      wrapped: { width: 142, height: 30 },
      fixed: { width: 116, height: 70, x: 210 },
    }, true),
    state('hover', 'Hover', [interaction('while-pressing', 'pressed'), interaction('mouse-leave', 'rest')], {
      cac: { x: 25, rotation: 12, scale: 1.12, opacity: 0.8, textRuns: hover, textTypography: { size: 106 } },
      wrapped: { textTypography: { size: 35 } },
      fixed: { textTypography: { size: 40 } },
    }),
    state('pressed', 'Pressed', [], { cac: { textRuns: pressed, textTypography: { size: 92 } } }),
  ],
};
