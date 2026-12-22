import { glyphPen } from './GlyphStroke';
import cornerSource from './CornerSvg.tsx?raw';
import glyphSource from './GlyphStroke.tsx?raw';
import effectSource from './LayerEffects.tsx?raw';
import { backdropClip, backdropExtent, hasBackdropSlot, hasEffects, sourceOverflow } from './effectModel';
import { compileTextFrames, motionStylesheets } from './textCompiler';
import { hasStateText, textTransitionProperties } from './stateTypography';
import { nativeTextColor, nativeTypographyCss, resolveTextFill, textProbeContent, textProbeStyle } from './nativeTextModel';
import { nativeRangeCss } from './NativeTextSpans';
import { nativeTextPieces } from './nativeTextRuns';
import { localFontDependency, type LocalFontDependency } from './localFontExport';
import { nativeTextAnimationCss, segmentNativeText } from './nativeTextAnimation';
import { nativeTextFontCss, nativeTextFontStack } from './googleFonts';
import {
  buildPlaybackHook,
  buildMotionHelpers,
  buildStateMachineBody,
  buildStateMachineTypes,
  serializeStatesMetadata,
} from './codegenRuntime';
import {
  computeStageBounds,
  interactionStates,
  transformStyle,
  viewBoxSize,
  artworkReflection, hasArtworkReflection } from './composition';
import { flattenVisibleInTreeOrder, getGroupChildren, getRootLayers } from './hierarchy';
import {
  buildLayerVectorGeometry,
  getShapeDefinition,
  isBoxShape,
  needsVectorStrokeJoin,
  resolveEffectiveCornerRadius,
  resolveRenderedLayerProps,
  resolveShapeType,
} from './shapes';
import { compileVectorPath, hasStatePathGeometry, pathTopology } from './vectorPath';
import { compileStrokeContours, hasStrokePattern, hasStrokeTrim, resolveStrokePattern, resolveStrokeTrim, trimTransitionProperties } from './strokeTrim';
import { nativePaintFrames } from './nativePaint';
import { artworkPaintFrames } from './artworkPaint';
import nativePaintSource from './NativePaintLayers.tsx?raw';
import nativeTextObserverSource from './observeNativeTextFrame.ts?raw';
import {
  buildSlotLookupMaps,
  resolveSvgAppearance,
  type ResolvedSvgAppearance,
} from './svgPaint';
import { sanitizeIdentifier, serializeSvgNodesToJsx, type SerializeSvgJsxOptions } from './svgToReact';
import {
  clamp,
  resolveLayerFillPaint,
  resolveLayerProps,
  resolveLayerStrokePaint,
  resolveRootProps,
  vectorPaintToCss,
  type ComponentProject,
  type ComponentState,
  type LayerBase,
  type MotionEngine,
  type StrokeLinecap,
  type StrokeLinejoin,
} from './types';

