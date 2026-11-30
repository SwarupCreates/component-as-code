import {
  colorWithOpacity,
  normalizeHex,
  resolveLayerProps,
  resolveRootProps,
  type ComponentProject,
  type LayerBase,
} from './types';

export type ExportFormat = 'tsx' | 'jsx';

export type GeneratedComponent = {
  componentName: string;
  fileName: string;
  code: string;
  warnings: string[];
};

const RESERVED_IDENTIFIERS = new Set([
  'Component',
  'Function',
  'Object',
  'String',
  'Number',
  'Boolean',
  'Array',
  'Symbol',
  'Error',
  'Promise',
  'Map',
  'Set',
  'Date',
  'RegExp',
  'Window',
  'Document',
  'Element',
  'Event',
  'React',
]);

export function toComponentName(rawName: string): string {
  const words = rawName
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let pascal = words
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');

  if (!pascal) pascal = 'UntitledComponent';
  if (/^[0-9]/.test(pascal)) pascal = 'Component' + pascal;
  if (RESERVED_IDENTIFIERS.has(pascal)) pascal += 'Component';
  return pascal;
}

function formatCssColor(hex: string, opacity: number): string {
  const safeHex = normalizeHex(hex);
  if (opacity >= 0.999) return safeHex;
  return colorWithOpacity(safeHex, opacity);
}

function parseViewBoxSize(viewBox: string): { w: number; h: number } {
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  return {
    w: parts[2] > 0 ? parts[2] : 24,
    h: parts[3] > 0 ? parts[3] : 24,
  };
}

function computeStageBounds(project: ComponentProject, visibleLayers: LayerBase[]) {
  if (!visibleLayers.length) {
    return { width: 180, height: 180 };
  }

  let maxHalfW = 70;
  let maxHalfH = 70;

  for (let sIdx = 0; sIdx < project.states.length; sIdx++) {
    const root = resolveRootProps(project.states, sIdx);
    const rad = (root.rotation * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));

    for (const layer of visibleLayers) {
      const p = resolveLayerProps(project.states, sIdx, layer.id);
      const halfW = (p.width * p.scale) / 2 + p.strokeWidth;
      const halfH = (p.height * p.scale) / 2 + p.strokeWidth;
      const rx = (Math.abs(p.x) + halfW) * root.scale;
      const ry = (Math.abs(p.y) + halfH) * root.scale;
      const rotHalfW = rx * absCos + ry * absSin + Math.abs(root.x);
      const rotHalfH = rx * absSin + ry * absCos + Math.abs(root.y);
      maxHalfW = Math.max(maxHalfW, rotHalfW);
      maxHalfH = Math.max(maxHalfH, rotHalfH);
    }
  }

  return {
    width: Math.ceil(maxHalfW * 2 + 24),
    height: Math.ceil(maxHalfH * 2 + 24),
  };
}

function indent(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map(line => (line ? pad + line : line))
    .join('\n');
}

