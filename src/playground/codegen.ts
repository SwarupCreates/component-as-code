import {
  buildInteractionButtonProps,
  buildMotionHelpers,
  buildStateMachineBody,
  buildStateMachineTypes,
  serializeStatesMetadata,
} from './codegenRuntime';
import {
  componentTransitions,
  computeStageBounds,
  graphicStroke,
  interactionStates,
  transformStyle,
  viewBoxSize,
} from './composition';
import {
  buildShapeSvgPath,
  getShapeDefinition,
  isBoxShape,
  resolveEffectiveCornerRadius,
  resolveShapeLayerProps,
  resolveShapeType,
} from './shapes';
import { sanitizeIdentifier, serializeSvgNodesToJsx } from './svgToReact';
import {
  colorWithOpacity,
  resolveLayerProps,
  resolveRootProps,
  type ComponentProject,
  type LayerBase,
  type MotionEngine,
} from './types';

function safeComment(text: string): string {
  return text.replace(/\*\//g, '* /');
}

type LayerCodeParts = {
  varBlock: string;
  jsxBlock: string;
  animeInitBlock?: string;
  animeAnimateBlock?: string;
};

function buildLayerCode(
  project: ComponentProject,
  layer: LayerBase,
  idx: number,
  stateKeyExpr: string,
  engine: MotionEngine,
  ts: boolean,
): LayerCodeParts {
  const varName = `layer${idx + 1}States`;
  const activeVar = `${varName}Current`;
  const defaultKey = JSON.stringify(project.states[interactionStates(project.states).base].id);
  const expr = `${varName}[${stateKeyExpr}] ?? ${varName}[${defaultKey}]`;

  if (layer.kind === 'shape') {
    const shapeType = resolveShapeType(layer);
    const shapeDef = getShapeDefinition(shapeType);

    if (isBoxShape(shapeType)) {
      const entries = project.states.map((st, sIdx) => {
        const p = resolveShapeLayerProps(project.states, sIdx, layer);
        const fillRgba = colorWithOpacity(p.fill, p.fillOpacity);
        const strokeRgba = colorWithOpacity(p.stroke, p.strokeOpacity);
        const radius = resolveEffectiveCornerRadius(shapeType, p);
        return (
          `    ${JSON.stringify(st.id)}: {\n` +
          `      x: ${p.x},\n` +
          `      y: ${-p.y},\n` +
          `      rotate: ${p.rotation},\n` +
          `      scale: ${p.scale},\n` +
          `      width: ${p.width},\n` +
          `      height: ${p.height},\n` +
          `      marginLeft: ${-p.width / 2},\n` +
          `      marginTop: ${-p.height / 2},\n` +
          `      transform: ${JSON.stringify(transformStyle(p))},\n` +
          `      fill: ${JSON.stringify(fillRgba)},\n` +
          `      stroke: ${JSON.stringify(strokeRgba)},\n` +
          `      strokeWidth: ${p.strokeWidth},\n` +
          `      cornerRadius: ${radius},\n` +
          `      border: ${JSON.stringify(p.strokeWidth > 0 ? `${p.strokeWidth}px solid ${strokeRgba}` : 'none')},\n` +
          `    }`
        );
      });

      const varBlock =
        `  const ${varName}${ts ? ': Record<string, ShapeLayerFrame>' : ''} = {\n` +
        `${entries.join(',\n')}\n` +
        `  };\n` +
        `  const ${activeVar} = ${expr};`;

      if (engine === 'framer-motion') {
        return {
          varBlock,
          jsxBlock:
            `        {/* ${safeComment(layer.name)} */}\n` +
            `        <motion.div\n` +
            `          initial={false}\n` +
            `          animate={{\n` +
            `            x: ${activeVar}.x,\n` +
            `            y: ${activeVar}.y,\n` +
            `            rotate: ${activeVar}.rotate,\n` +
            `            scale: ${activeVar}.scale,\n` +
            `            width: ${activeVar}.width,\n` +
            `            height: ${activeVar}.height,\n` +
            `            marginLeft: ${activeVar}.marginLeft,\n` +
            `            marginTop: ${activeVar}.marginTop,\n` +
            `            backgroundColor: ${activeVar}.fill,\n` +
            `            borderColor: ${activeVar}.stroke,\n` +
            `            borderWidth: ${activeVar}.strokeWidth,\n` +
            `            borderRadius: ${activeVar}.cornerRadius,\n` +
            `          }}\n` +
            `          transformTemplate={formatTransform}\n` +
            `          transition={layerTx}\n` +
            `          style={{\n` +
            `            position: 'absolute',\n` +
            `            left: '50%',\n` +
            `            top: '50%',\n` +
            `            boxSizing: 'border-box',\n` +
            `            borderStyle: 'solid',\n` +
            `            boxShadow: '0 7px 14px rgba(60, 57, 39, 0.13)',\n` +
            `          }}\n` +
            `        />`,
        };
      }

      if (engine === 'animejs') {
        const layerRef = `layer${idx + 1}Ref`;
        const initStyle = `layer${idx + 1}InitStyle`;
        return {
          varBlock:
            varBlock +
            `\n  const ${layerRef} = useRef${ts ? '<HTMLDivElement | null>' : ''}(null);\n` +
            `  const ${initStyle} = useRef${ts ? '<cssProperties>' : ''}({\n` +
            `    position: 'absolute', left: '50%', top: '50%',\n` +
            `    boxSizing: 'border-box', borderStyle: 'solid',\n` +
            `    boxShadow: '0 7px 14px rgba(60, 57, 39, 0.13)',\n` +
            `    width: ${activeVar}.width, height: ${activeVar}.height,\n` +
            `    marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop,\n` +
            `    transform: ${activeVar}.transform,\n` +
            `    backgroundColor: ${activeVar}.fill, borderColor: ${activeVar}.stroke,\n` +
            `    borderWidth: ${activeVar}.strokeWidth, borderRadius: ${activeVar}.cornerRadius,\n` +
            `  }).current;`,
          animeAnimateBlock:
            `    if (${layerRef}.current) anims.push(animate(${layerRef}.current, { translateX: ${activeVar}.x, translateY: ${activeVar}.y, rotate: ${activeVar}.rotate, scale: ${activeVar}.scale, width: ${activeVar}.width, height: ${activeVar}.height, marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop, backgroundColor: ${activeVar}.fill, borderColor: ${activeVar}.stroke, borderWidth: ${activeVar}.strokeWidth, borderRadius: ${activeVar}.cornerRadius, ...timingOpts }));`,
          jsxBlock:
            `        {/* ${safeComment(layer.name)} */}\n` +
            `        <div ref={${layerRef}} style={${initStyle}} />`,
        };
      }

      return {
        varBlock,
        jsxBlock:
          `        {/* ${safeComment(layer.name)} */}\n` +
          `        <div\n` +
          `          style={{\n` +
          `            position: 'absolute',\n` +
          `            left: '50%',\n` +
          `            top: '50%',\n` +
          `            boxSizing: 'border-box',\n` +
          `            boxShadow: '0 7px 14px rgba(60, 57, 39, 0.13)',\n` +
          `            width: ${activeVar}.width,\n` +
          `            height: ${activeVar}.height,\n` +
          `            marginLeft: ${activeVar}.marginLeft,\n` +
          `            marginTop: ${activeVar}.marginTop,\n` +
          `            transform: ${activeVar}.transform,\n` +
          `            backgroundColor: ${activeVar}.fill,\n` +
          `            borderRadius: ${activeVar}.cornerRadius,\n` +
          `            border: ${activeVar}.border,\n` +
          `            transition: cssLayerTransition,\n` +
          `          }}\n` +
          `        />`,
      };
    }

    // Vector SVG geometric shape export
    const fillRule = shapeDef.fillRule ?? 'nonzero';
    const isOpen = Boolean(shapeDef.isOpenPath);
    const entries = project.states.map((st, sIdx) => {
      const p = resolveShapeLayerProps(project.states, sIdx, layer);
      const geom = buildShapeSvgPath(shapeType, p);
      const fillRgba = geom.isOpen ? 'none' : colorWithOpacity(p.fill, p.fillOpacity);
      const strokeRgba = geom.isOpen || p.strokeWidth > 0 ? colorWithOpacity(p.stroke, p.strokeOpacity) : 'none';
      const strokeW = geom.isOpen ? Math.max(1, p.strokeWidth) : p.strokeWidth;
      return (
        `    ${JSON.stringify(st.id)}: {\n` +
        `      x: ${p.x},\n` +
        `      y: ${-p.y},\n` +
        `      rotate: ${p.rotation},\n` +
        `      scale: ${p.scale},\n` +
        `      width: ${p.width},\n` +
        `      height: ${p.height},\n` +
        `      marginLeft: ${-p.width / 2},\n` +
        `      marginTop: ${-p.height / 2},\n` +
        `      transform: ${JSON.stringify(transformStyle(p))},\n` +
        `      viewBox: ${JSON.stringify(geom.viewBox)},\n` +
        `      d: ${JSON.stringify(geom.d)},\n` +
        `      fill: ${JSON.stringify(fillRgba)},\n` +
        `      stroke: ${JSON.stringify(strokeRgba)},\n` +
        `      strokeWidth: ${strokeW},\n` +
        `    }`
      );
    });

    const varBlock =
      `  const ${varName}${ts ? ': Record<string, VectorShapeLayerFrame>' : ''} = {\n` +
      `${entries.join(',\n')}\n` +
      `  };\n` +
      `  const ${activeVar} = ${expr};`;

    const svgStyleObj = isOpen
      ? `{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }`
      : `{ display: 'block', width: '100%', height: '100%', overflow: 'visible', filter: 'drop-shadow(0 7px 14px rgba(60, 57, 39, 0.13))' }`;

    if (engine === 'framer-motion') {
      return {
        varBlock,
        jsxBlock:
          `        {/* ${safeComment(layer.name)} */}\n` +
          `        <motion.div\n` +
          `          initial={false}\n` +
          `          animate={{\n` +
          `            x: ${activeVar}.x,\n` +
          `            y: ${activeVar}.y,\n` +
          `            rotate: ${activeVar}.rotate,\n` +
          `            scale: ${activeVar}.scale,\n` +
          `            width: ${activeVar}.width,\n` +
          `            height: ${activeVar}.height,\n` +
          `            marginLeft: ${activeVar}.marginLeft,\n` +
          `            marginTop: ${activeVar}.marginTop,\n` +
          `          }}\n` +
          `          transformTemplate={formatTransform}\n` +
          `          transition={layerTx}\n` +
          `          style={{ position: 'absolute', left: '50%', top: '50%' }}\n` +
          `        >\n` +
          `          <svg viewBox={${activeVar}.viewBox} aria-hidden="true" style={${svgStyleObj}}>\n` +
          `            <motion.path\n` +
          `              d={${activeVar}.d}\n` +
          `              initial={false}\n` +
          `              animate={{ d: ${activeVar}.d, fill: ${activeVar}.fill, stroke: ${activeVar}.stroke, strokeWidth: ${activeVar}.strokeWidth }}\n` +
          `              transition={layerTx}\n` +
          `              fillRule={${JSON.stringify(fillRule)}}\n` +
          `              strokeLinecap="round"\n` +
          `              strokeLinejoin="round"\n` +
          `            />\n` +
          `          </svg>\n` +
          `        </motion.div>`,
      };
    }

    if (engine === 'animejs') {
      const layerRef = `layer${idx + 1}Ref`;
      const svgRef = `layer${idx + 1}SvgRef`;
      const pathRef = `layer${idx + 1}PathRef`;
      const initStyle = `layer${idx + 1}InitStyle`;
      const initPathVars = `layer${idx + 1}InitPath`;
      return {
        varBlock:
          varBlock +
          `\n  const ${layerRef} = useRef${ts ? '<HTMLDivElement | null>' : ''}(null);\n` +
          `  const ${svgRef} = useRef${ts ? '<SVGSVGElement | null>' : ''}(null);\n` +
          `  const ${pathRef} = useRef${ts ? '<SVGPathElement | null>' : ''}(null);\n` +
          `  const ${initStyle} = useRef${ts ? '<cssProperties>' : ''}({\n` +
          `    position: 'absolute', left: '50%', top: '50%',\n` +
          `    width: ${activeVar}.width, height: ${activeVar}.height,\n` +
          `    marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop,\n` +
          `    transform: ${activeVar}.transform,\n` +
          `  }).current;\n` +
          `  const ${initPathVars} = useRef({ viewBox: ${activeVar}.viewBox, d: ${activeVar}.d, fill: ${activeVar}.fill, stroke: ${activeVar}.stroke, strokeWidth: ${activeVar}.strokeWidth }).current;`,
        animeAnimateBlock:
          `    if (${layerRef}.current) anims.push(animate(${layerRef}.current, { translateX: ${activeVar}.x, translateY: ${activeVar}.y, rotate: ${activeVar}.rotate, scale: ${activeVar}.scale, width: ${activeVar}.width, height: ${activeVar}.height, marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop, ...timingOpts }));\n` +
          `    if (${svgRef}.current) ${svgRef}.current.setAttribute('viewBox', ${activeVar}.viewBox);\n` +
          `    if (${pathRef}.current) {\n` +
          `      const prevD = ${pathRef}.current.getAttribute('d') || '';\n` +
          `      const canMorph = prevD.replace(/[^A-Za-z]/g, '') === ${activeVar}.d.replace(/[^A-Za-z]/g, '');\n` +
          `      if (!canMorph) ${pathRef}.current.setAttribute('d', ${activeVar}.d);\n` +
          `      anims.push(animate(${pathRef}.current, { fill: ${activeVar}.fill, stroke: ${activeVar}.stroke, strokeWidth: ${activeVar}.strokeWidth, ...(canMorph ? { d: ${activeVar}.d } : {}), ...timingOpts }));\n` +
          `    }`,
        jsxBlock:
          `        {/* ${safeComment(layer.name)} */}\n` +
          `        <div ref={${layerRef}} style={${initStyle}}>\n` +
          `          <svg ref={${svgRef}} viewBox={${initPathVars}.viewBox} aria-hidden="true" style={${svgStyleObj}}>\n` +
          `            <path ref={${pathRef}} d={${initPathVars}.d} fill={${initPathVars}.fill} stroke={${initPathVars}.stroke} strokeWidth={${initPathVars}.strokeWidth} fillRule={${JSON.stringify(fillRule)}} strokeLinecap="round" strokeLinejoin="round" />\n` +
          `          </svg>\n` +
          `        </div>`,
      };
    }

    return {
      varBlock,
      jsxBlock:
        `        {/* ${safeComment(layer.name)} */}\n` +
        `        <div\n` +
        `          style={{\n` +
        `            position: 'absolute',\n` +
        `            left: '50%',\n` +
        `            top: '50%',\n` +
        `            width: ${activeVar}.width,\n` +
        `            height: ${activeVar}.height,\n` +
        `            marginLeft: ${activeVar}.marginLeft,\n` +
        `            marginTop: ${activeVar}.marginTop,\n` +
        `            transform: ${activeVar}.transform,\n` +
        `            transition: cssLayerTransition,\n` +
        `          }}\n` +
        `        >\n` +
        `          <svg viewBox={${activeVar}.viewBox} aria-hidden="true" style={${svgStyleObj}}>\n` +
        `            <path\n` +
        `              d={${activeVar}.d}\n` +
        `              fill={${activeVar}.fill}\n` +
        `              stroke={${activeVar}.stroke}\n` +
        `              strokeWidth={${activeVar}.strokeWidth}\n` +
        `              fillRule={${JSON.stringify(fillRule)}}\n` +
        `              strokeLinecap="round"\n` +
        `              strokeLinejoin="round"\n` +
        `              style={{ transition: cssPathTransition }}\n` +
        `            />\n` +
        `          </svg>\n` +
        `        </div>`,
    };
  }

  const graphic = layer.graphic;
  const entries = project.states.map((st, sIdx) => {
    const p = resolveLayerProps(project.states, sIdx, layer.id);
    const fillRgba = colorWithOpacity(p.fill, p.fillOpacity);
    const strokeRgba = colorWithOpacity(p.stroke, p.strokeOpacity);
    const svgStrokeWidth = graphicStroke(graphic?.viewBox ?? '0 0 24 24', p.width, p.height, p.strokeWidth);
    return (
      `    ${JSON.stringify(st.id)}: {\n` +
      `      x: ${p.x},\n` +
      `      y: ${-p.y},\n` +
      `      rotate: ${p.rotation},\n` +
      `      scale: ${p.scale},\n` +
      `      width: ${p.width},\n` +
      `      height: ${p.height},\n` +
      `      marginLeft: ${-p.width / 2},\n` +
      `      marginTop: ${-p.height / 2},\n` +
      `      transform: ${JSON.stringify(transformStyle(p))},\n` +
      `      fill: ${JSON.stringify(fillRgba)},\n` +
      `      stroke: ${JSON.stringify(p.strokeWidth > 0 ? strokeRgba : 'none')},\n` +
      `      strokeWidth: ${svgStrokeWidth},\n` +
      `    }`
    );
  });

  const preserveColors = Boolean(graphic?.nodes?.length && graphic.preserveColors);
  const varBlock =
    `  const ${varName}${ts ? ': Record<string, SvgLayerFrame>' : ''} = {\n` +
    `${entries.join(',\n')}\n` +
    `  };\n` +
    `  const ${activeVar} = ${expr};`;

  let innerSvgBody = '';
  if (graphic?.nodes?.length) {
    innerSvgBody = serializeSvgNodesToJsx(graphic.nodes, 12, {
      prefix: `(instanceId + "-${idx}-")`,
      paint: preserveColors ? undefined : activeVar,
      pathTransition: `var(--cac-export-transition, ${componentTransitions.path})`,
      cssPropertiesType: ts ? 'cssProperties' : undefined,
    });
  } else {
    innerSvgBody = (graphic?.paths ?? [])
      .map(d =>
        engine === 'framer-motion'
          ? `            <motion.path\n` +
            `              d={${JSON.stringify(d)}}\n` +
            `              initial={false}\n` +
            `              animate={{ fill: ${activeVar}.fill, stroke: ${activeVar}.stroke, strokeWidth: ${activeVar}.strokeWidth }}\n` +
            `              transition={layerTx}\n` +
            `              strokeLinejoin="round"\n` +
            `              strokeLinecap="round"\n` +
            `            />`
          : `            <path\n` +
            `              d={${JSON.stringify(d)}}\n` +
            `              fill={${activeVar}.fill}\n` +
            `              stroke={${activeVar}.stroke}\n` +
            `              strokeWidth={${activeVar}.strokeWidth}\n` +
            `              strokeLinejoin="round"\n` +
            `              strokeLinecap="round"\n` +
            `              style={{ transition: cssPathTransition }}\n` +
            `            />`,
      )
      .join('\n');
  }

  const svgTag =
    `          <svg\n` +
    `            viewBox={${JSON.stringify(graphic?.viewBox ?? '0 0 24 24')}}\n` +
    (graphic?.preserveAspectRatio ? `            preserveAspectRatio={${JSON.stringify(graphic.preserveAspectRatio)}}\n` : '') +
    `            aria-hidden="true"\n` +
    `            style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}\n` +
    `          >\n` +
    `${innerSvgBody}\n` +
    `          </svg>`;

  if (engine === 'framer-motion') {
    return {
      varBlock,
      jsxBlock:
        `        {/* ${safeComment(layer.name)} */}\n` +
        `        <motion.div\n` +
        `          initial={false}\n` +
        `          animate={{\n` +
        `            x: ${activeVar}.x,\n` +
        `            y: ${activeVar}.y,\n` +
        `            rotate: ${activeVar}.rotate,\n` +
        `            scale: ${activeVar}.scale,\n` +
        `            width: ${activeVar}.width,\n` +
        `            height: ${activeVar}.height,\n` +
        `            marginLeft: ${activeVar}.marginLeft,\n` +
        `            marginTop: ${activeVar}.marginTop,\n` +
        `          }}\n` +
        `          transformTemplate={formatTransform}\n` +
        `          transition={layerTx}\n` +
        `          style={{ position: 'absolute', left: '50%', top: '50%' }}\n` +
        `        >\n` +
        `${svgTag}\n` +
        `        </motion.div>`,
    };
  }

  if (engine === 'animejs') {
    const layerRef = `layer${idx + 1}Ref`;
    const initStyle = `layer${idx + 1}InitStyle`;
    return {
      varBlock:
        varBlock +
        `\n  const ${layerRef} = useRef${ts ? '<HTMLDivElement | null>' : ''}(null);\n` +
        `  const ${initStyle} = useRef${ts ? '<cssProperties>' : ''}({\n` +
        `    position: 'absolute', left: '50%', top: '50%',\n` +
        `    width: ${activeVar}.width, height: ${activeVar}.height,\n` +
        `    marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop,\n` +
        `    transform: ${activeVar}.transform,\n` +
        `  }).current;`,
      animeAnimateBlock:
        `    if (${layerRef}.current) anims.push(animate(${layerRef}.current, { translateX: ${activeVar}.x, translateY: ${activeVar}.y, rotate: ${activeVar}.rotate, scale: ${activeVar}.scale, width: ${activeVar}.width, height: ${activeVar}.height, marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop, ...timingOpts }));`,
      jsxBlock:
        `        {/* ${safeComment(layer.name)} */}\n` +
        `        <div ref={${layerRef}} style={${initStyle}}>\n` +
        `${svgTag}\n` +
        `        </div>`,
    };
  }

  return {
    varBlock,
    jsxBlock:
      `        {/* ${safeComment(layer.name)} */}\n` +
      `        <div\n` +
      `          style={{\n` +
      `            position: 'absolute',\n` +
      `            left: '50%',\n` +
      `            top: '50%',\n` +
      `            width: ${activeVar}.width,\n` +
      `            height: ${activeVar}.height,\n` +
      `            marginLeft: ${activeVar}.marginLeft,\n` +
      `            marginTop: ${activeVar}.marginTop,\n` +
      `            transform: ${activeVar}.transform,\n` +
      `            transition: cssLayerTransition,\n` +
      `          }}\n` +
      `        >\n` +
      `${svgTag}\n` +
      `        </div>`,
  };
}

export function generateComponentCode(
  project: ComponentProject,
  format: 'tsx' | 'jsx',
): { componentName: string; fileName: string; code: string } {
  const ts = format === 'tsx';
  const engine: MotionEngine = project.motionEngine ?? 'framer-motion';
  const componentName = sanitizeIdentifier(project.fileName, 'Untitled');
  const localName = componentName === 'Object' ? 'ObjectComponent' : componentName;
  const declaration = localName === componentName ? 'export function ' : 'function ';
  const fileName = `${componentName}.${format}`;
  const bounds = computeStageBounds(project);

  const interactions = interactionStates(project.states);
  const defaultStateId = project.states[interactions.base].id;
  const selectedStateId = project.states[interactions.selected]?.id;

  const rootEntries = project.states.map((st, idx) => {
    const r = resolveRootProps(project.states, idx);
    return (
      `    ${JSON.stringify(st.id)}: {\n` +
      `      x: ${r.x},\n` +
      `      y: ${-r.y},\n` +
      `      rotate: ${r.rotation},\n` +
      `      scale: ${r.scale},\n` +
      `      transform: ${JSON.stringify(transformStyle(r))},\n` +
      `    }`
    );
  });

  const visibleLayers = project.layers.filter(l => l.visible);
  const hasBoxShapeLayer = visibleLayers.some(
    l => l.kind === 'shape' && isBoxShape(resolveShapeType(l)),
  );
  const hasVectorShapeLayer = visibleLayers.some(
    l => l.kind === 'shape' && !isBoxShape(resolveShapeType(l)),
  );
  const hasSvgLayer = visibleLayers.some(l => l.kind === 'icon');
  const layerParts = visibleLayers.map((layer, idx) =>
    buildLayerCode(project, layer, idx, 'activeState', engine, ts),
  );

  const engineImport =
    engine === 'framer-motion'
      ? `import { AnimatePresence, motion } from 'motion/react';\n`
      : engine === 'animejs'
        ? `import { animate, cubicBezier, spring${ts ? ', type JSAnimation' : ''} } from 'animejs';\n`
        : '';

  const hooks =
    engine === 'animejs'
      ? 'useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore'
      : 'useEffect, useId, useRef, useState, useSyncExternalStore';
  const reactTypeImports = ts
    ? `, type CSSProperties as cssProperties, type PointerEvent as reactPointerEvent`
    : '';
  const imports = `${engineImport}import { ${hooks}${reactTypeImports} } from 'react';\n\n`;

  const tsFrameTypes = ts
    ? `type RootFrame = { x: number; y: number; rotate: number; scale: number; transform: string };\n` +
      (hasBoxShapeLayer
        ? `type ShapeLayerFrame = RootFrame & { width: number; height: number; marginLeft: number; marginTop: number; fill: string; stroke: string; strokeWidth: number; cornerRadius: number; border: string };\n`
        : '') +
      (hasVectorShapeLayer
        ? `type VectorShapeLayerFrame = RootFrame & { width: number; height: number; marginLeft: number; marginTop: number; viewBox: string; d: string; fill: string; stroke: string; strokeWidth: number };\n`
        : '') +
      (hasSvgLayer
        ? `type SvgLayerFrame = RootFrame & { width: number; height: number; marginLeft: number; marginTop: number; fill: string; stroke: string; strokeWidth: number };\n`
        : '') +
      buildStateMachineTypes(ts)
    : '';

  const propsType = ts
    ? `export interface ${componentName}Props {\n` +
      `  className?: string;\n` +
      `  selected?: boolean;\n` +
      `  onSelectedChange?: (selected: boolean) => void;\n` +
      `  stateOverride?: string;\n` +
      `}\n\n`
    : '';

  const signature = ts
    ? `${declaration}${localName}({\n` +
      `  className = '',\n` +
      `  selected: controlledSelected,\n` +
      `  onSelectedChange,\n` +
      `  stateOverride,\n` +
      `}: ${componentName}Props)`
    : `${declaration}${localName}({\n` +
      `  className = '',\n` +
      `  selected: controlledSelected,\n` +
      `  onSelectedChange,\n` +
      `  stateOverride,\n` +
      `} = {})`;

  const statesJson = serializeStatesMetadata(project);
  const stateMachineBody = buildStateMachineBody({
    statesJson,
    defaultId: defaultStateId,
    selectedId: selectedStateId,
    ts,
  });

  const rootVars =
    `  const rootStates${ts ? ': Record<string, RootFrame>' : ''} = {\n` +
    `${rootEntries.join(',\n')}\n` +
    `  };\n` +
    `  const rootCurrent = rootStates[activeState] ?? rootStates[${JSON.stringify(defaultStateId)}];`;

  const layerVarSection = layerParts.map(p => p.varBlock).join('\n\n');
  const layerJsxSection = layerParts.map(p => p.jsxBlock).join('\n\n');
  const hasFallbackPaths = visibleLayers.some(
    l => l.kind === 'icon' && !l.graphic?.nodes?.length && (l.graphic?.paths?.length ?? 0) > 0,
  );
  const hasCustomSvgNodes = visibleLayers.some(l => l.kind === 'icon' && l.graphic?.nodes?.length);

  let engineRuntimeSection = '';
  let rootMarkup = '';

  if (engine === 'framer-motion') {
    engineRuntimeSection =
      `\n  const tx = toMotionTransition(txState.config, txState.delayMs, reduceMotion);\n` +
      `  const isSmart = txState.config.animation === 'smart-animate' || txState.config.animation === 'instant';\n` +
      `  const layerTx = isSmart ? tx : { duration: 0 };\n` +
      `  const { dx, dy } = sceneVector(txState.config, txState.directionSign);\n` +
      `  const isDissolve = txState.config.animation === 'dissolve';\n` +
      `  const isFade = isDissolve || txState.config.animation === 'slide-in' || txState.config.animation === 'slide-out';\n` +
      `  const enterFrom = isDissolve ? { opacity: 0, x: 0, y: 0 } : (txState.config.animation === 'move-out' || txState.config.animation === 'slide-out') ? { opacity: isFade ? 0.35 : 1, x: 0, y: 0 } : { opacity: isFade ? 0 : 1, x: dx, y: dy };\n` +
      `  const exitTo = isDissolve ? { opacity: 0, x: 0, y: 0 } : txState.config.animation === 'move-in' ? { opacity: 1, x: 0, y: 0 } : (txState.config.animation === 'push' || txState.config.animation === 'move-out' || txState.config.animation === 'slide-out') ? { opacity: isFade ? 0 : 1, x: -dx, y: -dy } : { opacity: 0, x: 0, y: 0 };\n` +
      `\n  const coreScene = (\n` +
      `    <motion.span\n` +
      `      initial={false}\n` +
      `      animate={{ x: rootCurrent.x, y: rootCurrent.y, rotate: rootCurrent.rotate, scale: rootCurrent.scale }}\n` +
      `      transformTemplate={formatTransform}\n` +
      `      transition={layerTx}\n` +
      `      style={{ position: 'relative', width: 0, height: 0, display: 'block' }}\n` +
      `    >\n` +
      `${layerJsxSection}\n` +
      `    </motion.span>\n` +
      `  );\n`;

    rootMarkup =
      `      {isSmart ? (\n` +
      `        coreScene\n` +
      `      ) : (\n` +
      `        <AnimatePresence mode="popLayout" initial={false}>\n` +
      `          <motion.span\n` +
      `            key={\`\${activeState}-\${txState.key}\`}\n` +
      `            initial={enterFrom}\n` +
      `            animate={{ opacity: 1, x: 0, y: 0 }}\n` +
      `            exit={exitTo}\n` +
      `            transition={tx}\n` +
      `            style={{ position: 'relative', width: 0, height: 0, display: 'grid', placeItems: 'center' }}\n` +
      `          >\n` +
      `            {coreScene}\n` +
      `          </motion.span>\n` +
      `        </AnimatePresence>\n` +
      `      )}`;
  } else if (engine === 'animejs') {
    const animeLayerCalls = layerParts
      .map(p => p.animeAnimateBlock)
      .filter(Boolean)
      .join('\n');
    engineRuntimeSection =
      `\n  const sceneRef = useRef${ts ? '<HTMLSpanElement | null>' : ''}(null);\n` +
      `  const rootRef = useRef${ts ? '<HTMLSpanElement | null>' : ''}(null);\n` +
      `  const mountedRef = useRef(false);\n` +
      `  const rootInitStyle = useRef${ts ? '<cssProperties>' : ''}({ position: 'relative', width: 0, height: 0, transform: rootCurrent.transform }).current;\n` +
      (hasFallbackPaths
        ? `  const cssPathTransition = reduceMotion ? 'none' : ${JSON.stringify(componentTransitions.path)};\n`
        : '') +
      `\n  useLayoutEffect(() => {\n` +
      `    if (!mountedRef.current) { mountedRef.current = true; return; }\n` +
      `    const immediate = reduceMotion || txState.config.animation === 'instant';\n` +
      `    const isSmart = txState.config.animation === 'smart-animate' || txState.config.animation === 'instant';\n` +
      `    const timingOpts = {\n` +
      `      ease: toAnimeEase(txState.config),\n` +
      `      delay: immediate ? 0 : txState.delayMs,\n` +
      `      ...(immediate ? { duration: 0 } : txState.config.spring ? {} : { duration: Math.max(10, txState.config.durationMs) }),\n` +
      `    };\n` +
      `    const anims${ts ? ': JSAnimation[]' : ''} = [];\n` +
      `    if (!isSmart && sceneRef.current && !immediate) {\n` +
      `      const { dx, dy } = sceneVector(txState.config, txState.directionSign);\n` +
      `      const isDissolve = txState.config.animation === 'dissolve';\n` +
      `      anims.push(animate(sceneRef.current, { opacity: isDissolve ? [0, 1] : [txState.config.animation.includes('slide') ? 0.25 : 1, 1], translateX: isDissolve ? [0, 0] : [dx, 0], translateY: isDissolve ? [0, 0] : [dy, 0], ...timingOpts }));\n` +
      `    }\n` +
      `    if (rootRef.current) anims.push(animate(rootRef.current, { translateX: rootCurrent.x, translateY: rootCurrent.y, rotate: rootCurrent.rotate, scale: rootCurrent.scale, ...timingOpts }));\n` +
      (animeLayerCalls ? `${animeLayerCalls}\n` : '') +
      `    return () => { for (const a of anims) a.pause(); };\n` +
      `  }, [activeState, txState.key, reduceMotion]);\n`;

    rootMarkup =
      `      <span ref={sceneRef} style={{ position: 'relative', width: 0, height: 0, display: 'grid', placeItems: 'center' }}>\n` +
      `        <span ref={rootRef} style={rootInitStyle}>\n` +
      `${layerJsxSection}\n` +
      `        </span>\n` +
      `      </span>`;
  } else {
    engineRuntimeSection =
      `\n  const css = toCssTransition(txState.config, txState.delayMs, reduceMotion);\n` +
      `  const cssRootTransition = css.durationMs === 0 ? 'none' : \`transform \${css.durationMs}ms \${css.timing} \${css.delayMs}ms\`;\n` +
      (visibleLayers.length > 0
        ? `  const cssLayerTransition = css.durationMs === 0 ? 'none' : \`transform \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, width \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, height \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, margin \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, background-color \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, border-color \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, border-radius \${css.durationMs}ms \${css.timing} \${css.delayMs}ms\`;\n`
        : '') +
      (hasFallbackPaths || hasVectorShapeLayer
        ? `  const cssPathTransition = css.durationMs === 0 ? 'none' : \`fill \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, stroke \${css.durationMs}ms \${css.timing} \${css.delayMs}ms, stroke-width \${css.durationMs}ms \${css.timing} \${css.delayMs}ms\`;\n`
        : '');

    rootMarkup =
      `      <span\n` +
      `        style={{\n` +
      `          position: 'relative',\n` +
      `          width: 0,\n` +
      `          height: 0,\n` +
      `          transform: rootCurrent.transform,\n` +
      `          transition: cssRootTransition,\n` +
      `        }}\n` +
      `      >\n` +
      `${layerJsxSection}\n` +
      `      </span>`;
  }

  const buttonStyleDecl =
    `  const buttonStyle${ts ? ': cssProperties' : ''} = {\n` +
    (hasCustomSvgNodes ? `    ...{'--cac-export-transition': reduceMotion ? 'none' : undefined},\n` : '') +
    `    position: 'relative',\n` +
    `    display: 'grid',\n` +
    `    placeItems: 'center',\n` +
    `    width: ${bounds.width},\n` +
    `    maxWidth: '100%',\n` +
    `    height: ${bounds.height},\n` +
    `    border: 0,\n` +
    `    padding: 0,\n` +
    `    background: 'transparent',\n` +
    `    cursor: 'pointer',\n` +
    `    touchAction: 'none',\n` +
    `  };`;

  const body =
    `${signature} {\n` +
    `  const instanceId = useId();\n` +
    `  const reduceMotion = useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);\n` +
    `${stateMachineBody}\n\n` +
    `${rootVars}\n` +
    (layerVarSection ? `\n${layerVarSection}\n` : '') +
    `${engineRuntimeSection}\n` +
    `${buttonStyleDecl}\n\n` +
    `  return (\n` +
    `    <button\n` +
    `      id={instanceId}\n` +
    `      type="button"\n` +
    `      className={className}\n` +
    `      aria-pressed={isSelected}\n` +
    `      aria-label={${JSON.stringify(project.fileName || componentName)}}\n` +
    `${buildInteractionButtonProps(ts)}\n` +
    `      style={buttonStyle}\n` +
    `    >\n` +
    `${rootMarkup}\n` +
    `    </button>\n` +
    `  );\n` +
    `}\n\n` +
    (localName !== componentName ? `export { ${localName} as ${componentName} };\n` : '') +
    `export default ${localName};\n`;

  const motionPreamble =
    "const motionQuery = '(prefers-reduced-motion: reduce)';\n" +
    'const prefersReducedMotion = () => window.matchMedia?.(motionQuery)?.matches ?? false;\n' +
    `function subscribeMotion(notify${ts ? ': () => void' : ''}) {\n` +
    '  const media = window.matchMedia?.(motionQuery);\n' +
    "  media?.addEventListener('change', notify);\n" +
    "  return () => media?.removeEventListener('change', notify);\n" +
    '}\n\n' +
    buildMotionHelpers(engine, ts) +
    '\n\n';

  return {
    componentName,
    fileName,
    code: imports + tsFrameTypes + propsType + motionPreamble + body,
  };
}

export function generateSvgLayerModule(layers: LayerBase[], format: 'tsx' | 'jsx'): string {
  const used = new Set<string>();
  const bodies = layers.flatMap(layer => {
    if (layer.kind !== 'icon' || !layer.graphic) return [];
    const { graphic } = layer;
    const base = sanitizeIdentifier(layer.name, 'Icon');
    let name = base;
    for (let suffix = 2; used.has(name); suffix++) name = base + suffix;
    used.add(name);
    const vb = viewBoxSize(graphic.viewBox);
    const inner = graphic.nodes?.length
      ? serializeSvgNodesToJsx(graphic.nodes, 6, { prefix: 'svgPrefix' })
      : graphic.paths.map(d => `      <path d={${JSON.stringify(d)}} fill="currentColor" />`).join('\n');
    const signature = format === 'tsx' ? 'props: svgProps<SVGSVGElement>' : 'props';
    return [
      `export function ${name}(${signature}) {`,
      ...(inner.includes(' + svgPrefix + ') ? ["  const svgPrefix = useId() + '-';"] : []),
      '  return (',
      `    <svg width={${graphic.rawWidth ?? vb.w}} height={${graphic.rawHeight ?? vb.h}}`,
      ...(graphic.preserveAspectRatio ? [`      preserveAspectRatio={${JSON.stringify(graphic.preserveAspectRatio)}}`] : []),
      `      viewBox={${JSON.stringify(graphic.viewBox)}} xmlns="http://www.w3.org/2000/svg" {...props}>`,
      inner,
      '    </svg>',
      '  );',
      '}',
    ].join('\n');
  });
  const imports = [];
  if (format === 'tsx') imports.push("import type { SVGProps as svgProps } from 'react';");
  if (bodies.some(body => body.includes('const svgPrefix = useId()'))) imports.push("import { useId } from 'react';");
  return [...imports, '', ...bodies].join('\n\n').trim() + '\n';
}
