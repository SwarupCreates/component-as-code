import { sanitizeIdentifier, serializeSvgNodesToJsx } from './svgToReact';
import {
  colorWithOpacity,
  resolveLayerProps,
  resolveRootProps,
  type ComponentProject,
  type LayerBase,
} from './types';

function parseViewBoxSize(viewBox: string): { w: number; h: number } {
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  return {
    w: parts[2] > 0 ? parts[2] : 24,
    h: parts[3] > 0 ? parts[3] : 24,
  };
}

function safeComment(text: string): string {
  return text.replace(/\*\//g, '* /');
}

function computeStageBounds(project: ComponentProject): { width: number; height: number } {
  let maxHalfX = 96;
  let maxHalfY = 96;

  project.states.forEach((_, stateIdx) => {
    const root = resolveRootProps(project.states, stateIdx);
    const rootScale = Math.max(1, root.scale);
    for (const layer of project.layers) {
      if (!layer.visible) continue;
      const p = resolveLayerProps(project.states, stateIdx, layer.id);
      const halfW = (p.width * p.scale) / 2 + Math.abs(p.x) + p.strokeWidth;
      const halfH = (p.height * p.scale) / 2 + Math.abs(p.y) + p.strokeWidth;
      maxHalfX = Math.max(maxHalfX, (halfW + Math.abs(root.x)) * rootScale + 24);
      maxHalfY = Math.max(maxHalfY, (halfH + Math.abs(root.y)) * rootScale + 24);
    }
  });

  return {
    width: Math.ceil(maxHalfX * 2),
    height: Math.ceil(maxHalfY * 2),
  };
}

type LayerCodeParts = {
  varBlock: string;
  jsxBlock: string;
};

function buildLayerCode(
  project: ComponentProject,
  layer: LayerBase,
  idx: number,
  stateKeyExpr: string,
  ts: boolean,
): LayerCodeParts {
  const safeBase = sanitizeIdentifier(layer.name, `Layer${idx + 1}`);
  const varName = `${safeBase.charAt(0).toLowerCase()}${safeBase.slice(1)}${idx + 1}States`;
  const defaultKey = JSON.stringify(project.states[0]?.name ?? 'Default');

  if (layer.kind === 'shape') {
    const entries = project.states.map((st, sIdx) => {
      const p = resolveLayerProps(project.states, sIdx, layer.id);
      const fillRgba = colorWithOpacity(p.fill, p.fillOpacity);
      const strokeRgba = colorWithOpacity(p.stroke, p.strokeOpacity);
      return (
        `    ${JSON.stringify(st.name)}: {\n` +
        `      width: ${p.width},\n` +
        `      height: ${p.height},\n` +
        `      marginLeft: ${-p.width / 2},\n` +
        `      marginTop: ${-p.height / 2},\n` +
        `      transform: ${JSON.stringify(`translate(${p.x}px, ${-p.y}px) rotate(${p.rotation}deg) scale(${p.scale})`)},\n` +
        `      backgroundColor: ${JSON.stringify(fillRgba)},\n` +
        `      borderRadius: ${p.cornerRadius},\n` +
        `      border: ${JSON.stringify(p.strokeWidth > 0 ? `${p.strokeWidth}px solid ${strokeRgba}` : 'none')},\n` +
        `      boxShadow: '0 7px 14px rgba(60, 57, 39, 0.13)',\n` +
        `    }`
      );
    });

    return {
      varBlock:
        `  const ${varName}${ts ? ': Record<string, CSSProperties>' : ''} = {\n` +
        `${entries.join(',\n')}\n` +
        `  };`,
      jsxBlock:
        `        {/* ${safeComment(layer.name)} */}\n` +
        `        <div\n` +
        `          style={{\n` +
        `            position: 'absolute',\n` +
        `            left: '50%',\n` +
        `            top: '50%',\n` +
        `            boxSizing: 'border-box',\n` +
        `            transition:\n` +
        `              'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1), background-color 250ms ease, border-color 250ms ease, border-width 200ms ease, border-radius 250ms ease',\n` +
        `            ...(${varName}[${stateKeyExpr}] ?? ${varName}[${defaultKey}]),\n` +
        `          }}\n` +
        `        />`,
    };
  }

  const graphic = layer.graphic;
  const vb = parseViewBoxSize(graphic?.viewBox ?? '0 0 24 24');
  const entries = project.states.map((st, sIdx) => {
    const p = resolveLayerProps(project.states, sIdx, layer.id);
    const fillRgba = colorWithOpacity(p.fill, p.fillOpacity);
    const strokeRgba = colorWithOpacity(p.stroke, p.strokeOpacity);
    const avgRender = Math.max(1, (p.width + p.height) / 2);
    const svgStrokeWidth =
      p.strokeWidth > 0 ? Number(((p.strokeWidth * Math.max(vb.w, vb.h)) / avgRender).toFixed(3)) : 0;

    return (
      `    ${JSON.stringify(st.name)}: {\n` +
      `      width: ${p.width},\n` +
      `      height: ${p.height},\n` +
      `      marginLeft: ${-p.width / 2},\n` +
      `      marginTop: ${-p.height / 2},\n` +
      `      transform: ${JSON.stringify(`translate(${p.x}px, ${-p.y}px) rotate(${p.rotation}deg) scale(${p.scale})`)},\n` +
      `      fill: ${JSON.stringify(fillRgba)},\n` +
      `      stroke: ${JSON.stringify(p.strokeWidth > 0 ? strokeRgba : 'none')},\n` +
      `      strokeWidth: ${svgStrokeWidth},\n` +
      `    }`
    );
  });

  const activeVar = `${varName}Current`;
  const preserveColors = Boolean(graphic?.nodes?.length && graphic.preserveColors);

  let innerSvgBody = '';
  if (graphic?.nodes?.length) {
    innerSvgBody = serializeSvgNodesToJsx(
      graphic.nodes,
      12,
      preserveColors
        ? undefined
        : {
            fill: '__FILL__',
            stroke: '__STROKE__',
            strokeWidth: 0,
          },
    )
      .replace(/fill="__FILL__"/g, `fill={${activeVar}.fill}`)
      .replace(/stroke="__STROKE__"/g, `stroke={${activeVar}.stroke}`)
      .replace(/strokeWidth=\{0\}/g, `strokeWidth={${activeVar}.strokeWidth}`);
  } else {
    const pathLines = (graphic?.paths ?? []).map(
      d =>
        `            <path\n` +
        `              d={${JSON.stringify(d)}}\n` +
        `              fill={${activeVar}.fill}\n` +
        `              stroke={${activeVar}.stroke}\n` +
        `              strokeWidth={${activeVar}.strokeWidth}\n` +
        `              strokeLinejoin="round"\n` +
        `              strokeLinecap="round"\n` +
        `            />`,
    );
    innerSvgBody = pathLines.join('\n');
  }

  return {
    varBlock:
      `  const ${varName}${
        ts
          ? ': Record<string, { width: number; height: number; marginLeft: number; marginTop: number; transform: string; fill: string; stroke: string; strokeWidth: number }>'
          : ''
      } = {\n` +
      `${entries.join(',\n')}\n` +
      `  };\n` +
      `  const ${activeVar} = ${varName}[${stateKeyExpr}] ?? ${varName}[${defaultKey}];`,
    jsxBlock:
      `        {/* ${safeComment(layer.name)} */}\n` +
      `        <svg\n` +
      `          viewBox={${JSON.stringify(graphic?.viewBox ?? '0 0 24 24')}}\n` +
      `          aria-hidden="true"\n` +
      `          style={{\n` +
      `            position: 'absolute',\n` +
      `            left: '50%',\n` +
      `            top: '50%',\n` +
      `            display: 'block',\n` +
      `            overflow: 'visible',\n` +
      `            width: ${activeVar}.width,\n` +
      `            height: ${activeVar}.height,\n` +
      `            marginLeft: ${activeVar}.marginLeft,\n` +
      `            marginTop: ${activeVar}.marginTop,\n` +
      `            transform: ${activeVar}.transform,\n` +
      `            transition: 'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1), width 220ms ease, height 220ms ease',\n` +
      `          }}\n` +
      `        >\n` +
      `${innerSvgBody}\n` +
      `        </svg>`,
  };
}

export function generateComponentCode(
  project: ComponentProject,
  format: 'tsx' | 'jsx',
): { componentName: string; fileName: string; code: string } {
  const ts = format === 'tsx';
  const componentName = sanitizeIdentifier(project.fileName, 'Untitled');
  const fileName = `${componentName}.${format}`;
  const bounds = computeStageBounds(project);

  const defaultState = project.states[0]?.name ?? 'Default';
  const hoverState =
    project.states.find(s => s.name.trim().toLowerCase() === 'hover')?.name ?? null;
  const selectedState =
    project.states.find(s => s.name.trim().toLowerCase() === 'selected')?.name ?? null;

  const rootEntries = project.states.map((st, idx) => {
    const r = resolveRootProps(project.states, idx);
    return (
      `    ${JSON.stringify(st.name)}: {\n` +
      `      transform: ${JSON.stringify(`translate(${r.x}px, ${-r.y}px) rotate(${r.rotation}deg) scale(${r.scale})`)},\n` +
      `    }`
    );
  });

  const visibleLayers = project.layers.filter(l => l.visible);
  const stateKeyExpr = 'activeState';
  const layerParts = visibleLayers.map((layer, idx) =>
    buildLayerCode(project, layer, idx, stateKeyExpr, ts),
  );

  const imports = ts
    ? `import { useState, type CSSProperties } from 'react';\n\n`
    : `import { useState } from 'react';\n\n`;

  const propsType = ts
    ? `export interface ${componentName}Props {\n` +
      `  className?: string;\n` +
      `  selected?: boolean;\n` +
      `  onSelectedChange?: (selected: boolean) => void;\n` +
      `  stateOverride?: string;\n` +
      `}\n\n`
    : '';

  const signature = ts
    ? `export function ${componentName}({\n` +
      `  className = '',\n` +
      `  selected: controlledSelected,\n` +
      `  onSelectedChange,\n` +
      `  stateOverride,\n` +
      `}: ${componentName}Props)`
    : `export function ${componentName}({\n` +
      `  className = '',\n` +
      `  selected: controlledSelected,\n` +
      `  onSelectedChange,\n` +
      `  stateOverride,\n` +
      `} = {})`;

  const stateResolution =
    `  const [hovered, setHovered] = useState(false);\n` +
    `  const [internalSelected, setInternalSelected] = useState(false);\n` +
    `  const isSelected = controlledSelected ?? internalSelected;\n\n` +
    `  const activeState =\n` +
    `    stateOverride ??\n` +
    (selectedState ? `    (isSelected ? ${JSON.stringify(selectedState)} : ` : '    (') +
    (hoverState ? `hovered ? ${JSON.stringify(hoverState)} : ` : '') +
    `${JSON.stringify(defaultState)});\n\n`;

  const rootVars =
    `  const rootStates${ts ? ': Record<string, CSSProperties>' : ''} = {\n` +
    `${rootEntries.join(',\n')}\n` +
    `  };\n`;

  const layerVarSection = layerParts.map(p => p.varBlock).join('\n\n');
  const layerJsxSection = layerParts.map(p => p.jsxBlock).join('\n\n');

  const body =
    `${signature} {\n` +
    `${stateResolution}` +
    `${rootVars}` +
    (layerVarSection ? `\n${layerVarSection}\n` : '') +
    `\n  const toggleSelected = () => {\n` +
    `    const next = !isSelected;\n` +
    `    if (controlledSelected === undefined) setInternalSelected(next);\n` +
    `    onSelectedChange?.(next);\n` +
    `  };\n\n` +
    `  return (\n` +
    `    <button\n` +
    `      type="button"\n` +
    `      className={className}\n` +
    `      aria-pressed={isSelected}\n` +
    `      aria-label={${JSON.stringify(project.fileName || componentName)}}\n` +
    `      onPointerEnter={e => {\n` +
    `        if (e.pointerType !== 'touch') setHovered(true);\n` +
    `      }}\n` +
    `      onPointerLeave={() => setHovered(false)}\n` +
    `      onFocus={() => setHovered(true)}\n` +
    `      onBlur={() => setHovered(false)}\n` +
    `      onClick={toggleSelected}\n` +
    `      style={{\n` +
    `        position: 'relative',\n` +
    `        display: 'grid',\n` +
    `        placeItems: 'center',\n` +
    `        width: ${bounds.width},\n` +
    `        height: ${bounds.height},\n` +
    `        border: 0,\n` +
    `        padding: 0,\n` +
    `        background: 'transparent',\n` +
    `        cursor: 'pointer',\n` +
    `      }}\n` +
    `    >\n` +
    `      <span\n` +
    `        style={{\n` +
    `          position: 'relative',\n` +
    `          width: 0,\n` +
    `          height: 0,\n` +
    `          transition: 'transform 320ms cubic-bezier(0.2, 0.9, 0.35, 1.1)',\n` +
    `          ...(rootStates[activeState] ?? rootStates[${JSON.stringify(defaultState)}]),\n` +
    `        }}\n` +
    `      >\n` +
    `${layerJsxSection}\n` +
    `      </span>\n` +
    `    </button>\n` +
    `  );\n` +
    `}\n\n` +
    `export default ${componentName};\n`;

  return {
    componentName,
    fileName,
    code: imports + propsType + body,
  };
}

export function generateSvgLayerComponent(
  layer: LayerBase,
  format: 'tsx' | 'jsx',
): string | null {
  if (layer.kind !== 'icon' || !layer.graphic) return null;
  const ts = format === 'tsx';
  const graphic = layer.graphic;
  const exportName = sanitizeIdentifier(layer.name, 'ReactComponent');
  const vb = parseViewBoxSize(graphic.viewBox);

  const innerBody = graphic.nodes?.length
    ? serializeSvgNodesToJsx(graphic.nodes, 4)
    : graphic.paths
        .map(d => `    <path d={${JSON.stringify(d)}} fill="currentColor" />`)
        .join('\n');

  const header = ts ? `import * as React from 'react';\n\n` : '';
  const signature = ts
    ? `const SvgComponent = (props: React.SVGProps<SVGSVGElement>) => (`
    : `const SvgComponent = (props) => (`;

  return (
    `${header}${signature}\n` +
    `  <svg\n` +
    `    width={${graphic.rawWidth ?? vb.w}}\n` +
    `    height={${graphic.rawHeight ?? vb.h}}\n` +
    `    viewBox={${JSON.stringify(graphic.viewBox)}}\n` +
    `    fill="none"\n` +
    `    xmlns="http://www.w3.org/2000/svg"\n` +
    `    {...props}\n` +
    `  >\n` +
    `${innerBody}\n` +
    `  </svg>\n` +
    `);\n\n` +
    `export { SvgComponent as ${exportName} };\n`
  );
}
