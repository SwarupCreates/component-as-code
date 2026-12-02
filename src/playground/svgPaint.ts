import { graphicStroke } from './composition';
import {
  clamp,
  colorWithOpacity,
  getBaseState,
  isImportedSvgGraphic,
  normalizeHex,
  resolveLayerFillPaint,
  resolveLayerProps,
  resolveLayerStrokePaint,
  vectorPaintToCss,
  type ComponentState,
  type LayerBase,
  type LayerProps,
  type StrokeLinecap,
  type StrokeLinejoin,
  type SvgEditMode,
  type SvgGraphic,
  type SvgNode,
  type SvgPaintOverride,
  type SvgPaintSlot,
  type VectorPaint,
} from './types';

export const SVG_SHAPE_TAGS = new Set([
  'path',
  'circle',
  'rect',
  'ellipse',
  'polygon',
  'polyline',
  'line',
]);

const NON_VISUAL_CONTAINER_TAGS = new Set([
  'defs',
  'clipPath',
  'clippath',
  'mask',
  'pattern',
  'marker',
  'filter',
  'symbol',
  'style',
  'linearGradient',
  'lineargradient',
  'radialGradient',
  'radialgradient',
]);

const DEF_NODE_TAGS = new Set([
  'defs',
  'linearGradient',
  'lineargradient',
  'radialGradient',
  'radialgradient',
  'clipPath',
  'clippath',
  'mask',
  'pattern',
  'filter',
  'marker',
  'symbol',
  'style',
]);

