import { nativeGradientFrame, type NativePaintTrack } from './nativePaint';
import { isSvgDefTag, parseInlineStyleString, resolveSvgAppearance, SVG_SHAPE_TAGS, type ResolvedSvgAppearance } from './svgPaint';
import { identitySvgMatrix, multiplySvgMatrices, svgTransformMatrix, type SvgMatrix } from './svgDecompositionTransform';
import { collectReferencedIds } from './svgToReact';
import { clamp, resolveLayerProps, type ComponentState, type LayerBase, type SvgGraphic, type SvgNode, type VectorPaint } from './types';

type ArtworkPaintPlan = {
  box: [number, number, number, number] | null;
  targets: Map<string, number>;
  transforms: string[];
  limited: boolean;
};

const plans = new WeakMap<SvgGraphic, ArtworkPaintPlan>();

export function artworkPaintPlan(graphic: SvgGraphic): ArtworkPaintPlan {
  const existing = plans.get(graphic);
  if (existing) return existing;
  const values = graphic.viewBox.trim().split(/[\s,]+/).map(Number);
  const box = values.length === 4 && values.every(Number.isFinite) && values[2] > 0 && values[3] > 0
    ? values as NonNullable<ArtworkPaintPlan['box']> : null;
  const plan: ArtworkPaintPlan = { box, targets: new Map(), transforms: [], limited: !box };
  plans.set(graphic, plan);
  const refs = collectReferencedIds(graphic.nodes ?? []);
  const transformIndices = new Map<string, number>();
  let sharedVisuals = false;
  function visit(nodes: SvgNode[], parent: SvgMatrix | null, prefix: string) {
    nodes.forEach((node, index) => {
      if (node.tag === 'style') sharedVisuals = true;
      if (isSvgDefTag(node.tag)) {
        if (node.children.length) visitDefinitions(node.children);
        return;
      }
      if (node.attrs.id && refs.has(node.attrs.id)) sharedVisuals = true;
      const path = prefix + index;
      const inline = node.attrs.style ? parseInlineStyleString(node.attrs.style) : {};
      const customOrigin = ['transformOrigin', 'transformBox'].some(key => key in inline || key in node.attrs);
      const transform = !customOrigin && !Object.hasOwn(inline, 'transform') && svgTransformMatrix(node.attrs.transform);
      const matrix = parent && transform ? multiplySvgMatrices(parent, transform) : null;
      if (SVG_SHAPE_TAGS.has(node.tag)) {
        const determinant = matrix ? matrix[0] * matrix[3] - matrix[1] * matrix[2] : 0;
        if (!box || !matrix || !Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
          plan.limited = true;
        } else {
          const [a, b, c, d, x, y] = matrix;
          const inverse = [d, -b, -c, a, c*y - d*x, b*x - a*y].map(value => value / determinant);
          const key = inverse.every((value, i) => value === identitySvgMatrix[i]) ? '' : `matrix(${inverse.join(' ')})`;
          let target = transformIndices.get(key);
          if (target === undefined) {
            target = plan.transforms.push(key) - 1;
            transformIndices.set(key, target);
          }
          plan.targets.set(path, target);
        }
      } else if (['use', 'image', 'text', 'textPath', 'tspan', 'switch'].includes(node.tag)) {
        plan.limited = true;
      }
      visit(node.children, matrix, path + '.');
    });
  }
  function visitDefinitions(nodes: SvgNode[]) {
    for (const node of nodes) {
      if (node.tag === 'style') sharedVisuals = true;
      visitDefinitions(node.children);
    }
  }
  visit(graphic.nodes ?? [], identitySvgMatrix, '');
  if (sharedVisuals) {
    plan.targets.clear();
    plan.transforms.length = 0;
    plan.limited = true;
  }
  return plan;
}

