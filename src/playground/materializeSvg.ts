import { projectInteractions } from './interactionGraph';
import { analyzeSvgDecomposition, type SvgDecompositionNode } from './svgDecomposition';
import { materializeSvgPaint, svgOpacity } from './svgDecompositionPaint';
import { svgNumber, svgTransform, svgViewport } from './svgDecompositionTransform';
import { normalizeHierarchy } from './hierarchy';
import { buildSlotLookupMaps, extractSvgPaintSlots, isSvgDefTag, parseInlineStyleString,
  resolveNodePaintDirectives, resolveSvgAppearance, type ResolvedSvgAppearance } from './svgPaint';
import { collectReferencedIds } from './svgToReact';
import { applySrtToPoint, composeSrt, getCombinedBoundingBoxInParentSpace, IDENTITY_SRT } from './transforms';
import { getBaseState, resolveLayerProps, type ComponentProject, type LayerBase, type LayerProps, type SvgGraphic, type SvgNode } from './types';
import { rekeyVectorGeometry } from './vectorPath';

export type SvgConversionSummary = { paths: number; preserved: number; limitations: string[] } | { blocked: string };
type SvgConversion = (Extract<SvgConversionSummary, { paths: number }> & { project: ComponentProject })
  | Extract<SvgConversionSummary, { blocked: string }>;

const inheritedKeys = ['fill', 'fillOpacity', 'fillRule', 'stroke', 'strokeOpacity', 'strokeWidth',
  'strokeLinecap', 'strokeLinejoin', 'color'];
const commonKeys = new Set(['id', 'transform', 'opacity', ...inheritedKeys]);
const geometryKeys = new Set(['d', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'x2', 'y1', 'y2', 'points']);
const descriptive = new Set(['title', 'desc', '#text']);
function presentation(attrs: SvgNode['attrs'], inherited: SvgNode['attrs'] = {}) {
  const values = { ...inherited };
  for (const key of inheritedKeys) {
    if (attrs[key] !== undefined && attrs[key] !== 'inherit') values[key] = attrs[key];
  }
  return values;
}

function svgAttrs(node: SvgNode) {
  const { style, ...attrs } = node.attrs;
  return { ...attrs, ...Object.fromEntries(Object.entries(parseInlineStyleString(style ?? '')).map(([k, v]) => [k, String(v)])) };
}

function freezeSvgPaint(nodes: SvgNode[], appearance: ResolvedSvgAppearance) {
  if (appearance.mode === 'preserve' && !appearance.hasActiveSlotOverrides) return nodes;
  const lookups = buildSlotLookupMaps(appearance.slots, appearance.slotOverrides);
  const walk = (node: SvgNode, path: string): SvgNode => {
    if (appearance.mode === 'override' && isSvgDefTag(node.tag)) return node;
    const directives = resolveNodePaintDirectives(node, path, appearance, lookups);
    const attrs = { ...node.attrs };
    for (const key of directives.stripAttrKeys) delete attrs[key];
    if (attrs.style && directives.stripStyleKeys.size) {
      attrs.style = Object.entries(parseInlineStyleString(attrs.style, directives.stripStyleKeys))
        .map(([key, value]) => key.replace(/[A-Z]/g, char => '-' + char.toLowerCase()) + ':' + value).join(';');
      if (!attrs.style) delete attrs.style;
    }
    for (const [key, value] of Object.entries(directives.applyAttrs)) attrs[key] = String(value);
    return { ...node, attrs, children: node.children.map((child, index) => walk(child, path + '.' + index)) };
  };
  return nodes.map((node, index) => walk(node, String(index)));
}