const CSS_NAMED_COLORS: Record<string, string> = {
  aliceblue: '#f0f8ff',
  antiquewhite: '#faebd7',
  aqua: '#00ffff',
  aquamarine: '#7fffd4',
  azure: '#f0ffff',
  beige: '#f5f5dc',
  bisque: '#ffe4c4',
  black: '#000000',
  blanchedalmond: '#ffebcd',
  blue: '#0000ff',
  blueviolet: '#8a2be2',
  brown: '#a52a2a',
  burlywood: '#deb887',
  cadetblue: '#5f9ea0',
  chartreuse: '#7fff00',
  chocolate: '#d2691e',
  coral: '#ff7f50',
  cornflowerblue: '#6495ed',
  cornsilk: '#fff8dc',
  crimson: '#dc143c',
  cyan: '#00ffff',
  darkblue: '#00008b',
  darkcyan: '#008b8b',
  darkgoldenrod: '#b8860b',
  darkgray: '#a9a9a9',
  darkgreen: '#006400',
  darkgrey: '#a9a9a9',
  darkkhaki: '#bdb76b',
  darkmagenta: '#8b008b',
  darkolivegreen: '#556b2f',
  darkorange: '#ff8c00',
  darkorchid: '#9932cc',
  darkred: '#8b0000',
  darksalmon: '#e9967a',
  darkseagreen: '#8fbc8f',
  darkslateblue: '#483d8b',
  darkslategray: '#2f4f4f',
  darkslategrey: '#2f4f4f',
  darkturquoise: '#00ced1',
  darkviolet: '#9400d3',
  deeppink: '#ff1493',
  deepskyblue: '#00bfff',
  dimgray: '#696969',
  dimgrey: '#696969',
  dodgerblue: '#1e90ff',
  firebrick: '#b22222',
  floralwhite: '#fffaf0',
  forestgreen: '#228b22',
  fuchsia: '#ff00ff',
  gainsboro: '#dcdcdc',
  ghostwhite: '#f8f8ff',
  gold: '#ffd700',
  goldenrod: '#daa520',
  gray: '#808080',
  green: '#008000',
  greenyellow: '#adff2f',
  grey: '#808080',
  honeydew: '#f0fff0',
  hotpink: '#ff69b4',
  indianred: '#cd5c5c',
  indigo: '#4b0082',
  ivory: '#fffff0',
  khaki: '#f0e68c',
  lavender: '#e6e6fa',
  lavenderblush: '#fff0f5',
  lawngreen: '#7cfc00',
  lemonchiffon: '#fffacd',
  lightblue: '#add8e6',
  lightcoral: '#f08080',
  lightcyan: '#e0ffff',
  lightgoldenrodyellow: '#fafad2',
  lightgray: '#d3d3d3',
  lightgreen: '#90ee90',
  lightgrey: '#d3d3d3',
  lightpink: '#ffb6c1',
  lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa',
  lightskyblue: '#87cefa',
  lightslategray: '#778899',
  lightslategrey: '#778899',
  lightsteelblue: '#b0c4de',
  lightyellow: '#ffffe0',
  lime: '#00ff00',
  limegreen: '#32cd32',
  linen: '#faf0e6',
  magenta: '#ff00ff',
  maroon: '#800000',
  mediumaquamarine: '#66cdaa',
  mediumblue: '#0000cd',
  mediumorchid: '#ba55d3',
  mediumpurple: '#9370db',
  mediumseagreen: '#3cb371',
  mediumslateblue: '#7b68ee',
  mediumspringgreen: '#00fa9a',
  mediumturquoise: '#48d1cc',
  mediumvioletred: '#c71585',
  midnightblue: '#191970',
  mintcream: '#f5fffa',
  mistyrose: '#ffe4e1',
  moccasin: '#ffe4b5',
  navajowhite: '#ffdead',
  navy: '#000080',
  oldlace: '#fdf5e6',
  olive: '#808000',
  olivedrab: '#6b8e23',
  orange: '#ffa500',
  orangered: '#ff4500',
  orchid: '#da70d6',
  palegoldenrod: '#eee8aa',
  palegreen: '#98fb98',
  paleturquoise: '#afeeee',
  palevioletred: '#db7093',
  papayawhip: '#ffefd5',
  peachpuff: '#ffdab9',
  peru: '#cd853f',
  pink: '#ffc0cb',
  plum: '#dda0dd',
  powderblue: '#b0e0e6',
  purple: '#800080',
  rebeccapurple: '#663399',
  red: '#ff0000',
  rosybrown: '#bc8f8f',
  royalblue: '#4169e1',
  saddlebrown: '#8b4513',
  salmon: '#fa8072',
  sandybrown: '#f4a460',
  seagreen: '#2e8b57',
  seashell: '#fff5ee',
  sienna: '#a0522d',
  silver: '#c0c0c0',
  skyblue: '#87ceeb',
  slateblue: '#6a5acd',
  slategray: '#708090',
  slategrey: '#708090',
  snow: '#fffafa',
  springgreen: '#00ff7f',
  steelblue: '#4682b4',
  tan: '#d2b48c',
  teal: '#008080',
  thistle: '#d8bfd8',
  tomato: '#ff6347',
  turquoise: '#40e0d0',
  violet: '#ee82ee',
  wheat: '#f5deb3',
  white: '#ffffff',
  whitesmoke: '#f5f5f5',
  yellow: '#ffff00',
  yellowgreen: '#9acd32',
};

function byteToHex(n: number): string {
  return clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
}