function safeComment(text: string): string {
  return text.replace(/\*\//g, '* /');
}

function buildNativePaintRenderer(ts: boolean, decorated: boolean, artwork = false, geometry = true): string {
  const shared = nativePaintSource.split('// BEGIN EXPORT')[1].split('// END EXPORT')[0];
  const native = decorated ? shared : shared.replace(/\/\/ BEGIN STROKE DECORATION[\s\S]*?\/\/ END STROKE DECORATION/, '');
  const relevant = geometry ? native : native.replace(/\/\/ BEGIN NATIVE GEOMETRY PAINT[\s\S]*?\/\/ END NATIVE GEOMETRY PAINT/, '');
  const source = artwork ? relevant : relevant.replace(/\/\/ BEGIN ARTWORK PAINT[\s\S]*?\/\/ END ARTWORK PAINT/, '');
  if (ts) {
    const types = "type NativePaintTrack = { maskBounds?: { x: number; y: number; width: number; height: number }; alignment?: 'inner' | 'center' | 'outer'; key: string; channel: 'fill' | 'stroke'; opacity: number; color?: string; gradient?: { kind: 'linear' | 'radial'; coords: Record<string, number>; stops: { offset: number; color: string; opacity: number }[] } };\n";
    const artworkType = artwork ? "type ArtworkPaintFrame = { key: string; opacity: number; fill: NativePaintTrack; stroke: NativePaintTrack; strokeWidth: number; strokeLinecap: 'butt' | 'round' | 'square'; strokeLinejoin: 'miter' | 'round' | 'bevel' };\n" : '';
    return types + artworkType + source.replace(/\/\*(?:ts|end)\*\//g, '') + '\n';
  }
  return source.replace(/type (NativePaintLayerProps|StrokeDecorationProps|ArtworkPaintLayersProps) = [^\n]*\{[\s\S]*?\n\};/g, '')
    .replace(/\/\*ts\*\/[\s\S]*?\/\*end\*\//g, '') + '\n';
}

function indentBlock(text: string, spaces: number): string {
  if (!text) return '';
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map(line => (line ? pad + line : line))
    .join('\n');
}

type LayerCodeParts = {
  varBlock: string;
  jsxBlock: string;
  animeAnimateBlock?: string;
  textProbe?: string;
  textMotion?: ReturnType<typeof compileTextFrames>;
  textTiming?: string;
};

function buildNativeTextContent(layer: Extract<LayerBase, { kind: 'text' }>, start = 0, end = layer.text.length, motion?: string, timing?: string) {
  const literal = (value: string) => '{' + JSON.stringify(value) + '}';
  if (!layer.runs?.length) return literal(layer.text.slice(start, end));
  return nativeTextPieces(layer.text, layer.runs, start, end).map(piece => {
    const text = layer.text.slice(piece.start, piece.end);
    if (motion) {
      const run = motion + '.runs[' + layer.runs!.findIndex(r=>r.id===piece.id) + ']';
      const style = timing ? '{{ ...'+run+'.style, transition: '+timing+' }}' : '{'+run+'.style}';
      return '<span key={'+run+'.key} data-text-run={'+JSON.stringify(piece.id)+'} style='+style+'>'+literal(text)+'</span>';
    }
    if (!layer.typography?.underline && !layer.typography?.strikethrough && !Object.keys(piece.style).length) return literal(text);
    const css = { ...nativeRangeCss(piece.style, layer.typography), ...(piece.style.font ? nativeTextFontCss(piece.style.font, text) : {}) };
    return '<span data-text-run={' + JSON.stringify(piece.id) + '} style={' + JSON.stringify(css) + '}>' + literal(text) + '</span>';
  }).join('');
}

function buildNativeTextJsx(layer: Extract<LayerBase, { kind: 'text' }>, stateKey: string, frame: string, ts: boolean, motion?: string, timing?: string): string {
  const css = JSON.stringify({ ...nativeTypographyCss(layer.typography), ...nativeTextFontCss(layer.font, layer.text),
    ...(layer.runs?.length ? { textDecorationLine: undefined } : {}) });
  const paint = layer.runs?.length ? `, '--cac-text-fill': ${frame}.textFill, '--cac-text-fill-opacity': ${frame}.textFillOpacity` : '';
  const style = motion ? `{{ ...${motion}.style, transition: ${timing} }}` : `{{ ...${css}, color: ${frame}.textColor${paint} }${paint && ts ? ' as React.CSSProperties' : ''}}`;
  const animated = layer.animation && layer.animation.effect !== 'none' ? layer.animation : null;
  const content = (start = 0, end = layer.text.length) => buildNativeTextContent(layer,start,end,motion,timing);
  const identity = motion ? ' key={'+motion+'.key} data-native-text' : '';
  if (!animated) return '        <span dir="auto"'+identity+' style=' + style + '>' + content() + '</span>';
  let position = 0;
  const parts = segmentNativeText(layer.text, animated).map(item => {
    const alternate = item.decoyA ? '<span className="cac-native-text-decoy a" data-cac-decoy={' + JSON.stringify(item.decoyA) + '} /><span className="cac-native-text-decoy b" data-cac-decoy={' + JSON.stringify(item.decoyB) + '} />' : '';
    const start = position;
    position += item.text.length;
    return '<span aria-hidden="true" className={' + JSON.stringify('cac-native-text-unit ' + item.effect) + '} style={{animationDelay:' + JSON.stringify(item.delay + 'ms') + '}}><span className="cac-native-text-actual">' + content(start, position) + '</span>' + alternate + '</span>';
  }).join('');
  return '        <><style>{' + JSON.stringify(nativeTextAnimationCss) + '}</style><span dir="auto" key={' + stateKey + '} aria-label={' + JSON.stringify(layer.text) + '} data-text-animation={' + JSON.stringify(animated.effect) + '} style=' + style + '>' + parts + '</span></>';
}

function buildLayerCode(
  project: ComponentProject,
  layer: LayerBase,
  idx: number,
  stateKeyExpr: string,
  engine: MotionEngine,
  ts: boolean,
  childrenJsx = '',
): LayerCodeParts {
  const layerKey = JSON.stringify(layer.id);
  const varName = `layer${idx + 1}States`;
  const activeVar = `${varName}Current`;
  const reflected = hasArtworkReflection(project.states, layer.id);
  const effects = hasEffects(project.states, layer.id);
  const frames = effects && project.states.map((state,i) => [state.id, resolveLayerProps(project.states,i,layer.id).effects ?? []]);
  const clips = effects && hasBackdropSlot(project.states,layer.id) &&
    project.states.map((state,i) => [state.id,backdropClip(layer,resolveRenderedLayerProps(project.states,i,layer))]);
  const clip = clips
    ? ` clip={Object.fromEntries(${JSON.stringify(clips)})[${stateKeyExpr}]}` : '';
  const effectOpen = frames
    ? `          <LayerEffects${clip} overflow={${sourceOverflow(project.states,project.layers,layer)}} effects={Object.fromEntries(${JSON.stringify(frames)})[${stateKeyExpr}] ?? []} timing={txState.config.animation === 'smart-animate' ? layerCssTiming(${layerKey}) : undefined}>\n`
    : '';
  const reflectionOpen = (reflected
    ? `          <div data-artwork-reflection style={{ position: 'absolute', inset: 0, transform: ${activeVar}.reflection, transition: 'none' }}>\n`
    : '') + effectOpen;
  const reflectionClose = (effects ? '          </LayerEffects>\n' : '') + (reflected ? '          </div>\n' : '');
  const reflectionFrame = (props: Parameters<typeof artworkReflection>[0]) =>
    reflected ? `      reflection: ${JSON.stringify(artworkReflection(props))},\n` : '';
  const defaultKey = JSON.stringify(project.states[interactionStates(project.states).base].id);
  const expr = `${varName}[${stateKeyExpr}] ?? ${varName}[${defaultKey}]`;

  if (layer.kind === 'group' || layer.kind === 'text') {
    const textMotion = layer.kind === 'text' && hasStateText(layer,project.states) ? compileTextFrames(project,layer) : undefined;
    const motion = textMotion ? varName+'Text' : undefined;
    const timing = textMotion ? varName+'Transition' : undefined;
    const textLayer = layer.kind === 'text' && textMotion ? { ...layer, runs:textMotion.states[0].tracks } : layer;
    const entries = project.states.map((st, sIdx) => {
      const p = resolveLayerProps(project.states, sIdx, layer.id);
      const opacityVal = clamp(p.opacity ?? 1, 0, 1);
      return (
        `    ${JSON.stringify(st.id)}: {\n` +
        `      x: ${p.x},\n` +
        `      y: ${-p.y},\n` +
        `      rotate: ${p.rotation},\n` +
        `      scale: ${p.scale},\n` +
        `      opacity: ${opacityVal},\n` +
        (layer.kind === 'text' ? `      textColor: ${JSON.stringify(nativeTextColor(p))},\n` : '') +
        (layer.kind === 'text' && layer.runs?.length
          ? `      textFill: ${JSON.stringify(resolveTextFill(p).color)},\n      textFillOpacity: ${JSON.stringify(`${resolveTextFill(p).opacity * 100}%`)},\n` : '') +
        `      width: ${p.width},\n` +
        `      height: ${p.height},\n` +
        `      marginLeft: ${-p.width / 2},\n` +
        `      marginTop: ${-p.height / 2},\n` +
        `      transform: ${JSON.stringify(transformStyle(p))},\n` +
        reflectionFrame(p) +
        `    }`
      );
    });
    const sizing = layer.kind === 'text' ? layer.typography?.sizing : undefined;
    const intrinsic = sizing === 'auto-width' || sizing === 'auto-height';
    const textProbe = intrinsic && layer.kind === 'text' ? (() => {
      const style = JSON.stringify({ ...nativeTypographyCss(layer.typography),
        ...nativeTextFontCss(layer.font, layer.text), ...textProbeStyle });
      const width = motion ? ` style={{ ...${motion}.style, ...${JSON.stringify(textProbeStyle)}${sizing === 'auto-height' ? ', width: ('+expr+').width' : ''} }}`
        : sizing === 'auto-height' ? ` style={{ ...${style}, width: (${expr}).width }}` : ` style={${style}}`;
      const content = buildNativeTextContent(textLayer.kind==='text' ? textLayer : layer,0,layer.text.length,motion) + `{${JSON.stringify(textProbeContent(layer.text).slice(layer.text.length))}}`;
      return `      <span ref={${varName}Probe} dir="auto" aria-hidden="true"${width}>${content}</span>`;
    })() : undefined;
    const textBlock = textMotion ? `  const ${motion} = (${JSON.stringify(
      Object.fromEntries(textMotion.states.map(s=>[s.id,s.frame])), null, 2
    )}${ts ? ' as Record<string, TextFrame>' : ''})[${stateKeyExpr}];\n` : '';
    const varBlock = textBlock +
      `  const ${varName}${ts ? ': Record<string, GroupLayerFrame>' : ''} = {\n` +
      `${entries.join(',\n')}\n` +
      `  };\n` +
      (intrinsic
        ? `  const [${varName}Probe, ${varName}Metrics] = useNativeTextFrame();\n` +
          `  const ${activeVar} = fitNativeTextFrame(${expr}, ${varName}Metrics, ${sizing === 'auto-width'});`
        : `  const ${activeVar} = ${expr};`);
    const textTiming = timing ? `  const ${timing} = textTransition(${layerKey});\n` : undefined;
    const measurement = { textProbe, textMotion, textTiming };
    let inner = textLayer.kind === 'text' ? buildNativeTextJsx(textLayer, stateKeyExpr, activeVar, ts, motion, timing) : childrenJsx;
    if (layer.kind === 'text' && project.states.some(state => state.layers[layer.id]?.strokeWidth)) {
      const pens = project.states.map((state, index) => [state.id, glyphPen(resolveLayerProps(project.states, index, layer.id))]);
      inner = `<GlyphStroke {...Object.fromEntries(${JSON.stringify(pens)})[${stateKeyExpr}]} timing={txState.config.animation === 'smart-animate' ? layerCssTiming(${layerKey}) : undefined}>${inner}</GlyphStroke>`;
    }
    const indentedChildren = '\n' + reflectionOpen +
      (inner ? indentBlock(inner, reflected ? 4 : 2) + '\n' : '') + reflectionClose;

    if (engine === 'framer-motion') {
      return {
        ...measurement,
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
          `            opacity: ${activeVar}.opacity,\n` +
          `            width: ${activeVar}.width,\n` +
          `            height: ${activeVar}.height,\n` +
          `            marginLeft: ${activeVar}.marginLeft,\n` +
          `            marginTop: ${activeVar}.marginTop,\n` +
          `          }}\n` +
          `          transformTemplate={formatTransform}\n` +
          `          transition={layerMotion(${layerKey}, true)}\n` +
          `          style={{ position: 'absolute', left: '50%', top: '50%' }}\n` +
          `        >${indentedChildren}        </motion.div>`,
      };
    }

    if (engine === 'animejs') {
      const layerRef = `layer${idx + 1}Ref`;
      const initStyle = `layer${idx + 1}InitStyle`;
      const dimensions = `width: ${activeVar}.width, height: ${activeVar}.height, marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop`;
      return {
        ...measurement,
        varBlock:
          varBlock +
          `\n  const ${layerRef} = useRef${ts ? '<HTMLDivElement | null>' : ''}(null);\n` +
          `  const ${initStyle} = useRef${ts ? '<cssProperties>' : ''}({\n` +
          `    position: 'absolute', left: '50%', top: '50%',\n` +
          `    width: ${activeVar}.width, height: ${activeVar}.height,\n` +
          `    marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop,\n` +
          `    opacity: ${activeVar}.opacity,\n` +
          `    transform: ${activeVar}.transform,\n` +
          `  }).current;`,
        animeAnimateBlock:
          `    if (${layerRef}.current) anims.push(animate(${layerRef}.current, { translateX: ${activeVar}.x, translateY: ${activeVar}.y, rotate: ${activeVar}.rotate, scale: ${activeVar}.scale, opacity: layerAnimeOpacity(${layerKey}, ${activeVar}.opacity), ${intrinsic ? '' : dimensions + ', '}...layerAnimeTiming(${layerKey}) }));`,
        jsxBlock:
          `        {/* ${safeComment(layer.name)} */}\n` +
          `        <div ref={${layerRef}} style={${intrinsic ? '{ ...' + initStyle + ', ' + dimensions + ' }' : initStyle}}>${indentedChildren}        </div>`,
      };
    }

    return {
      ...measurement,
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
        `            opacity: ${activeVar}.opacity,\n` +
        `            transform: ${activeVar}.transform,\n` +
        `            transition: cssLayerTransition(${layerKey}),\n` +
        `          }}\n` +
        `        >${indentedChildren}        </div>`,
    };
  }

  if (layer.kind === 'shape' || layer.kind === 'path') {
    const shapeType = resolveShapeType(layer);
    const shapeDef = getShapeDefinition(shapeType);

    const nativePaint = nativePaintFrames(project.states, layer);
    if (layer.kind === 'shape' && isBoxShape(shapeType) && !nativePaint && !needsVectorStrokeJoin(project.states, layer) && !reflected && !effects) {
      const entries = project.states.map((st, sIdx) => {
        const p = resolveRenderedLayerProps(project.states, sIdx, layer);
        const fillPaint = resolveLayerFillPaint(p);
        const strokePaint = resolveLayerStrokePaint(p);
        const fillRgba = fillPaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : vectorPaintToCss(fillPaint);
        const strokeRgba = strokePaint.kind === 'none' ? 'rgba(0, 0, 0, 0)' : vectorPaintToCss(strokePaint);
        const strokeW = strokePaint.kind === 'none' ? 0 : p.strokeWidth;
        const opacityVal = clamp(p.opacity ?? 1, 0, 1);
        const radius = resolveEffectiveCornerRadius(shapeType, p);
        return (
          `    ${JSON.stringify(st.id)}: {\n` +
          `      x: ${p.x},\n` +
          `      y: ${-p.y},\n` +
          `      rotate: ${p.rotation},\n` +
          `      scale: ${p.scale},\n` +
          `      opacity: ${opacityVal},\n` +
          `      width: ${p.width},\n` +
          `      height: ${p.height},\n` +
          `      marginLeft: ${-p.width / 2},\n` +
          `      marginTop: ${-p.height / 2},\n` +
          `      transform: ${JSON.stringify(transformStyle(p))},\n` +
        reflectionFrame(p) +
          `      fill: ${JSON.stringify(fillRgba)},\n` +
          `      stroke: ${JSON.stringify(strokeRgba)},\n` +
          `      strokeWidth: ${strokeW},\n` +

          `      cornerRadius: ${radius},\n` +
          `      border: ${JSON.stringify(strokeW > 0 ? `${strokeW}px solid ${strokeRgba}` : 'none')},\n` +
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
            `            opacity: ${activeVar}.opacity,\n` +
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
            `          transition={layerMotion(${layerKey}, true)}\n` +
            `          style={{\n` +
            `            position: 'absolute',\n` +
            `            left: '50%',\n` +
            `            top: '50%',\n` +
            `            boxSizing: 'border-box',\n` +
            `            borderStyle: 'solid',\n` +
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
            `    width: ${activeVar}.width, height: ${activeVar}.height,\n` +
            `    marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop,\n` +
            `    opacity: ${activeVar}.opacity,\n` +
            `    transform: ${activeVar}.transform,\n` +
            `    backgroundColor: ${activeVar}.fill, borderColor: ${activeVar}.stroke,\n` +
            `    borderWidth: ${activeVar}.strokeWidth, borderRadius: ${activeVar}.cornerRadius,\n` +
            `  }).current;`,
          animeAnimateBlock:
            `    if (${layerRef}.current) anims.push(animate(${layerRef}.current, { translateX: ${activeVar}.x, translateY: ${activeVar}.y, rotate: ${activeVar}.rotate, scale: ${activeVar}.scale, opacity: layerAnimeOpacity(${layerKey}, ${activeVar}.opacity), width: ${activeVar}.width, height: ${activeVar}.height, marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop, backgroundColor: ${activeVar}.fill, borderColor: ${activeVar}.stroke, borderWidth: ${activeVar}.strokeWidth, borderRadius: ${activeVar}.cornerRadius, ...layerAnimeTiming(${layerKey}) }));`,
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
          `            width: ${activeVar}.width,\n` +
          `            height: ${activeVar}.height,\n` +
          `            marginLeft: ${activeVar}.marginLeft,\n` +
          `            marginTop: ${activeVar}.marginTop,\n` +
          `            opacity: ${activeVar}.opacity,\n` +
          `            transform: ${activeVar}.transform,\n` +
          `            backgroundColor: ${activeVar}.fill,\n` +
          `            borderRadius: ${activeVar}.cornerRadius,\n` +
          `            border: ${activeVar}.border,\n` +
          `            transition: cssLayerTransition(${layerKey}),\n` +
          `          }}\n` +
          `        />`,
      };
    }

    // Vector SVG geometric shape export
    const fillRule = layer.kind === 'path' ? layer.geometry.fillRule : shapeDef.fillRule ?? 'nonzero';
    const aspect = layer.kind === 'path' ? ' preserveAspectRatio="none"' : '';
    const trimmed = layer.kind === 'path' && hasStrokeTrim(project.states, layer.id);
    const patterned = hasStrokePattern(project.states, layer.id);
    const patternStyle = patterned && !trimmed ? ` ...${activeVar}.pattern,` : '';
    const patternTransition = `transition: trimCssTransition(${layerKey})`;
    const paintId = `layer${idx + 1}PaintId`;
    const geometryId = (name: string) => nativePaint ? ` id={${paintId} + '-${name}'}` : '';
    const paintValue = (value: string) => nativePaint ? 'undefined' : value;
    const morphable = layer.kind === 'path' && hasStatePathGeometry(project.states, layer.id);
    const topologyKeys = new Map<string, number>();
    const opensChange = morphable && project.states.some((_, index) => {
      const props = resolveRenderedLayerProps(project.states, index, layer);
      return Boolean(buildLayerVectorGeometry(layer, props).openD);
    });
    const contours = trimmed ? compileStrokeContours(layer.geometry) : [];
    const openD = layer.kind === 'path' && !trimmed ? compileVectorPath(layer.geometry).openD : '';
    const openPath = (tag: 'path' | 'motion.path', frame: string, animation = '') => {
      if (trimmed || (!openD && !opensChange)) return '';
      const path = `<${tag}${geometryId('open')} d={${morphable ? frame + '.openD' : JSON.stringify(openD)}} fill="none" ` +
        `stroke={${paintValue(frame + '.stroke')}} strokeWidth={${frame}.strokeWidth} strokeLinecap={${frame}.strokeLinecap} strokeLinejoin={${frame}.strokeLinejoin}${patternStyle && engine !== 'css' ? ` style={{${patternStyle} ${patternTransition} }}` : ''}${animation} />`;
      return morphable ? `            {${activeVar}.openD && ${path}}\n` : `            ${path}\n`;
    };
    const trimPaths = (frame: string, initialFrame = frame) => {
      if (!trimmed || (!morphable && !contours.length)) return '';
      const attributes = `className="shape-trim-stroke" pathLength={1} fill="none" strokeLinecap={${patterned ? frame + '.pattern?.strokeLinecap' : frame + '.strokeLinecap'}} strokeLinejoin={${frame}.strokeLinejoin}`;
      const properties = `stroke: ${patterned ? `'#fff'` : paintValue(frame + '.trim?.stroke')}, strokeWidth: ${frame}.strokeWidth${patterned ? ' + 1' : ''}, ` +
        `strokeDasharray: ${frame}.trim?.dasharray, strokeDashoffset: ${frame}.trim?.dashoffset, visibility: ${frame}.trim?.visibility`;
      const path = attributes + ` style={{ ${properties}, transition: trimCssTransition(${layerKey}) }}`;
      const decoration = (index: number | string, d: string, contour: string, motion = false) => patterned
        ? `<StrokeDecoration id={${paintId}} index={${index}} d={${d}} width={${frame}.maskWidth ?? 1} height={${frame}.maskHeight ?? 1} strokeWidth={${frame}.strokeWidth} strokeLinejoin={${frame}.strokeLinejoin} pattern={${frame}.pattern${ts ? '!' : ''}} timing={layerCssTiming(${layerKey})}${motion ? ` motionPath={motion.path} motionTiming={layerMotion(${layerKey})}` : ''}>${contour}</StrokeDecoration>`
        : contour;
      if (morphable) {
        const driven = engine === 'framer-motion';
        const tag = driven ? 'motion.path' : 'path';
        const data = driven ? `initial={false} animate={{ d, ${properties} }} transition={layerMotion(${layerKey})}`
          : `d={${engine === 'animejs' ? `${initialFrame}.contours?.[index] ?? ` : ''}d}`;
        const contour = `<${tag}${nativePaint ? ` id={${paintId} + '-stroke-' + index}` : ''} data-contour-index={index} ${data} ${driven ? attributes : path} />`;
        return `            {${frame}.contours?.map((d, index) => <Fragment key={index}>${decoration('index', engine === 'animejs' ? 'undefined' : 'd', contour, driven)}</Fragment>)}\n`;
      }
      return contours.map(({ d }, index) => {
        const serialized = JSON.stringify(d);
        const contour = `<path${geometryId('stroke-' + index)} d={${serialized}} ${path} />`;
        return `            ${decoration(index, serialized, contour)}\n`;
      }).join('');
    };
    const corners = project.states.some(state => state.layers[layer.id]?.cornerRadii || state.layers[layer.id]?.cornerSmoothing !== undefined);
    const cssPen = engine === 'css' && nativePaint && !trimmed && project.states.some(state => state.layers[layer.id]?.strokeAlignment);
    const paintUnder = () => nativePaint
      ? `            </defs>\n            <NativePaintLayers id={${paintId}}${cssPen ? ` cssWidth={${activeVar}.strokeWidth}` : ''} tracks={${activeVar}.paint ?? []} fill={${activeVar}.hasFill === true} strokes={${activeVar}.paintStrokes ?? []}\n` +
        `              timing={layerCssTiming(${layerKey})}${engine === 'framer-motion'
          ? ` motion={motion} motionTiming={layerMotion(${layerKey})}`
          : engine === 'animejs' ? ` tween={(node, coords) => animate(node, { ...coords, ...paintAnimeTiming(${layerKey}) })}` : ''} />\n`
      : '';
    const entries = project.states.map((st, sIdx) => {
      const p = resolveRenderedLayerProps(project.states, sIdx, layer);
      const geom = buildLayerVectorGeometry(layer, p, morphable && engine !== 'css');
      const geometry = layer.kind === 'path' ? p.pathGeometry ?? layer.geometry : null;
      const signature = geometry && morphable ? pathTopology(geometry) : null;
      if (signature && !topologyKeys.has(signature)) topologyKeys.set(signature, topologyKeys.size);
      const fillPaint = resolveLayerFillPaint(p);
      const strokePaint = resolveLayerStrokePaint(p);
      const fillRgba = geom.isOpen ? 'none' : vectorPaintToCss(fillPaint);
      const strokeRgba =
        (geom.minimumStroke || p.strokeWidth > 0) && strokePaint.kind !== 'none'
          ? vectorPaintToCss(strokePaint)
          : 'none';
      const strokeW = strokePaint.kind === 'none' ? 0 : Math.max(geom.minimumStroke, p.strokeWidth);
      const opacityVal = clamp(p.opacity ?? 1, 0, 1);
      return (
        `    ${JSON.stringify(st.id)}: {\n` +
        `      x: ${p.x},\n` +
        `      y: ${-p.y},\n` +
        `      rotate: ${p.rotation},\n` +
        `      scale: ${p.scale},\n` +
        `      opacity: ${opacityVal},\n` +
        `      width: ${p.width},\n` +
        `      height: ${p.height},\n` +
        `      marginLeft: ${-p.width / 2},\n` +
        `      marginTop: ${-p.height / 2},\n` +
        `      transform: ${JSON.stringify(transformStyle(p))},\n` +
        reflectionFrame(p) +
        `      viewBox: ${JSON.stringify(geom.viewBox)},\n` +
        `      d: ${JSON.stringify(geom.d)},\n` +
        (nativePaint ? `      paint: ${JSON.stringify(nativePaint[sIdx])}, hasFill: ${!geom.isOpen},\n` +
          `      paintStrokes: [${(trimmed && geometry
            ? compileStrokeContours(geometry).map((_, i) => 'stroke-' + i + (patterned ? '-ink' : ''))
            : geom.openD ? ['path', 'open'] : ['path'])
            .map(suffix => paintId + ' + ' + JSON.stringify('-' + suffix)).join(', ')}],\n` : '') +
        (morphable ? `      openD: ${JSON.stringify(geom.openD)}, fillRule: ${JSON.stringify(geom.fillRule)}, topology: ${topologyKeys.get(signature!)},\n` : '') +
        (geometry && morphable && trimmed ? `      contours: ${JSON.stringify(compileStrokeContours(geometry, engine !== 'css').map(contour => contour.d))},\n` : '') +
        `      fill: ${JSON.stringify(fillRgba)},\n` +
        `      stroke: ${JSON.stringify(trimmed ? 'none' : strokeRgba)},\n` +
        (trimmed && (contours.length || morphable) ? `      trim: ${JSON.stringify({ ...resolveStrokeTrim(p), stroke: strokeRgba })},\n` : '') +
        `      strokeWidth: ${strokeW},\n` +
        (patterned ? `      pattern: ${JSON.stringify(resolveStrokePattern(p))},\n` : '') +
        (patterned && trimmed && geometry ? `      maskWidth: ${geometry.width}, maskHeight: ${geometry.height},\n` : '') +
        `      strokeLinecap: ${JSON.stringify(p.strokeLinecap ?? 'round')},\n` +
        `      strokeLinejoin: ${JSON.stringify(p.strokeLinejoin ?? 'round')},\n` +
        `    }`
      );
    });

    const varBlock =
      (nativePaint ? `  const ${paintId} = instanceId + '-native-${idx}';\n` : '') +
      `  const ${varName}${ts ? ': Record<string, VectorShapeLayerFrame>' : ''} = {\n` +
      `${entries.join(',\n')}\n` +
      `  };\n` +
      `  const ${activeVar} = ${expr};`;

    const svgStyleObj = `{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }`;
    const fillRuleExpr = morphable ? `${activeVar}.fillRule` : JSON.stringify(fillRule);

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
          `            opacity: ${activeVar}.opacity,\n` +
          `            width: ${activeVar}.width,\n` +
          `            height: ${activeVar}.height,\n` +
          `            marginLeft: ${activeVar}.marginLeft,\n` +
          `            marginTop: ${activeVar}.marginTop,\n` +
          `          }}\n` +
          `          transformTemplate={formatTransform}\n` +
          `          transition={layerMotion(${layerKey}, true)}\n` +
          `          style={{ position: 'absolute', left: '50%', top: '50%' }}\n` +
          `        >\n` +
          reflectionOpen +
          `          <svg${morphable && !nativePaint ? ` key={${activeVar}.topology}` : ''} viewBox={${activeVar}.viewBox}${aspect} aria-hidden="true" style={${svgStyleObj}}>\n` +
          (nativePaint ? `            <defs${morphable ? ` key={${activeVar}.topology}` : ''}>\n` : '') +
          `            <motion.path${geometryId('path')}\n` +
          `              d={${activeVar}.d}\n` +
          `              initial={false}\n` +
          `              animate={{ d: ${activeVar}.d, ${nativePaint ? '' : `fill: ${activeVar}.fill, stroke: ${activeVar}.stroke, `}strokeWidth: ${activeVar}.strokeWidth }}\n` +
          `              transition={layerMotion(${layerKey})}\n` +
          `              fillRule={${fillRuleExpr}}\n` +
          `              strokeLinecap={${activeVar}.strokeLinecap}\n` +
          `              strokeLinejoin={${activeVar}.strokeLinejoin}\n` +
          (patternStyle ? `              style={{${patternStyle} ${patternTransition} }}\n` : '') +
          `            />\n` +
          openPath('motion.path', activeVar, ` initial={false} animate={{ ${morphable ? `d: ${activeVar}.openD, ` : ''}${nativePaint ? '' : `stroke: ${activeVar}.stroke, `}strokeWidth: ${activeVar}.strokeWidth }} transition={layerMotion(${layerKey})}`) +
          trimPaths(activeVar) +
          paintUnder() +
          `          </svg>\n` + reflectionClose +
          `        </motion.div>`,
      };
    }

    if (engine === 'animejs') {
      const layerRef = `layer${idx + 1}Ref`;
      const svgRef = `layer${idx + 1}SvgRef`;
      const pathRef = `layer${idx + 1}PathRef`;
      const initStyle = `layer${idx + 1}InitStyle`;
      const initPathVars = `layer${idx + 1}InitPath`;
      const previousTopology = `layer${idx + 1}PreviousTopology`;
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
          `    opacity: ${activeVar}.opacity,\n` +
          `    transform: ${activeVar}.transform,\n` +
          `  }).current;\n` +
          `  const ${initPathVars} = useRef(${activeVar}).current;` +
          (morphable ? `\n  const ${previousTopology} = useRef(${activeVar}.topology);` : ''),
        animeAnimateBlock:
          `    if (${layerRef}.current) anims.push(animate(${layerRef}.current, { translateX: ${activeVar}.x, translateY: ${activeVar}.y, rotate: ${activeVar}.rotate, scale: ${activeVar}.scale, opacity: layerAnimeOpacity(${layerKey}, ${activeVar}.opacity), width: ${activeVar}.width, height: ${activeVar}.height, marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop, ...layerAnimeTiming(${layerKey}) }));\n` +
          `    if (${svgRef}.current) ${svgRef}.current.setAttribute('viewBox', ${activeVar}.viewBox);\n` +
          `    if (${pathRef}.current) {\n` +
          (layer.kind === 'path' ? '' : `      const prevD = ${pathRef}.current.getAttribute('d') || '';\n`) +
          `      const canMorph = ${morphable ? `${previousTopology}.current === ${activeVar}.topology` : layer.kind === 'path' ? 'false' : `prevD.replace(/[^A-Za-z]/g, '') === ${activeVar}.d.replace(/[^A-Za-z]/g, '')`};\n` +
          (morphable ? `      ${previousTopology}.current = ${activeVar}.topology;\n` : '') +
          `      if (!canMorph) ${pathRef}.current.setAttribute('d', ${activeVar}.d);\n` +
          `      ${pathRef}.current.setAttribute('stroke-linecap', ${activeVar}.strokeLinecap);\n` +
          `      ${pathRef}.current.setAttribute('stroke-linejoin', ${activeVar}.strokeLinejoin);\n` +
          `      const pAnim${ts ? ': Record<string, string | number>' : ''} = { strokeWidth: ${activeVar}.strokeWidth };\n` +
          (nativePaint ? '' : `      const curF = ${pathRef}.current.getAttribute('fill') || '';\n` +
          `      const curS = ${pathRef}.current.getAttribute('stroke') || '';\n` +
          `      if (${activeVar}.fill !== 'none' && curF !== 'none' && curF !== '') pAnim.fill = ${activeVar}.fill; else ${pathRef}.current.setAttribute('fill', ${activeVar}.fill);\n` +
          `      if (${activeVar}.stroke !== 'none' && curS !== 'none' && curS !== '') pAnim.stroke = ${activeVar}.stroke; else ${pathRef}.current.setAttribute('stroke', ${activeVar}.stroke);\n`) +
          `      if (canMorph && ${pathRef}.current.getAttribute('d') !== ${activeVar}.d) pAnim.d = ${activeVar}.d;\n` +
          `      anims.push(animate(${pathRef}.current, { ...pAnim, ...layerAnimeTiming(${layerKey}), onComplete: () => ${pathRef}.current?.setAttribute('d', ${activeVar}.d) }));\n` +
          (!trimmed && (openD || opensChange) ? `      const open = ${pathRef}.current.nextElementSibling;\n` +
            `      if (open) {\n` +
            (morphable ? `        if (!canMorph) open.setAttribute('d', ${activeVar}.openD ?? '');\n` : '') +
            (nativePaint ? '' : `        if (pAnim.stroke === undefined) open.setAttribute('stroke', ${activeVar}.stroke);\n`) +
            `        open.setAttribute('stroke-linecap', ${activeVar}.strokeLinecap);\n` +
            `        open.setAttribute('stroke-linejoin', ${activeVar}.strokeLinejoin);\n` +
            `        anims.push(animate(open, { ${morphable ? `...(canMorph ? { d: ${activeVar}.openD } : {}), ` : ''}...(pAnim.stroke === undefined ? {} : { stroke: pAnim.stroke }), strokeWidth: ${activeVar}.strokeWidth, ...layerAnimeTiming(${layerKey}) }));\n` +
            `      }\n` : '') +
          (trimmed && morphable
            ? `      ${svgRef}.current?.querySelectorAll('path[pathLength="1"], .shape-decorative-stroke').forEach((element, index) => {\n` +
              `        const d = ${activeVar}.contours?.[Number(element.getAttribute('data-contour-index') ?? index)];\n` +
              `        if (!d) return;\n` +
              `        if (canMorph) anims.push(animate(element, { d, ...layerAnimeTiming(${layerKey}) })); else element.setAttribute('d', d);\n` +
              `      });\n`
            : '') +
          `    }`,
        jsxBlock:
          `        {/* ${safeComment(layer.name)} */}\n` +
          `        <div ref={${layerRef}} style={${initStyle}}>\n` +
          reflectionOpen +
          `          <svg ref={${svgRef}} viewBox={${initPathVars}.viewBox}${aspect} aria-hidden="true" style={${svgStyleObj}}>\n` +
          (nativePaint ? '            <defs>\n' : '') +
          `            <path${geometryId('path')} ref={${pathRef}} d={${initPathVars}.d} fill={${paintValue(initPathVars + '.fill')}} stroke={${paintValue(initPathVars + '.stroke')}} strokeWidth={${initPathVars}.strokeWidth} fillRule={${fillRuleExpr}} strokeLinecap={${initPathVars}.strokeLinecap} strokeLinejoin={${initPathVars}.strokeLinejoin}${patternStyle ? ` style={{${patternStyle} ${patternTransition} }}` : ''} />\n` +
          openPath('path', initPathVars) +
          trimPaths(activeVar, initPathVars) +
          paintUnder() +
          `          </svg>\n` + reflectionClose +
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
        `            opacity: ${activeVar}.opacity,\n` +
        `            transform: ${activeVar}.transform,\n` +
        `            transition: cssLayerTransition(${layerKey}),\n` +
        `          }}\n` +
        `        >\n` +
        reflectionOpen +
        `          <${corners ? `CornerSvg outline={${activeVar}.d} timing={layerCssTiming(${layerKey})}` : 'svg'} viewBox={${activeVar}.viewBox}${aspect} aria-hidden="true" style={${svgStyleObj}}>\n` +
        (nativePaint ? '            <defs>\n' : '') +
        `            <path${geometryId('path')}\n` +
        `              d={${activeVar}.d}\n` +
        `              fill={${paintValue(activeVar + '.fill')}}\n` +
        `              stroke={${paintValue(activeVar + '.stroke')}}\n` +
        `              strokeWidth={${cssPen ? "'inherit'" : activeVar + '.strokeWidth'}}\n` +
        `              fillRule={${fillRuleExpr}}\n` +
        `              strokeLinecap={${activeVar}.strokeLinecap}\n` +
        `              strokeLinejoin={${activeVar}.strokeLinejoin}\n` +
        `              style={{${patternStyle} transition: ${cssPen ? `cssPropertiesTransition(['stroke-dasharray', 'stroke-dashoffset'], cssChannel(${layerKey}, 'motion'))` : patternStyle ? `trimCssTransition(${layerKey})` : `cssPathTransition(${layerKey})`} }}\n` +
        `            />\n` +
        openPath('path', activeVar, ` style={{${patternStyle} transition: ${patternStyle ? `trimCssTransition(${layerKey})` : `cssPathTransition(${layerKey})`} }}`) +
        trimPaths(activeVar) +
        paintUnder() +
        `          </${corners ? 'CornerSvg':'svg'}>\n` + reflectionClose +
        `        </div>`,
    };
  }

  const graphic = layer.graphic;
  const baseIdx = interactionStates(project.states).base;
  const appearances = project.states.map((_, sIdx) => resolveSvgAppearance(layer, project.states, sIdx));
  const artwork = artworkPaintFrames(layer, project.states, appearances);
  const baseApp: ResolvedSvgAppearance = appearances[baseIdx] ?? appearances[0] ?? resolveSvgAppearance(layer, project.states, 0);
  const preserveUnsupported = Boolean(artwork && !artwork.plan.targets.size);
  const hasAnyOverride = !preserveUnsupported && appearances.some(a => a.mode === 'override');
  const hasAnyPreserve = preserveUnsupported || appearances.some(a => a.mode === 'preserve');
  const hasMixedModes = Boolean(graphic?.nodes?.length && hasAnyOverride && hasAnyPreserve);

  const entries = project.states.map((st, sIdx) => {
    const p = resolveRenderedLayerProps(project.states, sIdx, layer);
    const app = appearances[sIdx] ?? baseApp;
    const strokeVal = app.svgStrokeWidth > 0 && app.strokePaint.kind !== 'none' ? app.strokeCss : 'none';
    return (
      `    ${JSON.stringify(st.id)}: {\n` +
      `      x: ${p.x},\n` +
      `      y: ${-p.y},\n` +
      `      rotate: ${p.rotation},\n` +
      `      scale: ${p.scale},\n` +
      `      opacity: ${app.opacity},\n` +
      `      width: ${p.width},\n` +
      `      height: ${p.height},\n` +
      `      marginLeft: ${-p.width / 2},\n` +
      `      marginTop: ${-p.height / 2},\n` +
      `      transform: ${JSON.stringify(transformStyle(p))},\n` +
        reflectionFrame(p) +
      `      fill: ${JSON.stringify(app.fillCss)},\n` +
      `      stroke: ${JSON.stringify(strokeVal)},\n` +
      `      strokeWidth: ${app.svgStrokeWidth},\n` +
      `      strokeLinecap: ${JSON.stringify(app.strokeLinecap)},\n` +
      `      strokeLinejoin: ${JSON.stringify(app.strokeLinejoin)},\n` +
      `      preserveOpacity: ${app.mode === 'preserve' ? 1 : 0},\n` +
      `      overrideOpacity: ${app.mode === 'override' ? 1 : 0},\n` +
      (artwork?.plan.targets.size ? `      artworkPaint: ${JSON.stringify(artwork.frames[sIdx])},\n` : '') +
      `    }`
    );
  });

  // Compute state-varying Selection Colors map for SVG layers when preserve mode uses per-state slot edits
  const slotByPathAndChannel = new Map<string, string>();
  const stopSlotByPath = new Map<string, string>();
  let slotVarDecl = '';
  let activeSlotsVar: string | undefined;

  if (graphic?.nodes?.length && hasAnyPreserve && baseApp.slots.length > 0) {
    const resolveSlotValForState = (app: ResolvedSvgAppearance, slot: typeof baseApp.slots[number]) => {
      const paint = app.slotOverrides[slot.id]?.paint ?? slot.paint;
      if (slot.channel === 'stop') {
        const color = paint.kind === 'solid' ? paint.color : '#000000';
        const opacity = paint.kind === 'solid' ? Number(paint.opacity.toFixed(3)) : 1;
        return { color, opacity, sig: `${color}:${opacity}` };
      }
      const css = vectorPaintToCss(paint);
      return { css, sig: css };
    };

    const varyingSlots = baseApp.slots.filter(slot => {
      const sigs = new Set(appearances.map(a => resolveSlotValForState(a, slot).sig));
      return sigs.size > 1;
    });

    if (varyingSlots.length > 0) {
      const slotMapVar = `layer${idx + 1}SlotStates`;
      activeSlotsVar = `layer${idx + 1}SlotsCurrent`;
      for (const slot of varyingSlots) {
        if (slot.channel === 'stop') {
          for (const pKey of slot.nodePaths) stopSlotByPath.set(pKey, slot.id);
        } else {
          for (const pKey of slot.nodePaths) slotByPathAndChannel.set(`${pKey}:${slot.channel}`, slot.id);
        }
      }
      const slotEntries = project.states.map((st, sIdx) => {
        const app = appearances[sIdx] ?? baseApp;
        const fields: string[] = [];
        for (const slot of varyingSlots) {
          const val = resolveSlotValForState(app, slot);
          if (slot.channel === 'stop') {
            fields.push(`${JSON.stringify(`${slot.id}:color`)}: ${JSON.stringify(val.color)}`);
            fields.push(`${JSON.stringify(`${slot.id}:opacity`)}: ${val.opacity}`);
          } else {
            fields.push(`${JSON.stringify(slot.id)}: ${JSON.stringify(val.css)}`);
          }
        }
        return `    ${JSON.stringify(st.id)}: { ${fields.join(', ')} }`;
      });
      const slotTypeFields = varyingSlots.map(slot =>
        slot.channel === 'stop'
          ? `${JSON.stringify(`${slot.id}:color`)}: string; ${JSON.stringify(`${slot.id}:opacity`)}: number`
          : `${JSON.stringify(slot.id)}: string`,
      );
      slotVarDecl =
        `\n  const ${slotMapVar}${ts ? `: Record<string, { ${slotTypeFields.join('; ')} }>` : ''} = {\n` +
        `${slotEntries.join(',\n')}\n` +
        `  };\n` +
        `  const ${activeSlotsVar} = ${slotMapVar}[${stateKeyExpr}] ?? ${slotMapVar}[${defaultKey}];`;
    }
  }

  let varBlock =
    `  const ${varName}${ts ? ': Record<string, SvgLayerFrame>' : ''} = {\n` +
    `${entries.join(',\n')}\n` +
    `  };\n` +
    `  const ${activeVar} = ${expr};` +
    slotVarDecl;

  const animeSvgTargets: NonNullable<SerializeSvgJsxOptions['animated']>['refTargets'] = [];
  const animeSvgRefName = `layer${idx + 1}SvgNodeRefs`;
  const animeRefCounter = { current: 0 };
  const preserveGroupRef = `layer${idx + 1}PreserveGroupRef`;
  const overrideGroupRef = `layer${idx + 1}OverrideGroupRef`;
  const preserveInitStyle = `layer${idx + 1}PreserveInitStyle`;
  const overrideInitStyle = `layer${idx + 1}OverrideInitStyle`;
  const initPaintExpr = engine === 'animejs' ? `${activeVar}InitSvg` : undefined;
  const initSlotMapExpr = engine === 'animejs' && activeSlotsVar ? `${activeSlotsVar}Init` : undefined;

  const serializeAnim: SerializeSvgJsxOptions['animated'] = {
    engine,
    txExpr: `layerMotion(${layerKey})`,
    cssTransitionExpr: engine === 'css' ? `cssPathTransition(${layerKey})` : undefined,
    initPaintExpr,
    initSlotMapExpr,
    refArrayName: engine === 'animejs' ? animeSvgRefName : undefined,
    refIndex: animeRefCounter,
    refTargets: animeSvgTargets,
  };

  let innerSvgBody = '';
  let fallbackPathCount = 0;

  if (graphic?.nodes?.length) {
    const commonOpts: SerializeSvgJsxOptions = {
      prefix: `(instanceId + "-${idx}-")`,
      appearance: baseApp,
      lookups: buildSlotLookupMaps(baseApp.slots, baseApp.slotOverrides),
      slotMapExpr: activeSlotsVar,
      slotByPathAndChannel: varyingSlotMapsOrUndefined(slotByPathAndChannel),
      stopSlotByPath: varyingSlotMapsOrUndefined(stopSlotByPath),
      cssPropertiesType: ts ? 'cssProperties' : undefined,
      animated: serializeAnim,
    };
    const artworkOpts: SerializeSvgJsxOptions = {
      prefix: commonOpts.prefix, cssPropertiesType: commonOpts.cssPropertiesType,
      nodeFilter: 'visual-only', artworkTargets: artwork?.plan.targets,
    };
    const artworkBody = artwork?.plan.targets.size ?
      `            <ArtworkPaintLayers id={instanceId + '-artwork-${idx}'} frames={${activeVar}.artworkPaint ?? null}\n` +
      `              transforms={${JSON.stringify(artwork.plan.transforms)}} timing={layerCssTiming(${layerKey})}` +
      (engine === 'framer-motion' ? ` motion={motion} motionTiming={layerMotion(${layerKey})}`
        : engine === 'animejs' ? ` tween={(node, coords) => animate(node, { ...coords, ...paintAnimeTiming(${layerKey}) })}` : '') +
      `\n              render={(paintId, paintFrame, paintTiming) => <>\n${serializeSvgNodesToJsx(graphic.nodes, 16, artworkOpts)}\n` +
      '              </>} />' : null;

    if (hasMixedModes) {
      const defsBody = serializeSvgNodesToJsx(graphic.nodes, 12, {
        ...commonOpts,
        modeOverride: 'preserve',
        nodeFilter: 'defs-only',
        keepDefinitionGroups: Boolean(artworkBody),
      });
      const preserveBody = serializeSvgNodesToJsx(graphic.nodes, 14, {
        ...commonOpts,
        modeOverride: 'preserve',
        nodeFilter: 'visual-only',
      });
      const overrideBody = artworkBody ?? serializeSvgNodesToJsx(graphic.nodes, 14, {
        ...commonOpts,
        modeOverride: 'override',
        nodeFilter: 'visual-only',
        paint: activeVar,
      });

      const preserveGroup =
        engine === 'framer-motion'
          ? `            <motion.g initial={false} animate={{ opacity: ${activeVar}.preserveOpacity }} transition={layerMotion(${layerKey})}>\n${preserveBody}\n            </motion.g>`
          : engine === 'animejs'
            ? `            <g ref={${preserveGroupRef}} style={${preserveInitStyle}}>\n${preserveBody}\n            </g>`
            : `            <g style={{ opacity: ${activeVar}.preserveOpacity, transition: cssOpacityTransition(${layerKey}) }}>\n${preserveBody}\n            </g>`;
      const overrideGroup =
        engine === 'framer-motion'
          ? `            <motion.g initial={false} animate={{ opacity: ${activeVar}.overrideOpacity }} transition={layerMotion(${layerKey})}>\n${overrideBody}\n            </motion.g>`
          : engine === 'animejs'
            ? `            <g ref={${overrideGroupRef}} style={${overrideInitStyle}}>\n${overrideBody}\n            </g>`
            : `            <g style={{ opacity: ${activeVar}.overrideOpacity, transition: cssOpacityTransition(${layerKey}) }}>\n${overrideBody}\n            </g>`;

      innerSvgBody = [defsBody, preserveGroup, overrideGroup].filter(Boolean).join('\n');
    } else if (artwork && artworkBody) {
      const defs = serializeSvgNodesToJsx(graphic.nodes, 12, {
        prefix: commonOpts.prefix, cssPropertiesType: commonOpts.cssPropertiesType, nodeFilter: 'defs-only', keepDefinitionGroups: true,
      });
      innerSvgBody = [defs, artworkBody].filter(Boolean).join('\n');
    } else {
      innerSvgBody = serializeSvgNodesToJsx(graphic.nodes, 12, {
        ...commonOpts,
        modeOverride: hasAnyOverride ? 'override' : 'preserve',
        paint: hasAnyOverride ? activeVar : undefined,
      });
    }
  } else {
    const rawPaths = graphic?.paths ?? [];
    fallbackPathCount = rawPaths.length;
    const animePathsRef = `layer${idx + 1}FallbackPathsRef`;
    innerSvgBody = rawPaths
      .map((d, pIdx) =>
        engine === 'framer-motion'
          ? `            <motion.path\n` +
            `              d={${JSON.stringify(d)}}\n` +
            `              initial={false}\n` +
            `              animate={{ fill: ${activeVar}.fill, stroke: ${activeVar}.stroke, strokeWidth: ${activeVar}.strokeWidth }}\n` +
            `              transition={layerMotion(${layerKey})}\n` +
            `              strokeLinejoin={${activeVar}.strokeLinejoin}\n` +
            `              strokeLinecap={${activeVar}.strokeLinecap}\n` +
            `            />`
          : engine === 'animejs'
            ? `            <path\n` +
              `              ref={el => { ${animePathsRef}.current[${pIdx}] = el; }}\n` +
              `              d={${JSON.stringify(d)}}\n` +
              `              fill={${activeVar}InitSvg.fill}\n` +
              `              stroke={${activeVar}InitSvg.stroke}\n` +
              `              strokeWidth={${activeVar}InitSvg.strokeWidth}\n` +
              `              strokeLinejoin={${activeVar}.strokeLinejoin}\n` +
              `              strokeLinecap={${activeVar}.strokeLinecap}\n` +
              `            />`
            : `            <path\n` +
              `              d={${JSON.stringify(d)}}\n` +
              `              fill={${activeVar}.fill}\n` +
              `              stroke={${activeVar}.stroke}\n` +
              `              strokeWidth={${activeVar}.strokeWidth}\n` +
              `              strokeLinejoin={${activeVar}.strokeLinejoin}\n` +
              `              strokeLinecap={${activeVar}.strokeLinecap}\n` +
              `              style={{ transition: cssPathTransition(${layerKey}) }}\n` +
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
        `            opacity: ${activeVar}.opacity,\n` +
        `            width: ${activeVar}.width,\n` +
        `            height: ${activeVar}.height,\n` +
        `            marginLeft: ${activeVar}.marginLeft,\n` +
        `            marginTop: ${activeVar}.marginTop,\n` +
        `          }}\n` +
        `          transformTemplate={formatTransform}\n` +
        `          transition={layerMotion(${layerKey}, true)}\n` +
        `          style={{ position: 'absolute', left: '50%', top: '50%' }}\n` +
        `        >\n` +
        reflectionOpen + `${svgTag}\n` + reflectionClose +
        `        </motion.div>`,
    };
  }

  if (engine === 'animejs') {
    const layerRef = `layer${idx + 1}Ref`;
    const initStyle = `layer${idx + 1}InitStyle`;
    const animePathsRef = `layer${idx + 1}FallbackPathsRef`;
    const needsInitSvg =
      fallbackPathCount > 0 || (initPaintExpr ? innerSvgBody.includes(initPaintExpr) : false);
    const needsInitSlots = Boolean(initSlotMapExpr && innerSvgBody.includes(initSlotMapExpr));

    const extraRefs: string[] = [];
    if (hasMixedModes) {
      extraRefs.push(`  const ${preserveGroupRef} = useRef${ts ? '<SVGGElement | null>' : ''}(null);`);
      extraRefs.push(`  const ${overrideGroupRef} = useRef${ts ? '<SVGGElement | null>' : ''}(null);`);
      extraRefs.push(
        `  const ${preserveInitStyle} = useRef${ts ? '<cssProperties>' : ''}({ opacity: ${activeVar}.preserveOpacity }).current;`,
      );
      extraRefs.push(
        `  const ${overrideInitStyle} = useRef${ts ? '<cssProperties>' : ''}({ opacity: ${activeVar}.overrideOpacity }).current;`,
      );
    }
    if (animeSvgTargets.length > 0) {
      extraRefs.push(`  const ${animeSvgRefName} = useRef${ts ? '<Array<SVGElement | null>>' : ''}([]);`);
    }
    if (fallbackPathCount > 0) {
      extraRefs.push(`  const ${animePathsRef} = useRef${ts ? '<Array<SVGPathElement | null>>' : ''}([]);`);
    }
    if (needsInitSvg && initPaintExpr) {
      extraRefs.push(
        `  const ${initPaintExpr} = useRef({ fill: ${activeVar}.fill, stroke: ${activeVar}.stroke, strokeWidth: ${activeVar}.strokeWidth }).current;`,
      );
    }
    if (needsInitSlots && activeSlotsVar && initSlotMapExpr) {
      extraRefs.push(`  const ${initSlotMapExpr} = useRef(${activeSlotsVar}).current;`);
    }

    const animLines: string[] = [
      `    if (${layerRef}.current) anims.push(animate(${layerRef}.current, { translateX: ${activeVar}.x, translateY: ${activeVar}.y, rotate: ${activeVar}.rotate, scale: ${activeVar}.scale, opacity: layerAnimeOpacity(${layerKey}, ${activeVar}.opacity), width: ${activeVar}.width, height: ${activeVar}.height, marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop, ...layerAnimeTiming(${layerKey}) }));`,
    ];
    if (hasMixedModes) {
      animLines.push(
        `    if (${preserveGroupRef}.current) anims.push(animate(${preserveGroupRef}.current, { opacity: ${activeVar}.preserveOpacity, ...layerAnimeTiming(${layerKey}) }));`,
        `    if (${overrideGroupRef}.current) anims.push(animate(${overrideGroupRef}.current, { opacity: ${activeVar}.overrideOpacity, ...layerAnimeTiming(${layerKey}) }));`,
      );
    }
    for (const target of animeSvgTargets) {
      const elVar = `${animeSvgRefName}.current[${target.index}]`;
      const linesT: string[] = [`    {`, `      const el = ${elVar};`, `      if (el) {`];
      if (target.fillExpr || target.strokeExpr || target.strokeWidthExpr || target.strokeLinecapExpr || target.strokeLinejoinExpr) {
        linesT.push(`        const props${ts ? ': Record<string, string | number>' : ''} = {};`);
        if (target.fillExpr) {
          linesT.push(
            `        const nextF = ${target.fillExpr}; const curF = el.getAttribute('fill') || '';`,
            `        if (nextF !== 'none' && curF !== 'none' && curF !== '') props.fill = nextF; else el.setAttribute('fill', nextF);`,
          );
        }
        if (target.strokeExpr) {
          linesT.push(
            `        const nextS = ${target.strokeExpr}; const curS = el.getAttribute('stroke') || '';`,
            `        if (nextS !== 'none' && curS !== 'none' && curS !== '') props.stroke = nextS; else el.setAttribute('stroke', nextS);`,
          );
        }
        if (target.strokeWidthExpr) {
          linesT.push(`        props.strokeWidth = ${target.strokeWidthExpr};`);
        }
        if (target.strokeLinecapExpr) {
          linesT.push(`        el.setAttribute('stroke-linecap', ${target.strokeLinecapExpr});`);
        }
        if (target.strokeLinejoinExpr) {
          linesT.push(`        el.setAttribute('stroke-linejoin', ${target.strokeLinejoinExpr});`);
        }
        linesT.push(`        if (Object.keys(props).length) anims.push(animate(el, { ...props, ...layerAnimeTiming(${layerKey}) }));`);
      } else if (target.stopColorExpr) {
        linesT.push(
          `        anims.push(animate(el, { stopColor: ${target.stopColorExpr}${target.stopOpacityExpr ? `, stopOpacity: ${target.stopOpacityExpr}` : ''}, ...layerAnimeTiming(${layerKey}) }));`,
        );
      }
      linesT.push(`      }`, `    }`);
      animLines.push(linesT.join('\n'));
    }
    if (fallbackPathCount > 0) {
      animLines.push(
        `    for (const fp of ${animePathsRef}.current) {\n` +
          `      if (!fp) continue;\n` +
          `      const pProps${ts ? ': Record<string, string | number>' : ''} = { strokeWidth: ${activeVar}.strokeWidth };\n` +
          `      const curF = fp.getAttribute('fill') || ''; const curS = fp.getAttribute('stroke') || '';\n` +
          `      if (${activeVar}.fill !== 'none' && curF !== 'none' && curF !== '') pProps.fill = ${activeVar}.fill; else fp.setAttribute('fill', ${activeVar}.fill);\n` +
          `      if (${activeVar}.stroke !== 'none' && curS !== 'none' && curS !== '') pProps.stroke = ${activeVar}.stroke; else fp.setAttribute('stroke', ${activeVar}.stroke);\n` +
          `      fp.setAttribute('stroke-linecap', ${activeVar}.strokeLinecap);\n` +
          `      fp.setAttribute('stroke-linejoin', ${activeVar}.strokeLinejoin);\n` +
          `      anims.push(animate(fp, { ...pProps, ...layerAnimeTiming(${layerKey}) }));\n` +
          `    }`,
      );
    }

    varBlock +=
      `\n  const ${layerRef} = useRef${ts ? '<HTMLDivElement | null>' : ''}(null);\n` +
      (extraRefs.length ? extraRefs.join('\n') + '\n' : '') +
      `  const ${initStyle} = useRef${ts ? '<cssProperties>' : ''}({\n` +
      `    position: 'absolute', left: '50%', top: '50%',\n` +
      `    width: ${activeVar}.width, height: ${activeVar}.height,\n` +
      `    marginLeft: ${activeVar}.marginLeft, marginTop: ${activeVar}.marginTop,\n` +
      `    opacity: ${activeVar}.opacity,\n` +
      `    transform: ${activeVar}.transform,\n` +
      `  }).current;`;

    return {
      varBlock,
      animeAnimateBlock: animLines.join('\n'),
      jsxBlock:
        `        {/* ${safeComment(layer.name)} */}\n` +
        `        <div ref={${layerRef}} style={${initStyle}}>\n` +
        reflectionOpen + `${svgTag}\n` + reflectionClose +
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
      `            opacity: ${activeVar}.opacity,\n` +
      `            transform: ${activeVar}.transform,\n` +
      `            transition: cssLayerTransition(${layerKey}),\n` +
      `          }}\n` +
      `        >\n` +
      reflectionOpen + `${svgTag}\n` + reflectionClose +
      `        </div>`,
  };
}

function varyingSlotMapsOrUndefined(map: Map<string, string>): Map<string, string> | undefined {
  return map.size > 0 ? map : undefined;
}

export function componentExportName(fileName: string) {
  return sanitizeIdentifier(fileName.trim().replace(/(?:\.(?:tsx|jsx))+$/i, ''), 'Untitled');
}

export function generateComponentCode(
  project: ComponentProject,
  format: 'tsx' | 'jsx',
  engine: MotionEngine = project.motionEngine ?? 'framer-motion',
): { componentName: string; fileName: string; code: string; fontStylesheets: string[]; localFonts: LocalFontDependency[]; textWarnings: string[] } {
  const ts = format === 'tsx';
  const started = performance.now();
  const componentName = componentExportName(project.fileName);
  const localName = componentName === 'Object' ? 'ObjectComponent' : componentName;
  const declaration = localName === componentName ? 'export function ' : 'function ';
  const fileName = `${componentName}.${format}`;
  const bounds = computeStageBounds(project);

  const interactions = interactionStates(project.states);
  const defaultStateId = project.interactionGraph?.startingVariantId ?? project.states[interactions.base].id;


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

  const visibleLayers = flattenVisibleInTreeOrder(project.layers);
  const indexById = new Map(visibleLayers.map((l, idx) => [l.id, idx]));
  const hasGroupLayer = visibleLayers.some(l => l.kind === 'group' || l.kind === 'text');
  const hasBoxShapeLayer = visibleLayers.some(
    l => l.kind === 'shape' && isBoxShape(resolveShapeType(l)) && !nativePaintFrames(project.states, l) && !needsVectorStrokeJoin(project.states, l) && !hasArtworkReflection(project.states, l.id) && !hasEffects(project.states, l.id),
  );
  const hasVectorShapeLayer = visibleLayers.some(
    l => l.kind === 'path' || (l.kind === 'shape' && (!isBoxShape(resolveShapeType(l)) || nativePaintFrames(project.states, l) || needsVectorStrokeJoin(project.states, l) || hasArtworkReflection(project.states, l.id) || hasEffects(project.states, l.id))),
  );
  const hasSvgLayer = visibleLayers.some(l => l.kind === 'icon');
  const partsById = new Map<string, LayerCodeParts>();
  function siblingBlocks(siblings: LayerBase[]) {
    const blocks: string[] = [];
    for (const layer of siblings) {
      if(layer.kind==='shape' && hasBackdropSlot(project.states,layer.id)) {
        const pad=backdropExtent(project.states,project.layers,siblings);
        blocks.unshift(`<div data-backdrop-source="" style={{position:'absolute',left:'50%',top:'50%',margin:-${pad},width:${2*pad},height:${2*pad},pointerEvents:'none'}}><div style={{position:'absolute',inset:${pad},pointerEvents:'auto'}}>`);
        blocks.push('</div></div>');
      }
      blocks.push(buildRecursive(layer).jsxBlock);
    }
    return blocks;
  }
  const buildRecursive = (layer: LayerBase): LayerCodeParts => {
    const idx = indexById.get(layer.id) ?? 0;
    const childJsx =
      layer.kind === 'group'
        ? siblingBlocks(getGroupChildren(visibleLayers, layer.id))
            .join('\n\n')
        : '';
    const built = buildLayerCode(project, layer, idx, 'activeState', engine, ts, childJsx);
    partsById.set(layer.id, built);
    return built;
  };
  const rootLayers = getRootLayers(visibleLayers);
  const rootJsxBlocks = siblingBlocks(rootLayers);
  const layerParts = visibleLayers.map(l => partsById.get(l.id)!);
  const motionFrames = layerParts.flatMap(p=>p.textMotion ? [p.textMotion] : []);
  const withCorners = engine === 'css' && visibleLayers.some(layer => (layer.kind === 'path' || layer.kind === 'shape') &&
    project.states.some(state => state.layers[layer.id]?.cornerRadii || state.layers[layer.id]?.cornerSmoothing !== undefined));
  const withGlyph = visibleLayers.some(layer => layer.kind === 'text' && project.states.some(state => state.layers[layer.id]?.strokeWidth));
  const withEffects = visibleLayers.some(layer => hasEffects(project.states,layer.id));
  const hasTextMotion = motionFrames.length>0;
  const textWarnings = [...new Set(motionFrames.flatMap(m=>m.warnings))];
  const textProbes = layerParts.flatMap(layer => layer.textProbe ? [layer.textProbe] : []);
  const hasArtworkPaint = rootJsxBlocks.some(block => block.includes('<ArtworkPaintLayers '));
  const hasGeometryPaint = rootJsxBlocks.some(block => block.includes('<NativePaintLayers '));
  const hasNativePaint = hasArtworkPaint || hasGeometryPaint;
  const decorated = rootJsxBlocks.some(block => block.includes('<StrokeDecoration '));

  const engineImport =
    engine === 'framer-motion'
      ? `import { AnimatePresence, motion } from 'motion/react';\n`
      : engine === 'animejs'
        ? `import { animate, cubicBezier, spring${ts ? ', type JSAnimation' : ''} } from 'animejs';\n`
        : '';

  const hooks =
    engine === 'animejs' || withCorners || withEffects || hasNativePaint || textProbes.length
      ? 'useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore'
      : 'useEffect, useId, useRef, useState, useSyncExternalStore';
  const reactTypeImports = ts
    ? `, type CSSProperties as cssProperties${hasNativePaint ? ', type ElementType' : ''}${withGlyph || withEffects || decorated || hasArtworkPaint ? ', type ReactNode' : ''}`
    : '';
  const fragmentImport = hasArtworkPaint || rootJsxBlocks.some(block => block.includes('<Fragment ')) ? 'Fragment, ' : '';
  const textVariants = motionFrames.flatMap(m=>m.states.map(s=>s.resolved));
  const fontStacks = [...visibleLayers,...textVariants].flatMap(layer => layer.kind === 'text' ? [
    ...nativeTextFontStack(layer.font, layer.text),
    ...(layer.runs ?? []).flatMap(run => run.style.font ? nativeTextFontStack(run.style.font, layer.text.slice(run.start, run.end)) : []),
  ] : []);
  const fontStylesheets = motionStylesheets(fontStacks, textVariants);
  const localFonts = [...new Map(fontStacks.flatMap(font => {
    const local = localFontDependency(font);
    return local ? [[local.id, local] as const] : [];
  })).values()];
  const fontNotes = fontStylesheets.length ? '// To use the authored web fonts, load these CSS stylesheets in your host app (system fallback is included):\n' + fontStylesheets.map(url => '// ' + url).join('\n') + '\n' : '';
  const localNotes = localFonts.map(font => '// Local font: register your licensed ' + font.family +
    ' file (' + font.fileName + ') as "' + font.alias + '".\n').join('');
  const imports = `${fontNotes}${localNotes}${engineImport}import { ${fragmentImport}${hooks}${reactTypeImports} } from 'react';\n\n`;

  const tsFrameTypes = ts
    ? `type RootFrame = { x: number; y: number; rotate: number; scale: number; transform: string; reflection?: string };\n` +
      (hasGroupLayer
        ? `type GroupLayerFrame = RootFrame & { opacity: number; width: number; height: number; marginLeft: number; marginTop: number; textColor?: string; textFill?: string; textFillOpacity?: string };\n`
        : '') +
      (hasBoxShapeLayer
        ? `type ShapeLayerFrame = RootFrame & { opacity: number; width: number; height: number; marginLeft: number; marginTop: number; fill: string; stroke: string; strokeWidth: number; cornerRadius: number; border: string };\n`
        : '') +
      (hasVectorShapeLayer
        ? `type VectorShapeLayerFrame = RootFrame & { opacity: number; width: number; height: number; marginLeft: number; marginTop: number; viewBox: string; d: string; fill: string; stroke: string; strokeWidth: number; strokeLinecap: 'butt' | 'round' | 'square'; strokeLinejoin: 'miter' | 'round' | 'bevel'; openD?: string; fillRule?: 'nonzero' | 'evenodd'; topology?: number; contours?: string[]; pattern?: { strokeDasharray: string; strokeDashoffset: number; strokeLinecap: 'butt' | 'round' | 'square' }; maskWidth?: number; maskHeight?: number;${hasNativePaint ? ' paint?: NativePaintTrack[]; hasFill?: boolean; paintStrokes?: string[];' : ''} trim?: { stroke: string; start: number; end: number; offset: number; direction: string; length: number; position: number; dasharray: string; dashoffset: number; visibility: 'hidden' | 'inherit' } };\n`
        : '') +
      (hasSvgLayer
        ? `type SvgLayerFrame = RootFrame & { opacity: number; width: number; height: number; marginLeft: number; marginTop: number; fill: string; stroke: string; strokeWidth: number; strokeLinecap: 'butt' | 'round' | 'square'; strokeLinejoin: 'miter' | 'round' | 'bevel'; preserveOpacity: number; overrideOpacity: number;${hasArtworkPaint ? ' artworkPaint?: ArtworkPaintFrame[] | null;' : ''} };\n`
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
    ts,
  });

  const rootVars =
    `  const rootStates${ts ? ': Record<string, RootFrame>' : ''} = {\n` +
    `${rootEntries.join(',\n')}\n` +
    `  };\n` +
    `  const rootCurrent = rootStates[activeState] ?? rootStates[${JSON.stringify(defaultStateId)}];`;

  const layerVarSection = layerParts.map(p => p.varBlock).join('\n\n');
  const layerJsxSection = rootJsxBlocks.join('\n\n');
  const needsCssLayerTransition = layerJsxSection.includes('cssLayerTransition');
  const needsCssPathTransition = layerJsxSection.includes('cssPathTransition');
  const needsCssOpacityTransition = layerJsxSection.includes('cssOpacityTransition');
  const needsCssStrokeTrim = layerJsxSection.includes('trimCssTransition');
  const needsMountedRefAnime = engine === 'animejs';

  let engineRuntimeSection = '';
  let rootMarkup = '';

  if (engine === 'framer-motion') {
    engineRuntimeSection =
      `\n  const tx = toMotionTransition(txState.config, txState.delayMs, reduceMotion);\n` +
      `  const isSmart = txState.config.animation === 'smart-animate' || txState.config.animation === 'instant';\n` +
      `  const layerTx = isSmart ? tx : { duration: 0 };\n` +
      (visibleLayers.length ? `  const layerMotion = (id${ts ? ': string' : ''}, frame = false) => {\n` +
      `    const timing = (txState.directionSign === -1 ? txState.config.layerTiming?.reverse : txState.config.layerTiming?.forward)?.[id];\n` +
      `    if (!timing) return layerTx;\n` +
      `    const motion = toMotionTransition(timing.motion, timing.motion.delayMs ?? 0, reduceMotion);\n` +
      `    return frame ? { default: motion, opacity: toMotionTransition(timing.opacity, timing.opacity.delayMs ?? 0, reduceMotion) } : motion;\n` +
      `  };\n` : '') +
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
      (needsMountedRefAnime ? `  const mountedRef = useRef(false);\n` : '') +
      `  const rootInitStyle = useRef${ts ? '<cssProperties>' : ''}({ position: 'relative', width: 0, height: 0, transform: rootCurrent.transform }).current;\n` +
      `\n  useLayoutEffect(() => {\n` +
      `    if (!mountedRef.current) { mountedRef.current = true; return; }\n` +
      `    const immediate = reduceMotion || txState.config.animation === 'instant';\n` +
      `    const isSmart = txState.config.animation === 'smart-animate' || txState.config.animation === 'instant';\n` +
      `    const timingOpts = {\n` +
      `      ease: immediate ? 'linear' : toAnimeEase(txState.config),\n` +
      `      delay: immediate ? 0 : txState.delayMs,\n` +
      `      ...(immediate ? { duration: 0 } : txState.config.spring ? {} : { duration: Math.max(10, txState.config.durationMs) }),\n` +
      `    };\n` +
      `    const anims${ts ? ': JSAnimation[]' : ''} = [];\n` +
      (visibleLayers.length ? `    const channelFor = (id${ts ? ': string' : ''}, channel${ts ? ": 'motion' | 'opacity'" : ''}) => {\n` +
      `      const spec = (txState.directionSign === -1 ? txState.config.layerTiming?.reverse : txState.config.layerTiming?.forward)?.[id]?.[channel];\n` +
      `      if (!spec || immediate) return timingOpts;\n` +
      `      const ease = toAnimeEase(spec);\n` +
      `      return { ease, delay: spec.delayMs ?? 0, duration: typeof ease === 'function' ? Math.max(10, spec.durationMs) : ease.duration };\n` +
      `    };\n` +
      `    const layerAnimeTiming = (id${ts ? ': string' : ''}) => channelFor(id, 'motion');\n` +
      `    const layerAnimeOpacity = (id${ts ? ': string' : ''}, to${ts ? ': number' : ''}) => txState.config.layerTiming ? { to, ...channelFor(id, 'opacity') } : to;\n` : '') +
      `    if (!isSmart && sceneRef.current && !immediate) {\n` +
      `      const { dx, dy } = sceneVector(txState.config, txState.directionSign);\n` +
      `      const isDissolve = txState.config.animation === 'dissolve';\n` +
      `      anims.push(animate(sceneRef.current, { opacity: isDissolve ? [0, 1] : [txState.config.animation.includes('slide') ? 0.25 : 1, 1], translateX: isDissolve ? [0, 0] : [dx, 0], translateY: isDissolve ? [0, 0] : [dy, 0], ...timingOpts }));\n` +
      `    }\n` +
      `    if (rootRef.current) anims.push(animate(rootRef.current, { translateX: rootCurrent.x, translateY: rootCurrent.y, rotate: rootCurrent.rotate, scale: rootCurrent.scale, ...timingOpts }));\n` +
      (animeLayerCalls ? `${animeLayerCalls}\n` : '') +
      `    return () => { for (const a of anims) a.cancel(); };\n` +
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
      (needsCssLayerTransition || needsCssPathTransition || needsCssOpacityTransition
        ? `  const cssChannel = (id${ts ? ': string' : ''}, channel${ts ? ": 'motion' | 'opacity'" : ''}) => {\n` +
          `    const spec = (txState.directionSign === -1 ? txState.config.layerTiming?.reverse : txState.config.layerTiming?.forward)?.[id]?.[channel];\n` +
          `    return spec ? toCssTransition(spec, spec.delayMs ?? 0, reduceMotion) : css;\n` +
          `  };\n` +
          `  const cssPropertiesTransition = (properties${ts ? ': string[]' : ''}, timing${ts ? ': typeof css' : ''}) => timing.durationMs || timing.delayMs ? properties.map(prop => prop + ' ' + timing.durationMs + 'ms ' + timing.timing + ' ' + timing.delayMs + 'ms').join(', ') : 'none';\n`
        : '') +
      (needsCssLayerTransition
        ? `  const cssLayerTransition = (id${ts ? ': string' : ''}) => [cssPropertiesTransition(['transform', 'width', 'height', 'margin', 'background-color', 'border-color', 'border-width', 'border-radius'], cssChannel(id, 'motion')), cssPropertiesTransition(['opacity'], cssChannel(id, 'opacity'))].filter(part => part !== 'none').join(', ') || 'none';\n`
        : '') +
      (needsCssPathTransition
        ? `  const cssPathTransition = (id${ts ? ': string' : ''}) => cssPropertiesTransition(['fill', 'stroke', 'stroke-width'], cssChannel(id, 'motion'));\n`
        : '') +
      (needsCssOpacityTransition
        ? `  const cssOpacityTransition = (id${ts ? ': string' : ''}) => cssPropertiesTransition(['opacity'], cssChannel(id, 'motion'));\n`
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
    (withCorners || withEffects || withGlyph || needsCssStrokeTrim || hasNativePaint || hasTextMotion
      ? `  const layerCssTiming = (id${ts ? ': string' : ''}) => {\n` +
        `    const config = txState.config;\n` +
        `    const layer = (txState.directionSign === -1 ? config.layerTiming?.reverse : config.layerTiming?.forward)?.[id]?.motion;\n` +
        `    const timing = toCssTransition(layer ?? config, layer?.delayMs ?? txState.delayMs, reduceMotion${engine === 'framer-motion' ? " || config.animation !== 'smart-animate'" : ''});\n` +
        `    if (timing.durationMs || timing.delayMs) return timing.durationMs + 'ms ' + timing.timing + ' ' + timing.delayMs + 'ms';\n` +
        `  };\n`
      : '') +
    (hasTextMotion
      ? `  const textTransition = (id${ts ? ': string' : ''}) => {\n` +
        `    const timing = txState.config.animation === 'smart-animate' && layerCssTiming(id);\n` +
        `    return timing ? ${JSON.stringify(textTransitionProperties)}.map(p => p+' '+timing).join(', ') : 'none';\n  };\n`
      : '') +
    layerParts.map(p => p.textTiming).join('') +
    (needsCssStrokeTrim
      ? `  const trimCssTransition = (id${ts ? ': string' : ''}) => {\n` +
        `    const value = layerCssTiming(id);\n` +
        `    return value ? ${JSON.stringify(trimTransitionProperties)}.map(property => property + ' ' + value).join(', ') : 'none';\n` +
        `  };\n`
      : '') +
    (hasNativePaint && engine === 'animejs'
      ? `  const paintAnimeTiming = (id${ts ? ': string' : ''}) => {\n` +
        `    const config = txState.config;\n` +
        `    const spec = (txState.directionSign === -1 ? config.layerTiming?.reverse : config.layerTiming?.forward)?.[id]?.motion;\n` +
        `    const ease = toAnimeEase(spec ?? config);\n` +
        `    const immediate = reduceMotion || config.animation === 'instant';\n` +
        `    return { ease: immediate ? 'linear' : ease, delay: immediate ? 0 : spec?.delayMs ?? txState.delayMs, duration: immediate ? 0 : typeof ease === 'function' ? Math.max(10, (spec ?? config).durationMs) : ease.duration };\n` +
        `  };\n`
      : '') +
    `${engineRuntimeSection}\n` +
    `${buttonStyleDecl}\n\n` +
    `  return (\n` +
    `    <button\n` +
    `      id={instanceId}\n` +
    `      type="button"\n` +
    `      className={className}\n` +
    `      aria-pressed={isSelected}\n` +
    `      aria-label={${JSON.stringify(project.fileName || componentName)}}\n` +
    `      {...handlers}\n` +
    `      style={buttonStyle}\n` +
    `    >\n` +
    (textProbes.length ? `      <span aria-hidden="true" style={{ position: 'fixed', inset: 0, visibility: 'hidden', pointerEvents: 'none', contain: 'strict' }}>\n${textProbes.join('\n')}\n      </span>\n` : '') +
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
    buildMotionHelpers(engine, ts, withCorners || withEffects || withGlyph || needsCssStrokeTrim || hasNativePaint || hasTextMotion) +
    (withCorners ? cornerSource.split('// BEGIN EXPORT')[1].split('// END EXPORT')[0]
      .replace('export function', 'function').replace(/\/\*ts\*\/([\s\S]*?)\/\*end\*\//g, ts ? '$1' : '') : '') +
    (withGlyph ? glyphSource.split('// BEGIN EXPORT')[1].split('// END EXPORT')[0]
      .replace('export function', 'function').replace(/\/\*ts\*\/([\s\S]*?)\/\*end\*\//g, ts ? '$1' : '') : '') +
    (withEffects ? effectSource.split('// BEGIN EXPORT')[1].split('// END EXPORT')[0]
      .replace('export function', 'function').replace(/\/\*ts\*\/([\s\S]*?)\/\*end\*\//g, ts ? '$1' : '') : '') +
    (hasNativePaint ? buildNativePaintRenderer(ts, decorated, hasArtworkPaint, hasGeometryPaint) : '') +
    (textProbes.length ? `
${nativeTextObserverSource.split('// BEGIN EXPORT')[1].split('// END EXPORT')[0].replace('export function', 'function')
    .replace(/\/\*ts\*\/([\s\S]*?)\/\*end\*\//g, ts ? '$1' : '')}
function useNativeTextFrame() {
  const ref = useRef${ts ? '<HTMLSpanElement | null>' : ''}(null);
  const [metrics, setMetrics] = useState${ts ? '<{ width: number; height: number } | null>' : ''}(null);
  useLayoutEffect(() => {
    const sample = ref.current;
    if (!sample) return;
    return observeNativeTextFrame(sample, size =>
      setMetrics(previous => previous?.width === size.width && previous?.height === size.height ? previous : size));
  }, []);
  return [ref, metrics]${ts ? ' as const' : ''};
}
function fitNativeTextFrame(frame${ts ? ': GroupLayerFrame' : ''}, metrics${ts ? ': { width: number; height: number } | null' : ''}, autoWidth${ts ? ': boolean' : ''}) {
  if (!metrics) return frame;
  const width = autoWidth ? metrics.width : frame.width;
  return { ...frame, width, height: metrics.height, marginLeft: -width / 2, marginTop: -metrics.height / 2 };
}
` : '') +
    '\n\n';

  const textTypes = ts && hasTextMotion ? 'type TextSpan = { key: string; style: cssProperties & Record<string, unknown> };\ntype TextFrame = TextSpan & { runs: TextSpan[] };\n' : '';
  const code = imports + textTypes + tsFrameTypes + propsType + motionPreamble + buildPlaybackHook(ts) + body;
  performance.measure(`cac:compile:${engine}:${format}`, { start: started, end: performance.now() });
  return {
    componentName,
    fileName,
    code,
    fontStylesheets,
    textWarnings,
    localFonts,
  };
}

export function generateSvgLayerModule(
  layers: LayerBase[],
  format: 'tsx' | 'jsx',
  states: ComponentState[] = [],
): string {
  const used = new Set<string>();
  let hasArtworkPaint = false;
  const baseIdx = states.length > 0 ? interactionStates(states).base : 0;
  const bodies = layers.flatMap(layer => {
    if (layer.kind !== 'icon' || !layer.graphic) return [];
    const { graphic } = layer;
    const base = sanitizeIdentifier(layer.name, 'Icon');
    let name = base;
    for (let suffix = 2; used.has(name); suffix++) name = base + suffix;
    used.add(name);
    const vb = viewBoxSize(graphic.viewBox);
    const hasStates = states.length > 0;
    const appearance = resolveSvgAppearance(layer, states, baseIdx);
    const lookups = buildSlotLookupMaps(appearance.slots, appearance.slotOverrides);
    const artwork = appearance.mode === 'override' ? artworkPaintFrames(layer, states) : null;
    const paintFrames = artwork?.frames[baseIdx]?.filter(frame => frame.opacity > 0);
    const fallbackStroke =
      appearance.svgStrokeWidth > 0 && appearance.strokePaint.kind !== 'none'
        ? appearance.strokeCss
        : 'none';
    let inner = graphic.nodes?.length
      ? serializeSvgNodesToJsx(graphic.nodes, 6, {
          prefix: 'svgPrefix',
          appearance,
          lookups,
          cssPropertiesType: format === 'tsx' ? 'cssProperties' : undefined,
        })
      : graphic.paths
          .map(d =>
            hasStates
              ? `      <path d={${JSON.stringify(d)}} fill={${JSON.stringify(appearance.fillCss)}} stroke={${JSON.stringify(fallbackStroke)}} strokeWidth={${appearance.svgStrokeWidth}} strokeLinecap={${JSON.stringify(appearance.strokeLinecap)}} strokeLinejoin={${JSON.stringify(appearance.strokeLinejoin)}} />`
              : `      <path d={${JSON.stringify(d)}} fill="currentColor" />`,
          )
          .join('\n');
    if (graphic.nodes?.length && artwork) {
      const options: SerializeSvgJsxOptions = { prefix: 'svgPrefix', cssPropertiesType: format === 'tsx' ? 'cssProperties' : undefined };
      if (artwork.plan.targets.size && paintFrames?.length) {
        hasArtworkPaint = true;
        inner = [serializeSvgNodesToJsx(graphic.nodes, 6, { ...options, nodeFilter: 'defs-only', keepDefinitionGroups: true }),
          `      <ArtworkPaintLayers id={svgPrefix + 'artwork'} frames={${JSON.stringify(paintFrames)}} transforms={${JSON.stringify(artwork.plan.transforms)}}`,
          '        render={(paintId, paintFrame, paintTiming) => <>',
          serializeSvgNodesToJsx(graphic.nodes, 10, { ...options, nodeFilter: 'visual-only', artworkTargets: artwork.plan.targets }),
          '        </>} />',
        ].filter(Boolean).join('\n');
      } else {
        inner = serializeSvgNodesToJsx(graphic.nodes, 6, options);
      }
    }
    const signature = format === 'tsx' ? 'props: svgProps<SVGSVGElement>' : 'props';
    return [
      `export function ${name}(${signature}) {`,
      ...(inner.includes(' + svgPrefix + ') || inner.includes('id={svgPrefix +') ? ["  const svgPrefix = useId() + '-';"] : []),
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
  if (format === 'tsx') {
    const needsCssProps = bodies.some(b => b.includes(' as cssProperties'));
    imports.push(
      needsCssProps
        ? "import type { CSSProperties as cssProperties, SVGProps as svgProps } from 'react';"
        : "import type { SVGProps as svgProps } from 'react';",
    );
  }
  if (hasArtworkPaint) imports.push(`import { Fragment, useId, useLayoutEffect, useRef${format === 'tsx' ? ', type ReactNode, type ElementType' : ''} } from 'react';`);
  else if (bodies.some(body => body.includes('const svgPrefix = useId()'))) imports.push("import { useId } from 'react';");
  return [...imports, hasArtworkPaint ? buildNativePaintRenderer(format === 'tsx', false, true, false) : '', ...bodies].join('\n\n').trim() + '\n';
}