export type ArtworkPaintFrame = {
  key: string;
  opacity: number;
  fill: NativePaintTrack;
  stroke: NativePaintTrack;
  strokeWidth: number;
  strokeLinecap: ResolvedSvgAppearance['strokeLinecap'];
  strokeLinejoin: ResolvedSvgAppearance['strokeLinejoin'];
};

export function artworkPaintFrames(layer: LayerBase, states: ComponentState[], appearances?: ResolvedSvgAppearance[]) {
  const graphic = layer.graphic;
  if (!graphic?.nodes?.length || !states.some(state => {
    const props = state.layers[layer.id];
    return props?.fillPaint?.kind === 'gradient' || props?.strokePaint?.kind === 'gradient';
  })) return null;
  const plan = artworkPaintPlan(graphic);
  const apps = appearances ?? states.map((_, index) => resolveSvgAppearance(layer, states, index));
  if (!apps.some(app => app.mode === 'override' &&
    [app.fillPaint, app.strokePaint].some(paint => paint.kind === 'gradient' && paint.definition))) return null;

  const variants = new Map<string, ArtworkPaintFrame>();
  const frames = apps.map(app => {
    if (app.mode === 'preserve') return null;
    function track(paint: VectorPaint, channel: 'fill' | 'stroke'): NativePaintTrack {
      if (paint.kind === 'gradient' && paint.definition && plan.box) {
        const gradient = nativeGradientFrame(paint.definition, ...plan.box);
        return { key: gradient.kind + '-' + gradient.stops.length, channel, gradient, opacity: clamp(paint.opacity, 0, 1) };
      }
      return paint.kind === 'solid'
        ? { key: 'solid', channel, color: paint.color, opacity: clamp(paint.opacity, 0, 1) }
        : { key: 'none', channel, color: 'none', opacity: 1 };
    }
    const fill = track(app.fillPaint, 'fill');
    const stroke = track(app.strokePaint, 'stroke');
    const key = fill.key + '-' + stroke.key;
    const frame: ArtworkPaintFrame = {
      key, opacity: 1, fill, stroke, strokeWidth: app.svgStrokeWidth,
      strokeLinecap: app.strokeLinecap, strokeLinejoin: app.strokeLinejoin,
    };
    if (!variants.has(key)) variants.set(key, frame);
    return frame;
  });
  return {
    plan,
    frames: frames.map(frame => frame ? Array.from(variants.values(), variant =>
      variant.key === frame.key ? frame : { ...variant, opacity: 0 }) : null),
  };
}

export const artworkPaintAttrs = ['fill', 'fillOpacity', 'stroke', 'strokeOpacity', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin'];

export function artworkGradientOverlay(layer: LayerBase, states: ComponentState[], stateIndex: number) {
  const graphic = layer.graphic;
  if (!graphic?.nodes?.length || resolveSvgAppearance(layer, states, stateIndex).mode !== 'override') return null;
  const plan = artworkPaintPlan(graphic);
  if (!plan.box || !plan.targets.size) return null;
  const [, , unitsWidth, unitsHeight] = plan.box;
  const props = resolveLayerProps(states, stateIndex, layer.id);
  const aspect = (graphic.preserveAspectRatio ?? 'xMidYMid meet').trim().replace(/^defer\s+/, '');
  const align = /^(none|x(Min|Mid|Max)Y(Min|Mid|Max))(?:\s+(meet|slice))?$/.exec(aspect);
  if (!align || props.width <= 0 || props.height <= 0) return null;
  const sx = props.width / unitsWidth, sy = props.height / unitsHeight;
  const scale = align[4] === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
  const width = align[1] === 'none' ? props.width : unitsWidth * scale;
  const height = align[1] === 'none' ? props.height : unitsHeight * scale;
  const offset = (alignment: string) => alignment === 'Min' ? -0.5 : alignment === 'Max' ? 0.5 : 0;
  return { props, width, height, unitsWidth, unitsHeight,
    offsetX: (props.width - width) * offset(align[2]), offsetY: -(props.height - height) * offset(align[3]) };
}