export function splitCssDeclarations(styleStr: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < styleStr.length; i++) {
    const ch = styleStr[i];
    if (quote) {
      current += ch;
      if (ch === quote && styleStr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === '(') {
      depth++;
      current += ch;
    } else if (ch === ')' && depth > 0) {
      depth--;
      current += ch;
    } else if (ch === ';' && depth === 0) {
      if (current.trim()) parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current);
  return parts;
}

export function cssPropToCamel(prop: string): string {
  const trimmed = prop.trim();
  if (trimmed.startsWith('--')) return trimmed;
  return trimmed
    .toLowerCase()
    .replace(/^-([a-z])/, (_, c: string) => c.toUpperCase())
    .replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

export function parseInlineStyleString(
  styleStr: string,
  stripKeys: Set<string> | 'none' | 'fill' | 'stroke' | false = false,
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const blocked =
    stripKeys instanceof Set
      ? stripKeys
      : stripKeys === 'fill' || stripKeys === 'stroke' || stripKeys === 'none'
        ? new Set(['fill', 'stroke', 'strokeWidth', 'fillOpacity', 'strokeOpacity'])
        : null;
  for (const part of splitCssDeclarations(styleStr)) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const key = cssPropToCamel(part.slice(0, colon));
    const val = part.slice(colon + 1).trim();
    if (!key || !val) continue;
    if (/expression\s*\(|javascript:|vbscript:/i.test(val)) continue;
    if (blocked?.has(key)) continue;
    out[key] = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
  }
  return out;
}

export function parseSvgColor(
  raw: string | undefined,
  extraOpacity = 1,
): VectorPaint | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  const baseAlpha = clamp(Number.isFinite(extraOpacity) ? extraOpacity : 1, 0, 1);

  if (lower === 'none') {
    return { kind: 'none' };
  }
  if (lower === 'transparent') {
    return { kind: 'solid', color: '#000000', opacity: 0 };
  }
  if (lower === 'currentcolor' || lower === 'inherit' || lower === 'context-fill' || lower === 'context-stroke') {
    return null;
  }

  const urlMatch = cleaned.match(/^url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)(?:\s+(.*))?$/i);
  if (urlMatch) {
    return { kind: 'gradient', gradientId: urlMatch[1], opacity: baseAlpha };
  }

  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    return { kind: 'solid', color: normalizeHex(cleaned), opacity: baseAlpha };
  }
  if (/^#[0-9a-fA-F]{4}$/.test(cleaned)) {
    const [, r, g, b, a] = cleaned;
    const alpha = parseInt(a + a, 16) / 255;
    return {
      kind: 'solid',
      color: `#${r}${r}${g}${g}${b}${b}`.toLowerCase(),
      opacity: clamp(alpha * baseAlpha, 0, 1),
    };
  }
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return { kind: 'solid', color: cleaned.toLowerCase(), opacity: baseAlpha };
  }
  if (/^#[0-9a-fA-F]{8}$/.test(cleaned)) {
    const alpha = parseInt(cleaned.slice(7, 9), 16) / 255;
    return {
      kind: 'solid',
      color: cleaned.slice(0, 7).toLowerCase(),
      opacity: clamp(alpha * baseAlpha, 0, 1),
    };
  }

  const rgbMatch = cleaned.match(
    /^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i,
  );
  if (rgbMatch) {
    const channel = (tok: string) =>
      tok.endsWith('%') ? (parseFloat(tok) / 100) * 255 : parseFloat(tok);
    const r = channel(rgbMatch[1]);
    const g = channel(rgbMatch[2]);
    const b = channel(rgbMatch[3]);
    const alphaRaw = rgbMatch[4];
    const alpha = alphaRaw
      ? alphaRaw.endsWith('%')
        ? parseFloat(alphaRaw) / 100
        : parseFloat(alphaRaw)
      : 1;
    if ([r, g, b, alpha].some(Number.isNaN)) return null;
    return {
      kind: 'solid',
      color: `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`,
      opacity: clamp(alpha * baseAlpha, 0, 1),
    };
  }

  const named = CSS_NAMED_COLORS[lower];
  if (named) {
    return { kind: 'solid', color: named, opacity: baseAlpha };
  }

  return null;
}

function getEffectiveAttrMap(node: SvgNode): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [k, v] of Object.entries(node.attrs)) {
    if (k !== 'style') map[k] = v;
  }
  if (node.attrs.style) {
    const parsed = parseInlineStyleString(node.attrs.style);
    for (const [k, v] of Object.entries(parsed)) {
      map[k] = String(v);
    }
  }
  return map;
}

type InheritedSvgPaintState = {
  fillRaw: string;
  fillExplicit: boolean;
  fillOpacity: number;
  strokeRaw: string;
  strokeExplicit: boolean;
  strokeOpacity: number;
  strokeWidth: number;
  strokeWidthExplicit: boolean;
  strokeLinecap?: StrokeLinecap;
  strokeLinejoin?: StrokeLinejoin;
};