function quoteKey(key: string): string {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

export function generateReactComponent(
  project: ComponentProject,
  format: ExportFormat,
): GeneratedComponent {
  const isTs = format === 'tsx';
  const componentName = toComponentName(project.fileName);
  const fileName = `${componentName}.${format}`;
  const visibleLayers = project.layers.filter(l => l.visible);
  const hiddenCount = project.layers.length - visibleLayers.length;
  const warnings: string[] = [];

  if (hiddenCount > 0) {
    warnings.push(
      `${hiddenCount} hidden ${hiddenCount === 1 ? 'layer was' : 'layers were'} omitted from exported JSX.`,
    );
  }
  if (!visibleLayers.length) {
    warnings.push('No visible layers on canvas — exported component renders an empty container.');
  }

  // Deduplicate state names safely so generated object keys and types are always unique.
  const seenNames = new Set<string>();
  const uniqueStates = project.states
    .map((st, idx) => ({ st, idx }))
    .filter(({ st }) => {
      if (seenNames.has(st.name)) return false;
      seenNames.add(st.name);
      return true;
    });

  const stateNames = uniqueStates.map(({ st }) => st.name);
  const baseStateName = stateNames[0] ?? 'Default';
  const hoverStateName = stateNames.find(n => n.trim().toLowerCase() === 'hover') ?? null;
  const selectedStateName = stateNames.find(n => n.trim().toLowerCase() === 'selected') ?? null;
  const hasInteractiveStates = Boolean(hoverStateName || selectedStateName);

  const stage = computeStageBounds(project, visibleLayers);

  // Build resolved per-state visual snapshot map.
  const stateEntries = uniqueStates.map(({ st, idx: sIdx }) => {
    const root = resolveRootProps(project.states, sIdx);
    const rootTransform = `translate(${root.x}px, ${-root.y}px) rotate(${root.rotation}deg) scale(${root.scale})`;

    const layerSnapshots = visibleLayers.map(layer => {
      const p = resolveLayerProps(project.states, sIdx, layer.id);
      const fill = formatCssColor(p.fill, p.fillOpacity);
      const stroke = formatCssColor(p.stroke, p.strokeOpacity);
      const transform = `translate(${p.x}px, ${-p.y}px) rotate(${p.rotation}deg) scale(${p.scale})`;

      let svgStrokeWidth = 0;
      if (layer.kind === 'icon' && layer.graphic && p.strokeWidth > 0) {
        const vb = parseViewBoxSize(layer.graphic.viewBox);
        const avg = Math.max(1, (p.width + p.height) / 2);
        svgStrokeWidth = Number(((p.strokeWidth * Math.max(vb.w, vb.h)) / avg).toFixed(3));
      }

      return {
        id: layer.id,
        width: p.width,
        height: p.height,
        transform,
        fill,
        stroke,
        strokeWidth: p.strokeWidth,
        svgStrokeWidth,
        cornerRadius: p.cornerRadius,
      };
    });

    return { name: st.name, rootTransform, layers: layerSnapshots };
  });

  const stateMapLines = stateEntries
    .map(entry => {
      const layerLines = entry.layers
        .map(l =>
          [
            `      ${quoteKey(l.id)}: {`,
            `        width: ${l.width},`,
            `        height: ${l.height},`,
            `        transform: ${JSON.stringify(l.transform)},`,
            `        fill: ${JSON.stringify(l.fill)},`,
            `        stroke: ${JSON.stringify(l.stroke)},`,
            `        strokeWidth: ${l.strokeWidth},`,
            `        svgStrokeWidth: ${l.svgStrokeWidth},`,
            `        cornerRadius: ${l.cornerRadius},`,
            `      },`,
          ].join('\n'),
        )
        .join('\n');

      return [
        `  ${quoteKey(entry.name)}: {`,
        `    rootTransform: ${JSON.stringify(entry.rootTransform)},`,
        `    layers: {`,
        layerLines,
        `    },`,
        `  },`,
      ].join('\n');
    })
    .join('\n');

  const layerJsxBlocks = visibleLayers
    .map((layer, index) => {
      const varName = `layer${index}`;
      const baseStyle = [
        `position: 'absolute',`,
        `left: '50%',`,
        `top: '50%',`,
        `width: ${varName}.width,`,
        `height: ${varName}.height,`,
        `marginLeft: -${varName}.width / 2,`,
        `marginTop: -${varName}.height / 2,`,
        `transform: ${varName}.transform,`,
        `transition: 'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1), width 220ms ease, height 220ms ease',`,
      ];

      if (layer.kind === 'shape') {
        return [
          `{/* ${layer.name} */}`,
          `<div`,
          `  style={{`,
          indent(
            [
              ...baseStyle,
              `boxSizing: 'border-box',`,
              `backgroundColor: ${varName}.fill,`,
              `borderRadius: ${varName}.cornerRadius,`,
              `border: ${varName}.strokeWidth > 0 ? \`\${${varName}.strokeWidth}px solid \${${varName}.stroke}\` : 'none',`,
              `boxShadow: '0 7px 14px rgba(60, 57, 39, 0.13)',`,
              `transition: 'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1), background-color 250ms ease, border-color 250ms ease, border-width 200ms ease, border-radius 250ms ease',`,
            ].join('\n'),
            4,
          ),
          `  }}`,
          `/>`,
        ].join('\n');
      }

      const graphic = layer.graphic;
      const viewBox = graphic?.viewBox ?? '0 0 24 24';
      const paths = graphic?.paths ?? [];
      const pathEls = paths
        .map(
          d =>
            `<path\n` +
            `    d=${JSON.stringify(d)}\n` +
            `    fill={${varName}.fill}\n` +
            `    stroke={${varName}.strokeWidth > 0 ? ${varName}.stroke : 'none'}\n` +
            `    strokeWidth={${varName}.svgStrokeWidth}\n` +
            `    strokeLinejoin="round"\n` +
            `    strokeLinecap="round"\n` +
            `    style={{ transition: 'fill 250ms ease, stroke 250ms ease, stroke-width 200ms ease' }}\n` +
            `  />`,
        )
        .join('\n  ');

      return [
        `{/* ${layer.name} */}`,
        `<div`,
        `  style={{`,
        indent(baseStyle.join('\n'), 4),
        `  }}`,
        `>`,
        `  <svg`,
        `    viewBox=${JSON.stringify(viewBox)}`,
        `    aria-hidden="true"`,
        `    style={{ width: '100%', height: '100%', display: 'block', overflow: 'visible' }}`,
        `  >`,
        `    ${pathEls}`,
        `  </svg>`,
        `</div>`,
      ].join('\n');
    })
    .join('\n');

  const layerBindings = visibleLayers
    .map(
      (layer, index) =>
        `  const layer${index} = activeVisual.layers[${JSON.stringify(layer.id)}];`,
    )
    .join('\n');

  const stateUnionType = stateNames.map(n => JSON.stringify(n)).join(' | ');

  const tsTypesBlock = isTs
    ? [
        `export type ${componentName}State = ${stateUnionType};`,
        ``,
        `export interface ${componentName}Props {`,
        `  /** Controlled active state override */`,
        `  state?: ${componentName}State;`,
        `  className?: string;`,
        `  style?: CSSProperties;`,
        `  'aria-label'?: string;`,
        ...(selectedStateName ? [`  onSelectChange?: (selected: boolean) => void;`] : []),
        `}`,
        ``,
        `interface LayerVisual {`,
        `  width: number;`,
        `  height: number;`,
        `  transform: string;`,
        `  fill: string;`,
        `  stroke: string;`,
        `  strokeWidth: number;`,
        `  svgStrokeWidth: number;`,
        `  cornerRadius: number;`,
        `}`,
        ``,
        `interface StateVisual {`,
        `  rootTransform: string;`,
        `  layers: Record<string, LayerVisual>;`,
        `}`,
        ``,
      ].join('\n')
    : '';

  const importSpecifiers = [
    ...(hasInteractiveStates ? ['useState'] : []),
    ...(isTs ? ['type CSSProperties'] : []),
  ];
  const importLine = importSpecifiers.length
    ? `import { ${importSpecifiers.join(', ')} } from 'react';`
    : '';

  const stateDecl = isTs
    ? `const STATES: Record<${componentName}State, StateVisual> = {\n${stateMapLines}\n};`
    : `const STATES = {\n${stateMapLines}\n};`;

  const propFields = [
    `  state,`,
    `  className,`,
    `  style,`,
    `  'aria-label': ariaLabel = ${JSON.stringify(project.fileName)},`,
    ...(selectedStateName ? [`  onSelectChange,`] : []),
  ].join('\n');

  const propsParam = isTs
    ? `{\n${propFields}\n}: ${componentName}Props = {}`
    : `{\n${propFields}\n} = {}`;

  const activeStateComputation = hasInteractiveStates
    ? `  const resolvedState${isTs ? `: ${componentName}State` : ''} =\n` +
      `    state ??\n` +
      `    (${selectedStateName ? `selected ? ${JSON.stringify(selectedStateName)} : ` : ''}` +
      `${hoverStateName ? `hovered ? ${JSON.stringify(hoverStateName)} : ` : ''}` +
      `${JSON.stringify(baseStateName)});`
    : `  const resolvedState${isTs ? `: ${componentName}State` : ''} = state ?? ${JSON.stringify(baseStateName)};`;

  const rootTag = hasInteractiveStates ? 'button' : 'div';
  const interactiveAttrs = hasInteractiveStates
    ? [
        `      type="button"`,
        `      aria-label={ariaLabel}`,
        ...(selectedStateName ? [`      aria-pressed={selected}`] : []),
        ...(hoverStateName
          ? [
              `      onPointerEnter={e => {`,
              `        if (e.pointerType !== 'touch') setHovered(true);`,
              `      }}`,
              `      onPointerLeave={() => setHovered(false)}`,
              `      onFocus={() => setHovered(true)}`,
              `      onBlur={() => setHovered(false)}`,
            ]
          : []),
        ...(selectedStateName
          ? [
              `      onClick={() => {`,
              `        setSelected(prev => {`,
              `          const next = !prev;`,
              `          onSelectChange?.(next);`,
              `          return next;`,
              `        });`,
              `      }}`,
            ]
          : []),
      ].join('\n')
    : `      aria-label={ariaLabel}`;

  const hookLines = [
    ...(hoverStateName ? [`  const [hovered, setHovered] = useState(false);`] : []),
    ...(selectedStateName ? [`  const [selected, setSelected] = useState(false);`] : []),
  ].join('\n');

  const lines = [
    importLine,
    ``,
    tsTypesBlock + stateDecl,
    ``,
    `export function ${componentName}(${propsParam}) {`,
    ...(hookLines ? [hookLines] : []),
    activeStateComputation,
    `  const activeVisual = STATES[resolvedState] ?? STATES[${JSON.stringify(baseStateName)}];`,
    ...(layerBindings ? [layerBindings] : []),
    ``,
    `  return (`,
    `    <${rootTag}`,
    interactiveAttrs,
    `      className={className}`,
    `      style={{`,
    `        position: 'relative',`,
    `        display: 'inline-grid',`,
    `        placeItems: 'center',`,
    `        width: ${stage.width},`,
    `        height: ${stage.height},`,
    `        padding: 0,`,
    `        border: 0,`,
    `        background: 'transparent',`,
    ...(hasInteractiveStates ? [`        cursor: 'pointer',`] : []),
    `        ...style,`,
    `      }}`,
    `    >`,
    `      <div`,
    `        style={{`,
    `          position: 'relative',`,
    `          width: 0,`,
    `          height: 0,`,
    `          transform: activeVisual.rootTransform,`,
    `          transition: 'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1)',`,
    `        }}`,
    `      >`,
    layerJsxBlocks ? indent(layerJsxBlocks, 8) : '',
    `      </div>`,
    `    </${rootTag}>`,
    `  );`,
    `}`,
    ``,
    `export default ${componentName};`,
    ``,
  ];

  return {
    componentName,
    fileName,
    code: lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n'),
    warnings,
  };
}