function indexSource(nodes: SvgNode[]) {
  const ids = new Map<string, { node: SvgNode; path: number[]; definition: boolean }>();
  const defs: { retained: SvgNode; path: string }[] = [];
  const uses: { path: number[]; refs: Set<string>; definition: boolean }[] = [];
  let style = false, duplicate = false;
  function walk(node: SvgNode, path: number[], inherited: SvgNode['attrs'], inDefs = false) {
    const definition = inDefs || isSvgDefTag(node.tag);
    style ||= node.tag === 'style';
    if (node.attrs.id) {
      duplicate ||= ids.has(node.attrs.id);
      ids.set(node.attrs.id, { node, path, definition });
    }
    if (definition && !inDefs) {
      // Carry inherited presentation into the retained definition context.
      defs.push({ path: path.join('.'),
        retained: Object.keys(inherited).length ? { tag: 'g', attrs: inherited, children: [node] } : node });
    }
    const refs = collectReferencedIds([], Object.fromEntries(Object.entries(node.attrs)
      .filter(([key, value]) => key === 'href' || key === 'xlinkHref' || /url\(/i.test(value))));
    if (refs.size) uses.push({ path, refs, definition });
    const attrs = presentation(svgAttrs(node), inherited);
    node.children.forEach((child, index) => walk(child, [...path, index], attrs, definition));
  }
  nodes.forEach((node, index) => walk(node, [index], {}));
  const shared = new Set<string>();
  let global = false;
  for (const use of uses) {
    for (const ref of use.refs) {
      const target = ids.get(ref);
      if (!target || target.definition) continue;
      if (use.definition) {
        global = true;
        continue;
      }
      const common = [];
      for (let i = 0; i < Math.min(use.path.length, target.path.length) && use.path[i] === target.path[i]; i++) {
        common.push(use.path[i]);
      }
      if (common.length) shared.add(common.join('.'));
      else global = true;
    }
  }
  return { defs, definitions: new Map([...ids].filter(([, value]) => value.definition).map(([id, value]) => [id, value.node])),
    shared, global, style, duplicate };
}

function referencedDefinitions(container: SvgNode, source: ReturnType<typeof indexSource>, nodePath: string) {
  const required = collectReferencedIds([container]);
  for (const id of required) {
    const definition = source.definitions.get(id);
    if (definition) for (const dependency of collectReferencedIds([definition])) required.add(dependency);
  }
  function trim(node: SvgNode): SvgNode[] {
    if (node.attrs.id && required.has(node.attrs.id)) return [node];
    const children = node.children.flatMap(trim);
    return children.length ? [{ ...node, children }] : [];
  }
  return source.defs.filter(def => !def.path.startsWith(nodePath + '.')).flatMap(def => trim(def.retained));
}

function planSvgConversion(project: ComponentProject, layer: LayerBase & { graphic: SvgGraphic }): SvgConversion {
  const { graphic } = layer;
  const props = project.states.map((_, index) => resolveLayerProps(project.states, index, layer.id));
  const viewports = props.map(props => svgViewport(graphic, props.width, props.height));
  if (viewports.some(viewport => !viewport)) return { blocked: 'This SVG uses an invalid or non-uniform viewport.' };
  const boxes = viewports as NonNullable<(typeof viewports)[number]>[];
  const varyingSize = props.some(value => value.width !== props[0].width || value.height !== props[0].height);
  if (varyingSize && new Set(boxes.map(box => box.fit).filter(fit => fit !== 'both')).size > 1) {
    return { blocked: 'The SVG changes its viewport fitting axis across states.' };
  }
  if (varyingSize && project.states.some(state => state.interactions?.some(interaction =>
    interaction.transition.layerTiming?.[layer.id]?.stagger))) {
    return { blocked: 'The SVG has both a changing viewport and layer stagger. Conversion would change playback timing.' };
  }
  const appearances = project.states.map((_, index) => resolveSvgAppearance(layer, project.states, index));
  if (appearances.some(appearance => appearance.mode === 'override' &&
    [appearance.fillPaint, appearance.strokePaint].some(paint => paint.kind === 'gradient' && paint.definition))) {
    return { blocked: 'This SVG uses a whole-artwork gradient override. Keep the SVG together to preserve the shared gradient across paths.' };
  }
  const trees = appearances.map(appearance => freezeSvgPaint(graphic.nodes!, appearance));
  const nodes = trees[0];
  if (appearances.some(appearance => appearance.hasMixedModesAcrossStates) ||
      trees.some(tree => JSON.stringify(tree) !== JSON.stringify(nodes))) {
    return { blocked: 'The SVG changes paint mode or appearance across states. Conversion would lose those paint transitions.' };
  }
  const source = indexSource(nodes);
  if (source.style || source.global || source.duplicate) {
    return { blocked: source.style ? 'An SVG stylesheet can affect the whole asset. Keep it together to preserve its appearance.'
      : 'Shared SVG references or repeated source IDs require keeping this artwork together.' };
  }
  const analyzed = analyzeSvgDecomposition({ ...graphic, nodes });
  // Fall back in the original SVG user coordinate system, independent of each state’s viewport fit.
  const fallbackBox = svgViewport({ ...graphic, preserveAspectRatio: 'none' },
    Number(graphic.viewBox.trim().split(/[\s,]+/)[2]), Number(graphic.viewBox.trim().split(/[\s,]+/)[3]))!;
  const taken = new Set([...project.layers.map(layer => layer.id), ...project.states.flatMap(state => [
    ...Object.keys(state.layers),
    ...(state.interactions ?? []).flatMap(interaction => Object.keys(interaction.transition.layerTiming ?? {})),
  ])]);
  const generated: LayerBase[] = [];
  const local: Record<string, Partial<LayerProps>> = {};
  const limitations = new Set<string>();
  let paths = 0, preserved = 0, nextId = 0;
  const idFor = () => {
    let id: string;
    do id = layer.id + '-svg-' + ++nextId; while (taken.has(id));
    taken.add(id);
    return id;
  };
  const baseIndex = project.states.indexOf(getBaseState(project.states));

  function visit(entry: SvgDecompositionNode, parentId: string, nodePath: string, inherited: SvgNode['attrs']): string[] {
    const node = entry.source;
    if (isSvgDefTag(node.tag) || descriptive.has(node.tag)) return [];
    const attrs = svgAttrs(node);
    const paintAttrs = presentation(attrs, inherited);
    const svgId = attrs.id;
    const name = svgId || node.children.find(child => child.tag === 'title')?.text || node.tag;
    const id = idFor();
    const fields = { id, parentId, name, visible: true, ...(svgId ? { sourceSvgId: svgId } : {}) };
    const transform = svgTransform(attrs.transform);
    const opacity = svgOpacity(attrs.opacity);
    let reason = source.shared.has(nodePath) ? 'Shared references' : !transform ? 'Unsupported transform'
      : !Number.isFinite(opacity) ? 'Unsupported opacity'
      : entry.kind === 'preserve' && entry.reason === 'unsupported-geometry' ? 'Unsupported SVG geometry'
      : Object.keys(attrs).some(key => !commonKeys.has(key) && !(entry.kind === 'native-geometry' && geometryKeys.has(key)))
        ? 'SVG presentation or effects' : undefined;

    if (!reason && transform && entry.kind === 'group') {
      const children = entry.children.flatMap((child, i) => visit(child, id, nodePath + '.' + i, paintAttrs));
      if (!children.length) return [];
      if (graphic.rootPresentation && nodePath === '0' && Object.keys(attrs).every(key => inheritedKeys.includes(key))) {
        for (const child of generated) if (child.parentId === id) child.parentId = parentId;
        return children;
      }
      const bounds = getCombinedBoundingBoxInParentSpace(generated,
        [{ id: 'svg-local', name: 'SVG', isBase: true, root: {}, layers: local }], 0, children);
      const center = { x: bounds?.centerX ?? 0, y: bounds?.centerY ?? 0 };
      for (const child of children) {
        local[child] = { ...local[child], x: (local[child].x ?? 0) - center.x, y: (local[child].y ?? 0) - center.y };
      }
      generated.push({ ...fields, kind: 'group', childrenIds: children });
      local[id] = { ...transform, ...applySrtToPoint(transform, center),
        width: Math.max(1, bounds?.width ?? 1), height: Math.max(1, bounds?.height ?? 1), opacity };
      return [id];
    }

    if (!reason && transform && entry.kind === 'native-geometry') {
      const { geometry, center } = entry;
      const fill = node.tag === 'line' ? { kind: 'none' as const } : materializeSvgPaint(paintAttrs.fill ?? '#000000',
        svgOpacity(paintAttrs.fillOpacity), source.definitions, geometry, center, paintAttrs.color);
      const stroke = materializeSvgPaint(paintAttrs.stroke ?? 'none', svgOpacity(paintAttrs.strokeOpacity),
        source.definitions, geometry, center, paintAttrs.color);
      const strokeWidth = svgNumber(paintAttrs.strokeWidth, 1);
      const cap = paintAttrs.strokeLinecap ?? 'butt', join = paintAttrs.strokeLinejoin ?? 'miter';
      if (!fill || !stroke) reason = 'Unsupported SVG paint';
      else if (strokeWidth < 0 || !Number.isFinite(strokeWidth) ||
        (cap !== 'butt' && cap !== 'round' && cap !== 'square') ||
        (join !== 'miter' && join !== 'round' && join !== 'bevel')) reason = 'Unsupported stroke presentation';
      else if (Object.keys(attrs).some(key => geometryKeys.has(key) && attrs[key] !== node.attrs[key])) {
        reason = 'Geometry defined by SVG styles';
      }
      else if (fill.kind !== 'none' && geometry.subpaths.some(path => !path.closed)) reason = 'SVG fill on an open contour';
      else {
        paths++;
        generated.push({ ...fields, kind: 'path', geometry: rekeyVectorGeometry({
          ...geometry, fillRule: paintAttrs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero',
        }, id) });
        local[id] = { ...transform, ...applySrtToPoint(transform, center), width: geometry.width, height: geometry.height,
          opacity, fillPaint: fill, fill: fill.kind === 'solid' ? fill.color : 'none', fillOpacity: fill.kind === 'none' ? 1 : fill.opacity,
          strokePaint: stroke, stroke: stroke.kind === 'solid' ? stroke.color : 'none', strokeOpacity: stroke.kind === 'none' ? 1 : stroke.opacity,
          strokeWidth: stroke.kind === 'none' ? 0 : strokeWidth, strokeLinecap: cap, strokeLinejoin: join };
        return [id];
      }
    }

    reason ??= 'Unsupported SVG element';
    preserved++;
    limitations.add(reason);
    const container: SvgNode = { tag: 'g', attrs: inherited, children: [node] };
    const fallbackNodes = [container, ...referencedDefinitions(container, source, nodePath)];
    generated.push({ ...fields, kind: 'icon', graphic: {
      name, style: 'outlined', filled: false, sourceKind: 'svg', paths: [], nodes: fallbackNodes,
      viewBox: fallbackBox.viewBox, preserveColors: true, preservedReason: reason,
      paintSlots: extractSvgPaintSlots(fallbackNodes),
    } });
    local[id] = { ...fallbackBox.center, width: fallbackBox.width, height: fallbackBox.height, svgEditMode: 'preserve' };
    return [id];
  }

  const top = analyzed.flatMap((entry, index) => visit(entry, layer.id, String(index), {}));
  if (!paths) return { blocked: limitations.size
    ? 'No geometry can be converted safely. ' + [...limitations].join(', ') + '.'
    : 'This SVG contains no editable geometry.' };
  const replacement: LayerBase = {
    id: layer.id, name: layer.name, parentId: layer.parentId, visible: layer.visible, kind: 'group', childrenIds: top,
  };
  const layers = normalizeHierarchy(project.layers.flatMap(item => item.id === layer.id ? [replacement, ...generated] : [item]));
  const states = project.states.map((state, index) => {
    const placements = Object.fromEntries(top.map(id => [id, composeSrt(boxes[index].transform, { ...IDENTITY_SRT, ...local[id] })]));
    const nextLayers = { ...state.layers };
    if (index === baseIndex) {
      for (const item of generated) nextLayers[item.id] = { ...local[item.id], ...placements[item.id] };
    } else if (varyingSize) {
      Object.assign(nextLayers, placements);
    }
    const interactions = !varyingSize ? state.interactions : state.interactions?.map(interaction => {
      const timing = interaction.transition.layerTiming?.[layer.id];
      if (!timing) return interaction;
      const { opacity: _opacity, stagger: _stagger, ...motion } = timing;
      return { ...interaction, transition: { ...interaction.transition, layerTiming: {
        ...interaction.transition.layerTiming,
        ...Object.fromEntries(top.map(id => [id, motion])),
      } } };
    });
    return { ...state, layers: nextLayers, interactions };
  });
  return { project: { ...project, schemaVersion: 2, layers, states }, paths, preserved, limitations: [...limitations] };
}

export function materializeSvg(project: ComponentProject, id: string): SvgConversion {
  const layer = project.layers.find(layer => layer.id === id);
  if (!project.states.length || layer?.kind !== 'icon' || layer.graphic?.sourceKind !== 'svg' ||
      !layer.graphic.nodes?.length || layer.graphic.preservedReason) {
    return { blocked: 'Select an imported SVG with source geometry.' };
  }
  const result = planSvgConversion({ ...project, states: projectInteractions(project) }, { ...layer, graphic: layer.graphic });
  const graph = project.interactionGraph;
  if (!graph || !('project' in result)) return result;
  const timings = new Map(result.project.states.flatMap(s => (s.interactions ?? []).map(r => [r.id, r.transition] as const)));
  return { ...result, project: {
    ...result.project, schemaVersion: 3,
    states: result.project.states.map(({ interactions: _, ...state }) => state),
    interactionGraph: { ...graph, connections: graph.connections.map(c => ({ ...c, transition: timings.get(c.id) ?? c.transition })) },
  } };
}