function mergeInheritedState(
  prev: InheritedSvgPaintState,
  attrs: Record<string, string>,
): InheritedSvgPaintState {
  const next = { ...prev };
  if (attrs.fill !== undefined && attrs.fill.trim().toLowerCase() !== 'inherit') {
    next.fillRaw = attrs.fill.trim();
    next.fillExplicit = true;
  }
  if (attrs.fillOpacity !== undefined) {
    const parsed = parseFloat(attrs.fillOpacity);
    if (Number.isFinite(parsed)) next.fillOpacity = clamp(parsed, 0, 1);
  }
  if (attrs.stroke !== undefined && attrs.stroke.trim().toLowerCase() !== 'inherit') {
    next.strokeRaw = attrs.stroke.trim();
    next.strokeExplicit = true;
  }
  if (attrs.strokeOpacity !== undefined) {
    const parsed = parseFloat(attrs.strokeOpacity);
    if (Number.isFinite(parsed)) next.strokeOpacity = clamp(parsed, 0, 1);
  }
  if (attrs.strokeWidth !== undefined) {
    const parsed = parseFloat(attrs.strokeWidth);
    if (Number.isFinite(parsed)) {
      next.strokeWidth = Math.max(0, parsed);
      next.strokeWidthExplicit = true;
    }
  }
  if (attrs.strokeLinecap === 'butt' || attrs.strokeLinecap === 'round' || attrs.strokeLinecap === 'square') {
    next.strokeLinecap = attrs.strokeLinecap;
  }
  if (attrs.strokeLinejoin === 'miter' || attrs.strokeLinejoin === 'round' || attrs.strokeLinejoin === 'bevel') {
    next.strokeLinejoin = attrs.strokeLinejoin;
  }
  return next;
}

const DEFAULT_ROOT_STATE: InheritedSvgPaintState = {
  fillRaw: '#000000',
  fillExplicit: false,
  fillOpacity: 1,
  strokeRaw: 'none',
  strokeExplicit: false,
  strokeOpacity: 1,
  strokeWidth: 1,
  strokeWidthExplicit: false,
};

type IndexedGradient = {
  id: string;
  stops: Array<{
    stopIndex: number;
    nodePath: string;
    offset?: string;
    color: string;
    opacity: number;
  }>;
};

function collectGradientDefs(
  nodes: SvgNode[],
  prefixPath = '',
  out = new Map<string, IndexedGradient>(),
): Map<string, IndexedGradient> {
  nodes.forEach((node, index) => {
    const pathKey = prefixPath ? `${prefixPath}.${index}` : `${index}`;
    const tagLower = node.tag.toLowerCase();
    if ((tagLower === 'lineargradient' || tagLower === 'radialgradient') && node.attrs.id) {
      const gradId = node.attrs.id;
      const stops: IndexedGradient['stops'] = [];
      let stopCounter = 0;
      node.children.forEach((child, childIdx) => {
        if (child.tag.toLowerCase() !== 'stop') return;
        const stopPath = `${pathKey}.${childIdx}`;
        const eff = getEffectiveAttrMap(child);
        const stopAlpha = eff.stopOpacity !== undefined && Number.isFinite(parseFloat(eff.stopOpacity))
          ? clamp(parseFloat(eff.stopOpacity), 0, 1)
          : 1;
        const paint = parseSvgColor(eff.stopColor ?? '#000000', stopAlpha);
        if (paint && paint.kind === 'solid') {
          stops.push({
            stopIndex: stopCounter,
            nodePath: stopPath,
            offset: eff.offset,
            color: paint.color,
            opacity: paint.opacity,
          });
        }
        stopCounter++;
      });
      if (stops.length > 0) {
        out.set(gradId, { id: gradId, stops });
      }
      return;
    }
    if (node.children.length) {
      collectGradientDefs(node.children, pathKey, out);
    }
  });
  return out;
}

export function extractSvgPaintSlots(nodes: SvgNode[]): SvgPaintSlot[] {
  const gradientDefs = collectGradientDefs(nodes);
  const slotMap = new Map<string, SvgPaintSlot>();
  const referencedGradients = new Set<string>();

  const registerChannelSlot = (
    channel: 'fill' | 'stroke',
    paint: VectorPaint,
    nodePath: string,
    isInherited: boolean,
  ) => {
    if (paint.kind === 'none') return;
    if (paint.kind === 'gradient') {
      referencedGradients.add(paint.gradientId);
      const grad = gradientDefs.get(paint.gradientId);
      if (grad) {
        for (const stop of grad.stops) {
          const stopSlotId = `stop:${grad.id}:${stop.stopIndex}`;
          if (!slotMap.has(stopSlotId)) {
            slotMap.set(stopSlotId, {
              id: stopSlotId,
              channel: 'stop',
              paint: {
                kind: 'solid',
                color: stop.color,
                opacity: clamp(stop.opacity * paint.opacity, 0, 1),
              },
              nodePaths: [stop.nodePath],
              gradientId: grad.id,
              stopIndex: stop.stopIndex,
              offset: stop.offset,
              label: stop.offset
                ? `Gradient stop (${stop.offset.includes('%') ? stop.offset : `${Math.round(parseFloat(stop.offset) * 100)}%`})`
                : `Gradient stop ${stop.stopIndex + 1}`,
            });
          }
        }
        return;
      }
      const key = `${channel}:gradient:${paint.gradientId}:${Number(paint.opacity.toFixed(3))}`;
      const existing = slotMap.get(key);
      if (existing) {
        existing.nodePaths.push(nodePath);
      } else {
        slotMap.set(key, {
          id: key,
          channel,
          paint,
          nodePaths: [nodePath],
          gradientId: paint.gradientId,
          isInherited,
        });
      }
      return;
    }

    const alphaKey = Number(paint.opacity.toFixed(3));
    const key = `${channel}:solid:${paint.color}:${alphaKey}`;
    const existing = slotMap.get(key);
    if (existing) {
      if (!existing.nodePaths.includes(nodePath)) {
        existing.nodePaths.push(nodePath);
      }
      if (!isInherited) existing.isInherited = false;
    } else {
      slotMap.set(key, {
        id: key,
        channel,
        paint,
        nodePaths: [nodePath],
        isInherited,
      });
    }
  };

  const walk = (list: SvgNode[], inherited: InheritedSvgPaintState, prefixPath = '') => {
    list.forEach((node, index) => {
      if (node.tag === '#text') return;
      const nodePath = prefixPath ? `${prefixPath}.${index}` : `${index}`;
      if (NON_VISUAL_CONTAINER_TAGS.has(node.tag) || NON_VISUAL_CONTAINER_TAGS.has(node.tag.toLowerCase())) {
        return;
      }

      const eff = getEffectiveAttrMap(node);
      const next = mergeInheritedState(inherited, eff);

      if (SVG_SHAPE_TAGS.has(node.tag)) {
        const fillPaint = parseSvgColor(next.fillRaw, next.fillOpacity);
        if (fillPaint) {
          registerChannelSlot('fill', fillPaint, nodePath, eff.fill === undefined);
        }
        const strokePaint = parseSvgColor(next.strokeRaw, next.strokeOpacity);
        if (strokePaint && strokePaint.kind !== 'none' && next.strokeWidth > 0) {
          registerChannelSlot('stroke', strokePaint, nodePath, eff.stroke === undefined);
        }
      }

      if (node.children.length) {
        walk(node.children, next, nodePath);
      }
    });
  };

  walk(nodes, DEFAULT_ROOT_STATE);
  return Array.from(slotMap.values());
}

export function ensureGraphicPaintSlots(graphic?: SvgGraphic): SvgPaintSlot[] {
  if (!graphic) return [];
  if (graphic.paintSlots && graphic.paintSlots.length > 0) return graphic.paintSlots;
  if (!graphic.nodes?.length) return [];
  return extractSvgPaintSlots(graphic.nodes);
}

export function seedLayerPropsFromSvg(
  graphic: SvgGraphic,
  targetWidth: number,
  targetHeight: number,
): Partial<LayerProps> {
  const imported = isImportedSvgGraphic(graphic);
  if (!imported || !graphic.nodes?.length) {
    return {
      sourceKind: undefined,
      opacity: 1,
      svgEditMode: 'override',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    } as Partial<LayerProps>;
  }

  const slots = ensureGraphicPaintSlots(graphic);
  const firstFillSlot = slots.find(s => s.channel === 'fill') ?? slots.find(s => s.channel === 'stop');
  const firstStrokeSlot = slots.find(s => s.channel === 'stroke');

  let firstSvgStrokeWidth = 0;
  let firstLinecap: StrokeLinecap = 'butt';
  let firstLinejoin: StrokeLinejoin = 'miter';
  let sawStroke = false;

  const inspectStrokeMeta = (list: SvgNode[], inherited: InheritedSvgPaintState) => {
    for (const node of list) {
      if (sawStroke) return;
      if (node.tag === '#text') continue;
      if (NON_VISUAL_CONTAINER_TAGS.has(node.tag) || NON_VISUAL_CONTAINER_TAGS.has(node.tag.toLowerCase())) {
        continue;
      }
      const next = mergeInheritedState(inherited, getEffectiveAttrMap(node));
      if (SVG_SHAPE_TAGS.has(node.tag)) {
        const strokePaint = parseSvgColor(next.strokeRaw, next.strokeOpacity);
        if (strokePaint && strokePaint.kind !== 'none' && next.strokeWidth > 0) {
          firstSvgStrokeWidth = next.strokeWidth;
          if (next.strokeLinecap) firstLinecap = next.strokeLinecap;
          if (next.strokeLinejoin) firstLinejoin = next.strokeLinejoin;
          sawStroke = true;
          return;
        }
      }
      if (node.children.length) {
        inspectStrokeMeta(node.children, next);
      }
    }
  };
  inspectStrokeMeta(graphic.nodes, DEFAULT_ROOT_STATE);

  const fillPaint: VectorPaint = firstFillSlot
    ? firstFillSlot.paint
    : { kind: 'none' };
  const fillHex =
    fillPaint.kind === 'solid'
      ? fillPaint.color
      : '#22231e';
  const fillOpacity = fillPaint.kind === 'solid' ? fillPaint.opacity : 1;

  const strokePaint: VectorPaint = firstStrokeSlot
    ? firstStrokeSlot.paint
    : { kind: 'none' };
  const strokeHex =
    strokePaint.kind === 'solid'
      ? strokePaint.color
      : '#22231e';
  const strokeOpacity = strokePaint.kind === 'solid' ? strokePaint.opacity : 1;

  let strokeWidthPx = 0;
  if (strokePaint.kind !== 'none' && firstSvgStrokeWidth > 0) {
    const unitRatio = Math.max(0.01, graphicStroke(graphic.viewBox, targetWidth, targetHeight, 1));
    strokeWidthPx = clamp(Math.round((firstSvgStrokeWidth / unitRatio) * 10) / 10, 0.5, 24);
  }

  return {
    opacity: 1,
    fill: fillHex,
    fillOpacity,
    fillPaint,
    stroke: strokeHex,
    strokeOpacity,
    strokePaint,
    strokeWidth: strokeWidthPx,
    strokeLinecap: firstLinecap,
    strokeLinejoin: firstLinejoin,
    svgEditMode: graphic.preserveColors === false ? 'override' : 'preserve',
  };
}

export type ResolvedSvgAppearance = {
  isImportedSvg: boolean;
  mode: SvgEditMode;
  opacity: number;
  fillPaint: VectorPaint;
  strokePaint: VectorPaint;
  fillCss: string;
  strokeCss: string;
  strokeWidthPx: number;
  svgStrokeWidth: number;
  strokeLinecap: StrokeLinecap;
  strokeLinejoin: StrokeLinejoin;
  slots: SvgPaintSlot[];
  slotOverrides: Record<string, SvgPaintOverride>;
  hasActiveSlotOverrides: boolean;
  hasMixedModesAcrossStates: boolean;
};

export function resolveSvgAppearance(
  layer: LayerBase,
  states: ComponentState[],
  stateIndex: number,
): ResolvedSvgAppearance {
  const graphic = layer.graphic;
  const props = resolveLayerProps(states, stateIndex, layer.id);
  const isImportedSvg = isImportedSvgGraphic(graphic);
  const fallbackPreserve = Boolean(graphic?.nodes?.length && graphic.preserveColors !== false);
  const mode: SvgEditMode = props.svgEditMode ?? (fallbackPreserve ? 'preserve' : 'override');
  const opacity = clamp(props.opacity ?? 1, 0, 1);
  const fillPaint = resolveLayerFillPaint(props);
  const strokePaint = resolveLayerStrokePaint(props);
  const fillCss = vectorPaintToCss(fillPaint, colorWithOpacity(props.fill, props.fillOpacity));
  const strokeCss = vectorPaintToCss(strokePaint, colorWithOpacity(props.stroke, props.strokeOpacity));
  const strokeWidthPx = Math.max(0, props.strokeWidth);
  const svgStrokeWidth =
    graphic && strokeWidthPx > 0 && strokePaint.kind !== 'none'
      ? graphicStroke(graphic.viewBox, props.width, props.height, strokeWidthPx)
      : 0;
  const strokeLinecap: StrokeLinecap = props.strokeLinecap ?? (isImportedSvg ? 'butt' : 'round');
  const strokeLinejoin: StrokeLinejoin = props.strokeLinejoin ?? (isImportedSvg ? 'miter' : 'round');
  const slots = ensureGraphicPaintSlots(graphic);
  const slotOverrides = props.svgPaintOverrides ?? {};
  const hasActiveSlotOverrides = Object.keys(slotOverrides).length > 0;

  let hasMixedModesAcrossStates = false;
  if (isImportedSvg && graphic?.nodes?.length && states.length > 1) {
    const base = getBaseState(states);
    const seenModes = new Set<SvgEditMode>();
    for (let i = 0; i < states.length; i++) {
      const stProps = resolveLayerProps(states, i, layer.id);
      const stMode: SvgEditMode = stProps.svgEditMode ?? (fallbackPreserve ? 'preserve' : 'override');
      seenModes.add(stMode);
      if (seenModes.size > 1) {
        hasMixedModesAcrossStates = true;
        break;
      }
      void base;
    }
  }

  return {
    isImportedSvg,
    mode,
    opacity,
    fillPaint,
    strokePaint,
    fillCss,
    strokeCss,
    strokeWidthPx,
    svgStrokeWidth,
    strokeLinecap,
    strokeLinejoin,
    slots,
    slotOverrides,
    hasActiveSlotOverrides,
    hasMixedModesAcrossStates,
  };
}

export function buildSlotLookupMaps(
  slots: SvgPaintSlot[],
  slotOverrides: Record<string, SvgPaintOverride>,
): {
  nodeChannelToPaint: Map<string, VectorPaint>;
  stopNodeToPaint: Map<string, VectorPaint>;
} {
  const nodeChannelToPaint = new Map<string, VectorPaint>();
  const stopNodeToPaint = new Map<string, VectorPaint>();

  for (const slot of slots) {
    const override = slotOverrides[slot.id];
    if (!override) continue;
    if (slot.channel === 'stop') {
      for (const pathKey of slot.nodePaths) {
        stopNodeToPaint.set(pathKey, override.paint);
      }
    } else {
      for (const pathKey of slot.nodePaths) {
        nodeChannelToPaint.set(`${pathKey}:${slot.channel}`, override.paint);
      }
    }
  }

  return { nodeChannelToPaint, stopNodeToPaint };
}

export function isSvgDefTag(tag: string): boolean {
  return DEF_NODE_TAGS.has(tag) || DEF_NODE_TAGS.has(tag.toLowerCase());
}

export function splitSvgDefsAndVisualNodes(nodes: SvgNode[]): {
  defNodes: SvgNode[];
  visualNodes: SvgNode[];
} {
  const defNodes: SvgNode[] = [];

  const stripDefs = (list: SvgNode[]): SvgNode[] => {
    const out: SvgNode[] = [];
    for (const node of list) {
      if (node.tag === '#text') {
        out.push(node);
        continue;
      }
      if (DEF_NODE_TAGS.has(node.tag) || DEF_NODE_TAGS.has(node.tag.toLowerCase())) {
        defNodes.push(node);
        continue;
      }
      if (node.children.length > 0) {
        const cleanedChildren = stripDefs(node.children);
        out.push({ ...node, children: cleanedChildren });
      } else {
        out.push(node);
      }
    }
    return out;
  };

  const visualNodes = stripDefs(nodes);
  return { defNodes, visualNodes };
}

export type NodePaintDirectives = {
  stripAttrKeys: Set<string>;
  stripStyleKeys: Set<string>;
  applyAttrs: Record<string, string | number>;
};

export function resolveNodePaintDirectives(
  node: SvgNode,
  nodePath: string,
  appearance: ResolvedSvgAppearance,
  lookups: ReturnType<typeof buildSlotLookupMaps>,
  modeOverride?: SvgEditMode,
): NodePaintDirectives {
  const activeMode = modeOverride ?? appearance.mode;
  const stripAttrKeys = new Set<string>();
  const stripStyleKeys = new Set<string>();
  const applyAttrs: Record<string, string | number> = {};
  const tagLower = node.tag.toLowerCase();

  if (tagLower === 'stop') {
    if (activeMode === 'preserve') {
      const stopOverride = lookups.stopNodeToPaint.get(nodePath);
      if (stopOverride && stopOverride.kind === 'solid') {
        stripAttrKeys.add('stopColor');
        stripAttrKeys.add('stopOpacity');
        stripStyleKeys.add('stopColor');
        stripStyleKeys.add('stopOpacity');
        applyAttrs.stopColor = stopOverride.color;
        applyAttrs.stopOpacity = Number(stopOverride.opacity.toFixed(3));
      }
    }
    return { stripAttrKeys, stripStyleKeys, applyAttrs };
  }

  if (activeMode === 'override') {
    if (tagLower === 'g') {
      for (const k of ['fill', 'fillOpacity', 'stroke', 'strokeOpacity', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin']) {
        stripAttrKeys.add(k);
        stripStyleKeys.add(k);
      }
      return { stripAttrKeys, stripStyleKeys, applyAttrs };
    }

    if (SVG_SHAPE_TAGS.has(node.tag)) {
      for (const k of ['fill', 'fillOpacity', 'stroke', 'strokeOpacity', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin']) {
        stripAttrKeys.add(k);
        stripStyleKeys.add(k);
      }
      applyAttrs.fill = appearance.fillCss;
      applyAttrs.stroke =
        appearance.svgStrokeWidth > 0 && appearance.strokeCss !== 'none'
          ? appearance.strokeCss
          : 'none';
      applyAttrs.strokeWidth = appearance.svgStrokeWidth;
      applyAttrs.strokeLinecap = appearance.strokeLinecap;
      applyAttrs.strokeLinejoin = appearance.strokeLinejoin;
    }
    return { stripAttrKeys, stripStyleKeys, applyAttrs };
  }

  // Preserve mode: apply only targeted Selection Color slot overrides
  if (SVG_SHAPE_TAGS.has(node.tag)) {
    const fillOverride = lookups.nodeChannelToPaint.get(`${nodePath}:fill`);
    if (fillOverride) {
      stripAttrKeys.add('fill');
      stripAttrKeys.add('fillOpacity');
      stripStyleKeys.add('fill');
      stripStyleKeys.add('fillOpacity');
      applyAttrs.fill = vectorPaintToCss(fillOverride);
    }
    const strokeOverride = lookups.nodeChannelToPaint.get(`${nodePath}:stroke`);
    if (strokeOverride) {
      stripAttrKeys.add('stroke');
      stripAttrKeys.add('strokeOpacity');
      stripStyleKeys.add('stroke');
      stripStyleKeys.add('strokeOpacity');
      applyAttrs.stroke = vectorPaintToCss(strokeOverride);
    }
  }

  return { stripAttrKeys, stripStyleKeys, applyAttrs };
}
