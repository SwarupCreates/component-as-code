import {
  buildSlotLookupMaps,
  extractSvgPaintSlots,
  isSvgDefTag,
  parseInlineStyleString,
  resolveNodePaintDirectives,
  SVG_SHAPE_TAGS,
  type ResolvedSvgAppearance,
} from './svgPaint';
import type { SvgEditMode, SvgGraphic, SvgNode } from './types';
import { artworkPaintAttrs } from './artworkPaint';

export { parseInlineStyleString };

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'defs',
  'style',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
  'pattern',
  'filter',
  'fegaussianblur',
  'fedropshadow',
  'feoffset',
  'fecolormatrix',
  'feblend',
  'feflood',
  'fecomposite',
  'femerge',
  'femergenode',
  'femorphology',
  'fecomponenttransfer',
  'fefunca',
  'fefuncr',
  'fefuncg',
  'fefuncb',
  'feturbulence',
  'fedisplacementmap',
  'feconvolvematrix',
  'fediffuselighting',
  'fespecularlighting',
  'fedistantlight',
  'fepointlight',
  'fespotlight',
  'fetile',
  'feimage',
  'marker',
  'symbol',
  'switch',
  'use',
  'image',
  'text',
  'tspan',
  'textpath',
  'title',
  'desc',
]);

const SVG_ATTR_TO_REACT: Record<string, string> = {
  'accent-height': 'accentHeight',
  'alignment-baseline': 'alignmentBaseline',
  'arabic-form': 'arabicForm',
  'baseline-shift': 'baselineShift',
  basefrequency: 'baseFrequency',
  'cap-height': 'capHeight',
  'clip-path': 'clipPath',
  'clip-rule': 'clipRule',
  clippathunits: 'clipPathUnits',
  'color-interpolation': 'colorInterpolation',
  'color-interpolation-filters': 'colorInterpolationFilters',
  'color-profile': 'colorProfile',
  'color-rendering': 'colorRendering',
  diffuseconstant: 'diffuseConstant',
  'dominant-baseline': 'dominantBaseline',
  edgemode: 'edgeMode',
  'enable-background': 'enableBackground',
  'fill-opacity': 'fillOpacity',
  'fill-rule': 'fillRule',
  filterunits: 'filterUnits',
  'flood-color': 'floodColor',
  'flood-opacity': 'floodOpacity',
  'font-family': 'fontFamily',
  'font-size': 'fontSize',
  'font-size-adjust': 'fontSizeAdjust',
  'font-stretch': 'fontStretch',
  'font-style': 'fontStyle',
  'font-variant': 'fontVariant',
  'font-weight': 'fontWeight',
  'glyph-name': 'glyphName',
  'glyph-orientation-horizontal': 'glyphOrientationHorizontal',
  'glyph-orientation-vertical': 'glyphOrientationVertical',
  gradienttransform: 'gradientTransform',
  gradientunits: 'gradientUnits',
  'horiz-adv-x': 'horizAdvX',
  'horiz-origin-x': 'horizOriginX',
  'image-rendering': 'imageRendering',
  kernelmatrix: 'kernelMatrix',
  kernelunitlength: 'kernelUnitLength',
  lengthadjust: 'lengthAdjust',
  'letter-spacing': 'letterSpacing',
  'lighting-color': 'lightingColor',
  'marker-end': 'markerEnd',
  'marker-mid': 'markerMid',
  'marker-start': 'markerStart',
  markerheight: 'markerHeight',
  markerunits: 'markerUnits',
  markerwidth: 'markerWidth',
  maskcontentunits: 'maskContentUnits',
  maskunits: 'maskUnits',
  numoctaves: 'numOctaves',
  'overline-position': 'overlinePosition',
  'overline-thickness': 'overlineThickness',
  'paint-order': 'paintOrder',
  'panose-1': 'panose1',
  pathlength: 'pathLength',
  patterncontentunits: 'patternContentUnits',
  patterntransform: 'patternTransform',
  patternunits: 'patternUnits',
  'pointer-events': 'pointerEvents',
  pointsatx: 'pointsAtX',
  pointsaty: 'pointsAtY',
  pointsatz: 'pointsAtZ',
  preservealpha: 'preserveAlpha',
  preserveaspectratio: 'preserveAspectRatio',
  primitiveunits: 'primitiveUnits',
  refx: 'refX',
  refy: 'refY',
  'rendering-intent': 'renderingIntent',
  'shape-rendering': 'shapeRendering',
  specularconstant: 'specularConstant',
  specularexponent: 'specularExponent',
  spreadmethod: 'spreadMethod',
  startoffset: 'startOffset',
  stddeviation: 'stdDeviation',
  stitchtiles: 'stitchTiles',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
  'strikethrough-position': 'strikethroughPosition',
  'strikethrough-thickness': 'strikethroughThickness',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'stroke-miterlimit': 'strokeMiterlimit',
  'stroke-opacity': 'strokeOpacity',
  'stroke-width': 'strokeWidth',
  surfacescale: 'surfaceScale',
  tabindex: 'tabIndex',
  tablevalues: 'tableValues',
  targetx: 'targetX',
  targety: 'targetY',
  'text-anchor': 'textAnchor',
  'text-decoration': 'textDecoration',
  'text-rendering': 'textRendering',
  textlength: 'textLength',
  'underline-position': 'underlinePosition',
  'underline-thickness': 'underlineThickness',
  'unicode-bidi': 'unicodeBidi',
  'unicode-range': 'unicodeRange',
  'units-per-em': 'unitsPerEm',
  'v-alphabetic': 'vAlphabetic',
  'v-hanging': 'vHanging',
  'v-ideographic': 'vIdeographic',
  'v-mathematical': 'vMathematical',
  'vector-effect': 'vectorEffect',
  'vert-adv-y': 'vertAdvY',
  'vert-origin-x': 'vertOriginX',
  'vert-origin-y': 'vertOriginY',
  viewbox: 'viewBox',
  'word-spacing': 'wordSpacing',
  'writing-mode': 'writingMode',
  'x-height': 'xHeight',
  xchannelselector: 'xChannelSelector',
  'xlink:actuate': 'xlinkActuate',
  'xlink:arcrole': 'xlinkArcrole',
  'xlink:href': 'xlinkHref',
  'xlink:role': 'xlinkRole',
  'xlink:show': 'xlinkShow',
  'xlink:title': 'xlinkTitle',
  'xlink:type': 'xlinkType',
  'xml:base': 'xmlBase',
  'xml:lang': 'xmlLang',
  'xml:space': 'xmlSpace',
  'xmlns:xlink': 'xmlnsXlink',
  ychannelselector: 'yChannelSelector',
  class: 'className',
};

const TAG_CASE_MAP: Record<string, string> = {
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  clippath: 'clipPath',
  textpath: 'textPath',
  fegaussianblur: 'feGaussianBlur',
  fedropshadow: 'feDropShadow',
  feoffset: 'feOffset',
  fecolormatrix: 'feColorMatrix',
  feblend: 'feBlend',
  feflood: 'feFlood',
  fecomposite: 'feComposite',
  femerge: 'feMerge',
  femergenode: 'feMergeNode',
  femorphology: 'feMorphology',
  fecomponenttransfer: 'feComponentTransfer',
  fefunca: 'feFuncA',
  fefuncr: 'feFuncR',
  fefuncg: 'feFuncG',
  fefuncb: 'feFuncB',
  feturbulence: 'feTurbulence',
  fedisplacementmap: 'feDisplacementMap',
  feconvolvematrix: 'feConvolveMatrix',
  fediffuselighting: 'feDiffuseLighting',
  fespecularlighting: 'feSpecularLighting',
  fedistantlight: 'feDistantLight',
  fepointlight: 'fePointLight',
  fespotlight: 'feSpotLight',
  fetile: 'feTile',
  feimage: 'feImage',
};

const NUMERIC_SVG_ATTRS = new Set([
  'strokeWidth',
  'strokeMiterlimit',
  'strokeOpacity',
  'fillOpacity',
  'stopOpacity',
  'floodOpacity',
  'opacity',
  'stdDeviation',
  'numOctaves',
  'surfaceScale',
  'specularConstant',
  'specularExponent',
  'diffuseConstant',
  'k1',
  'k2',
  'k3',
  'k4',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'dx',
  'dy',
  'refX',
  'refY',
  'tabIndex',
]);

const TEXT_CONTAINER_TAGS = new Set(['title', 'desc', 'style', 'text', 'tspan', 'textpath']);
const SHAPE_TAGS = SVG_SHAPE_TAGS;

export function mapSvgAttrName(attr: string): string {
  const mapped = SVG_ATTR_TO_REACT[attr] ?? SVG_ATTR_TO_REACT[attr.toLowerCase()];
  if (mapped) return mapped;
  if (attr.startsWith('data-') || attr.startsWith('aria-')) return attr;
  if (attr.includes('-') || attr.includes(':')) {
    return attr.replace(/[-:]([a-z])/g, (_, ch: string) => ch.toUpperCase());
  }
  return attr;
}

export function normalizeSvgTagName(tag: string): string {
  const lower = tag.toLowerCase();
  return TAG_CASE_MAP[lower] ?? lower;
}

function isSafeAttrValue(tagLower: string, name: string, value: string): boolean {
  const lowerName = name.toLowerCase();
  if (lowerName.startsWith('on')) return false;
  if (lowerName === 'style' && /expression\s*\(|javascript:|vbscript:/i.test(value)) return false;
  if (lowerName === 'href' || lowerName === 'xlink:href') {
    const trimmed = value.trim();
    if (/^(javascript|vbscript):/i.test(trimmed)) return false;
    if (/^data:/i.test(trimmed)) {
      return tagLower === 'image' && /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml)[;,]/i.test(trimmed);
    }
  }
  return true;
}

function sanitizeCssBlock(css: string): string {
  return css.replace(/expression\s*\(|@import\b|javascript:|vbscript:/gi, '/* blocked */');
}

function collectElementNodes(el: Element): SvgNode | null {
  const tagLower = el.tagName.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(tagLower) || tagLower === 'svg') return null;

  const attrs: Record<string, string> = {};
  for (const attr of Array.from(el.attributes)) {
    if (!isSafeAttrValue(tagLower, attr.name, attr.value)) continue;
    attrs[mapSvgAttrName(attr.name)] = attr.value;
  }

  if (tagLower === 'style') {
    return {
      tag: 'style',
      attrs,
      children: [],
      text: sanitizeCssBlock(el.textContent ?? ''),
    };
  }

  const children: SvgNode[] = [];
  const allowMixedText = TEXT_CONTAINER_TAGS.has(tagLower);

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 1) {
      const parsed = collectElementNodes(child as Element);
      if (parsed) children.push(parsed);
    } else if (allowMixedText && child.nodeType === 3) {
      const textVal = child.textContent ?? '';
      if (textVal.trim()) {
        children.push({ tag: '#text', attrs: {}, children: [], text: textVal });
      }
    }
  }

  if (children.length === 1 && children[0].tag === '#text') {
    return {
      tag: normalizeSvgTagName(tagLower),
      attrs,
      children: [],
      text: children[0].text,
    };
  }

  return {
    tag: normalizeSvgTagName(tagLower),
    attrs,
    children,
  };
}

function collectPaths(nodes: SvgNode[], acc: string[] = []): string[] {
  for (const node of nodes) {
    if (node.tag === 'path' && node.attrs.d) acc.push(node.attrs.d);
    if (node.children.length) collectPaths(node.children, acc);
  }
  return acc;
}

export function parseSvgToGraphic(
  markup: string,
  name = 'custom_svg',
): { graphic: SvgGraphic; rootAttrs: Record<string, string>; sourceNodes: SvgNode[] } | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(markup, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  const svg = doc.querySelector('svg');
  if (parserError || !svg) return null;

  const rootAttrs: Record<string, string> = {};
  for (const attr of Array.from(svg.attributes)) {
    if (!isSafeAttrValue('svg', attr.name, attr.value)) continue;
    rootAttrs[mapSvgAttrName(attr.name)] = attr.value;
  }

  const rawW = parseFloat(svg.getAttribute('width') ?? '');
  const rawH = parseFloat(svg.getAttribute('height') ?? '');
  let viewBox = svg.getAttribute('viewBox')?.trim() ?? '';
  if (!viewBox) {
    const w = Number.isFinite(rawW) && rawW > 0 ? rawW : 24;
    const h = Number.isFinite(rawH) && rawH > 0 ? rawH : 24;
    viewBox = `0 0 ${w} ${h}`;
    rootAttrs.viewBox = viewBox;
  }

  const nodes: SvgNode[] = [];
  for (const child of Array.from(svg.children)) {
    const node = collectElementNodes(child);
    if (node) nodes.push(node);
  }
  if (!nodes.length) return null;

  const paths = collectPaths(nodes);
  // Keep inherited paint, filters, typography, and transforms inside the layer viewport.
  const presentation = Object.fromEntries(
    Object.entries(rootAttrs).filter(([key]) =>
      /^(?:fill|stroke|clip|mask|marker|filter|font|text|paintOrder|opacity|color|style|transform|vectorEffect|shapeRendering|imageRendering|id)/.test(
        key,
      ),
    ),
  );

  const finalNodes: SvgNode[] = Object.keys(presentation).length
    ? [{ tag: 'g', attrs: presentation, children: nodes }]
    : nodes;

  return {
    rootAttrs,
    sourceNodes: nodes,
    graphic: {
      name,
      style: 'outlined',
      filled: false,
      sourceKind: 'svg',
      viewBox,
      paths,
      nodes: finalNodes,
      ...(finalNodes !== nodes ? { rootPresentation: true } : {}),
      paintSlots: extractSvgPaintSlots(finalNodes),
      preserveAspectRatio: rootAttrs.preserveAspectRatio,
      preserveColors: true,
      rawWidth: Number.isFinite(rawW) && rawW > 0 ? rawW : undefined,
      rawHeight: Number.isFinite(rawH) && rawH > 0 ? rawH : undefined,
    },
  };
}

export function collectReferencedIds(nodes: SvgNode[], rootAttrs?: Record<string, string>): Set<string> {
  const refs = new Set<string>();
  const scanValue = (val: string) => {
    for (const m of val.matchAll(/url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/gi)) {
      refs.add(m[1]);
    }
    if (val.startsWith('#') && val.length > 1) refs.add(val.slice(1));
  };
  if (rootAttrs) Object.values(rootAttrs).forEach(scanValue);
  const walk = (list: SvgNode[]) => {
    for (const node of list) {
      for (const [k, v] of Object.entries(node.attrs)) {
        if (k !== 'id') scanValue(v);
      }
      if (node.text && node.tag === 'style') scanValue(node.text);
      if (node.children.length) walk(node.children);
    }
  };
  walk(nodes);
  return refs;
}

function svgIdSegments(key: string, value: string, referencedIds?: Set<string>): string[] {
  if (key === 'id' && value) {
    if (referencedIds && !referencedIds.has(value)) return [value];
    return ['', value];
  }
  if ((key === 'href' || key === 'xlinkHref') && value.startsWith('#')) {
    const target = value.slice(1);
    if (referencedIds && !referencedIds.has(target)) return [value];
    return ['#', target];
  }
  if (key === 'aria-labelledby' || key === 'aria-describedby') {
    const ids = value.trim().split(/\s+/);
    if (referencedIds && !ids.some(id => referencedIds.has(id))) return [value];
    return ['', ...ids.map((id, i) => id + (i < ids.length - 1 ? ' ' : ''))];
  }
  const positions = [...value.matchAll(/url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/gi)]
    .filter(match => !referencedIds || referencedIds.has(match[1]))
    .map(match => match.index! + match[0].indexOf('#') + 1);
  if (!positions.length) return [value];
  let start = 0;
  const segments = positions.map(end => {
    const segment = value.slice(start, end);
    start = end;
    return segment;
  });
  return [...segments, value.slice(start)];
}

export function scopedSvgAttribute(
  key: string,
  value: string,
  prefix: string,
  referencedIds?: Set<string>,
) {
  return svgIdSegments(key, value, referencedIds).join(prefix);
}

function stringExpression(
  key: string,
  value: string,
  prefix?: string,
  referencedIds?: Set<string>,
): { isExpr: boolean; code: string } {
  const segments = prefix ? svgIdSegments(key, value, referencedIds) : [value];
  if (segments.length === 1) {
    const raw = segments[0];
    if (!raw.includes('"') && !raw.includes('\n') && !raw.includes('\r')) {
      return { isExpr: false, code: `"${raw}"` };
    }
    return { isExpr: true, code: JSON.stringify(raw) };
  }
  return {
    isExpr: true,
    code: segments.map(segment => JSON.stringify(segment)).join(' + ' + prefix + ' + '),
  };
}

function formatJsxAttr(
  key: string,
  value: string,
  prefix?: string,
  referencedIds?: Set<string>,
  overridePaint: Set<string> | 'none' | 'fill' | 'stroke' | false = false,
  cssPropertiesType?: string,
): string | null {
  if (key === 'style') {
    const styleObj = parseInlineStyleString(value, overridePaint);
    const keys = Object.keys(styleObj);
    const entries = keys.map(name => {
      const val = styleObj[name];
      const keyToken = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name) ? name : JSON.stringify(name);
      if (typeof val === 'number') return `${keyToken}: ${val}`;
      const expr = stringExpression(name, val, prefix, referencedIds);
      return `${keyToken}: ${expr.code}`;
    });
    if (!entries.length) return null;
    const hasCustomProp = keys.some(name => name.startsWith('--'));
    const typeCast = hasCustomProp && cssPropertiesType ? ` as ${cssPropertiesType}` : '';
    return `style={{ ${entries.join(', ')} }${typeCast}}`;
  }
  if (NUMERIC_SVG_ATTRS.has(key) && /^-?\d+(\.\d+)?$/.test(value.trim())) {
    return `${key}={${Number(value.trim())}}`;
  }
  const expr = stringExpression(key, value, prefix, referencedIds);
  return expr.isExpr ? `${key}={${expr.code}}` : `${key}=${expr.code}`;
}

export function resolveNodeFillNone(node: SvgNode, inheritedFillNone: boolean): boolean {
  if (node.attrs.fill !== undefined) {
    return node.attrs.fill.trim().toLowerCase() === 'none';
  }
  if (node.attrs.style) {
    const parsed = parseInlineStyleString(node.attrs.style);
    if (typeof parsed.fill === 'string') {
      return parsed.fill.trim().toLowerCase() === 'none';
    }
  }
  return inheritedFillNone;
}

export type SerializeSvgJsxOptions = {
  paint?: string;
  prefix?: string;
  pathTransition?: string;
  referencedIds?: Set<string>;
  inheritedFillNone?: boolean;
  cssPropertiesType?: string;
  appearance?: ResolvedSvgAppearance;
  modeOverride?: SvgEditMode;
  nodeFilter?: 'all' | 'defs-only' | 'visual-only';
  inDefinition?: boolean;
  keepDefinitionGroups?: boolean;
  artworkTargets?: Map<string, number>;
  prefixPath?: string;
  lookups?: ReturnType<typeof buildSlotLookupMaps>;
  slotMapExpr?: string;
  slotByPathAndChannel?: Map<string, string>;
  stopSlotByPath?: Map<string, string>;
  animated?: {
    engine: 'framer-motion' | 'animejs' | 'css';
    txExpr: string;
    cssTransitionExpr?: string;
    initPaintExpr?: string;
    initSlotMapExpr?: string;
    refArrayName?: string;
    refIndex?: { current: number };
    refTargets?: Array<{
      index: number;
      fillExpr?: string;
      strokeExpr?: string;
      strokeWidthExpr?: string;
      strokeLinecapExpr?: string;
      strokeLinejoinExpr?: string;
      stopColorExpr?: string;
      stopOpacityExpr?: string;
    }>;
  };
};

function nodeContainsDefTag(node: SvgNode): boolean {
  if (isSvgDefTag(node.tag)) return true;
  return node.children.some(child => child.tag !== '#text' && nodeContainsDefTag(child));
}

export function serializeSvgNodesToJsx(
  nodes: SvgNode[],
  indent = 4,
  options: SerializeSvgJsxOptions = {},
): string {
  const pad = ' '.repeat(indent);
  const refs = options.referencedIds ?? collectReferencedIds(nodes);
  const inheritedNone = options.inheritedFillNone ?? false;
  const filter = options.nodeFilter ?? 'all';
  const appearance = options.appearance;
  const lookups =
    options.lookups ??
    (appearance ? buildSlotLookupMaps(appearance.slots, appearance.slotOverrides) : undefined);

  const lines: string[] = [];

  nodes.forEach((node, index) => {
    const nodePath = options.prefixPath ? `${options.prefixPath}.${index}` : `${index}`;

    if (node.tag === '#text') {
      if (filter !== 'defs-only') {
        lines.push(`${pad}{${JSON.stringify(node.text ?? '')}}`);
      }
      return;
    }

    const isDef = isSvgDefTag(node.tag);
    const inDefinition = options.inDefinition || isDef;
    if (filter === 'visual-only' && isDef) {
      return;
    }
    if (filter === 'defs-only') {
      if (!isDef && !nodeContainsDefTag(node)) return;
      if (!options.keepDefinitionGroups && !isDef && node.tag.toLowerCase() === 'g') {
        const nestedDefs = serializeSvgNodesToJsx(node.children, indent, {
          ...options,
          referencedIds: refs,
          prefixPath: nodePath,
          lookups,
        });
        if (nestedDefs) lines.push(nestedDefs);
        return;
      }
    }

    const fillNone = resolveNodeFillNone(node, inheritedNone);
    const attrs: Record<string, string> = { ...node.attrs };
    if (options.artworkTargets?.size && !inDefinition) delete attrs.id;
    if (options.keepDefinitionGroups && filter === 'defs-only' && !isDef) delete attrs.id;
    const isShape = SHAPE_TAGS.has(node.tag);
    const mode = options.modeOverride ?? appearance?.mode;

    if ((appearance && lookups) || options.artworkTargets) {
      const artworkTarget = options.artworkTargets?.get(nodePath);
      const directives = !options.artworkTargets && appearance && lookups && (!inDefinition || mode !== 'override') ? resolveNodePaintDirectives(
        node,
        nodePath,
        appearance,
        lookups,
        mode,
      ) : {
        stripAttrKeys: new Set(artworkTarget === undefined ? [] : artworkPaintAttrs),
        stripStyleKeys: new Set(artworkTarget === undefined ? [] : artworkPaintAttrs),
        applyAttrs: {} as Record<string, string | number>,
      };
      for (const k of directives.stripAttrKeys) {
        delete attrs[k];
      }

      const cssTransitionProp = options.animated?.cssTransitionExpr;
      const animEngine = options.animated?.engine;
      const paintExpr = options.paint;
      const isOverrideShape = mode === 'override' && isShape && !inDefinition && !options.artworkTargets && Boolean(paintExpr);
      const fillSlotId =
        mode === 'preserve' && isShape
          ? options.slotByPathAndChannel?.get(`${nodePath}:fill`)
          : undefined;
      const strokeSlotId =
        mode === 'preserve' && isShape
          ? options.slotByPathAndChannel?.get(`${nodePath}:stroke`)
          : undefined;
      const stopSlotId =
        mode === 'preserve' && node.tag.toLowerCase() === 'stop'
          ? options.stopSlotByPath?.get(nodePath)
          : undefined;

      const dynamicProps: Record<string, string> = {};
      const initJsxProps: Record<string, string> = {};
      const useAnimeInit =
        animEngine === 'animejs' &&
        (isShape || node.tag.toLowerCase() === 'stop');
      const initPaint =
        useAnimeInit && options.animated?.initPaintExpr
          ? options.animated.initPaintExpr
          : paintExpr;
      const initSlotMap =
        useAnimeInit && options.animated?.initSlotMapExpr
          ? options.animated.initSlotMapExpr
          : options.slotMapExpr;

      if (isOverrideShape && paintExpr) {
        dynamicProps.fill = `${paintExpr}.fill`;
        dynamicProps.stroke = `${paintExpr}.stroke`;
        dynamicProps.strokeWidth = `${paintExpr}.strokeWidth`;
        dynamicProps.strokeLinecap = `${paintExpr}.strokeLinecap`;
        dynamicProps.strokeLinejoin = `${paintExpr}.strokeLinejoin`;
        if (initPaint) {
          initJsxProps.fill = `${initPaint}.fill`;
          initJsxProps.stroke = `${initPaint}.stroke`;
          initJsxProps.strokeWidth = `${initPaint}.strokeWidth`;
          initJsxProps.strokeLinecap = `${paintExpr}.strokeLinecap`;
          initJsxProps.strokeLinejoin = `${paintExpr}.strokeLinejoin`;
        }
      } else if (mode === 'preserve') {
        if (fillSlotId && options.slotMapExpr) {
          delete attrs.fill;
          delete attrs.fillOpacity;
          directives.stripStyleKeys.add('fill');
          directives.stripStyleKeys.add('fillOpacity');
          const fallbackFill = JSON.stringify(
            typeof directives.applyAttrs.fill === 'string'
              ? directives.applyAttrs.fill
              : node.attrs.fill ?? 'none',
          );
          dynamicProps.fill = `(${options.slotMapExpr}[${JSON.stringify(fillSlotId)}] ?? ${fallbackFill})`;
          initJsxProps.fill = `(${initSlotMap}[${JSON.stringify(fillSlotId)}] ?? ${fallbackFill})`;
        }
        if (strokeSlotId && options.slotMapExpr) {
          delete attrs.stroke;
          delete attrs.strokeOpacity;
          directives.stripStyleKeys.add('stroke');
          directives.stripStyleKeys.add('strokeOpacity');
          const fallbackStroke = JSON.stringify(
            typeof directives.applyAttrs.stroke === 'string'
              ? directives.applyAttrs.stroke
              : node.attrs.stroke ?? 'none',
          );
          dynamicProps.stroke = `(${options.slotMapExpr}[${JSON.stringify(strokeSlotId)}] ?? ${fallbackStroke})`;
          initJsxProps.stroke = `(${initSlotMap}[${JSON.stringify(strokeSlotId)}] ?? ${fallbackStroke})`;
        }
        if (stopSlotId && options.slotMapExpr) {
          delete attrs.stopColor;
          delete attrs.stopOpacity;
          directives.stripStyleKeys.add('stopColor');
          directives.stripStyleKeys.add('stopOpacity');
          dynamicProps.stopColor = `${options.slotMapExpr}[${JSON.stringify(`${stopSlotId}:color`)}]`;
          dynamicProps.stopOpacity = `${options.slotMapExpr}[${JSON.stringify(`${stopSlotId}:opacity`)}]`;
          initJsxProps.stopColor = `${initSlotMap}[${JSON.stringify(`${stopSlotId}:color`)}]`;
          initJsxProps.stopOpacity = `${initSlotMap}[${JSON.stringify(`${stopSlotId}:opacity`)}]`;
        }
      }

      const attrLines = Object.entries(attrs)
        .map(([k, v]) =>
          formatJsxAttr(
            k,
            v,
            options.prefix,
            refs,
            directives.stripStyleKeys,
            options.cssPropertiesType,
          ),
        )
        .filter((item): item is string => item !== null);
      if (artworkTarget !== undefined) {
        const styleIdx = attrLines.findIndex(item => item.startsWith('style={{'));
        if (styleIdx >= 0) {
          attrLines[styleIdx] = attrLines[styleIdx].replace(/}\}$/, ', transition: artworkShapeTransition(paintTiming) }}');
        } else {
          attrLines.push('style={{ transition: artworkShapeTransition(paintTiming) }}');
        }
        attrLines.push(`{...artworkShapePaint(paintId, paintFrame, ${artworkTarget})}`);
      }

      const hasDynamicShapePaint =
        isOverrideShape || Boolean(dynamicProps.fill) || Boolean(dynamicProps.stroke);
      const useFramerShape = animEngine === 'framer-motion' && isShape && hasDynamicShapePaint;
      const useAnimeShape =
        animEngine === 'animejs' &&
        ((isShape && hasDynamicShapePaint) || (node.tag.toLowerCase() === 'stop' && Boolean(dynamicProps.stopColor)));
      const useCssShape = animEngine === 'css' && isShape && hasDynamicShapePaint && Boolean(cssTransitionProp);

      if (useFramerShape && options.animated) {
        const animateEntries: string[] = [];
        if (dynamicProps.fill) animateEntries.push(`fill: ${dynamicProps.fill}`);
        if (dynamicProps.stroke) animateEntries.push(`stroke: ${dynamicProps.stroke}`);
        if (dynamicProps.strokeWidth) animateEntries.push(`strokeWidth: ${dynamicProps.strokeWidth}`);
        if (dynamicProps.strokeLinecap) attrLines.push(`strokeLinecap={${dynamicProps.strokeLinecap}}`);
        if (dynamicProps.strokeLinejoin) attrLines.push(`strokeLinejoin={${dynamicProps.strokeLinejoin}}`);
        attrLines.push('initial={false}');
        attrLines.push(`animate={{ ${animateEntries.join(', ')} }}`);
        attrLines.push(`transition={${options.animated.txExpr}}`);
      } else {
        const jsxDynamic = useAnimeShape ? initJsxProps : dynamicProps;
        for (const [k, exprCode] of Object.entries(jsxDynamic)) {
          attrLines.push(`${k}={${exprCode}}`);
        }
        for (const [k, staticVal] of Object.entries(directives.applyAttrs)) {
          if (Object.hasOwn(dynamicProps, k)) continue;
          attrLines.push(
            typeof staticVal === 'number'
              ? `${k}={${staticVal}}`
              : `${k}=${JSON.stringify(staticVal)}`,
          );
        }
        if (useCssShape && cssTransitionProp) {
          const styleIdx = attrLines.findIndex(item => item.startsWith('style={{'));
          if (styleIdx >= 0) {
            attrLines[styleIdx] = attrLines[styleIdx].replace(
              'style={{ ',
              `style={{ transition: ${cssTransitionProp}, `,
            );
          } else {
            attrLines.push(`style={{ transition: ${cssTransitionProp} }}`);
          }
        }
        if (useAnimeShape && options.animated?.refArrayName && options.animated.refIndex) {
          const rIdx = options.animated.refIndex.current++;
          attrLines.push(
            `ref={el => { ${options.animated.refArrayName}.current[${rIdx}] = el; }}`,
          );
          options.animated.refTargets?.push({
            index: rIdx,
            fillExpr: dynamicProps.fill,
            strokeExpr: dynamicProps.stroke,
            strokeWidthExpr: dynamicProps.strokeWidth,
            strokeLinecapExpr: dynamicProps.strokeLinecap,
            strokeLinejoinExpr: dynamicProps.strokeLinejoin,
            stopColorExpr: dynamicProps.stopColor,
            stopOpacityExpr: dynamicProps.stopOpacity,
          });
        }
      }

      const tagName = useFramerShape ? `motion.${node.tag}` : node.tag;
      const attrStr = attrLines.join(' ');
      const open = attrStr ? `${pad}<${tagName} ${attrStr}` : `${pad}<${tagName}`;
      if (node.text !== undefined && node.children.length === 0) {
        lines.push(`${open}>{${JSON.stringify(node.text)}}</${tagName}>`);
        return;
      }
      if (!node.children.length) {
        lines.push(`${open} />`);
        return;
      }
      const nextChildFilter = filter === 'defs-only' && isDef ? 'all' : filter;
      const inner = serializeSvgNodesToJsx(node.children, indent + 2, {
        ...options,
        nodeFilter: nextChildFilter,
        referencedIds: refs,
        inheritedFillNone: fillNone,
        prefixPath: nodePath,
        lookups,
        inDefinition,
      });
      if (inner) {
        lines.push(`${open}>\n${inner}\n${pad}</${tagName}>`);
      } else {
        lines.push(`${open} />`);
      }
      return;
    }

    // Legacy fallback path (preserveColors or plain standalone SVG export without layer overrides)
    const paint = isShape && options.paint ? options.paint : undefined;
    if (paint) {
      delete attrs.fill;
      delete attrs.fillOpacity;
      delete attrs.stroke;
      delete attrs.strokeOpacity;
      delete attrs.strokeWidth;
    }
    if (node.tag === 'path' && options.pathTransition) {
      attrs.style = 'transition:' + options.pathTransition + ';' + (attrs.style ?? '');
    }

    const attrLines = Object.entries(attrs)
      .map(([k, v]) =>
        formatJsxAttr(
          k,
          v,
          options.prefix,
          refs,
          paint ? (fillNone ? 'stroke' : 'fill') : false,
          options.cssPropertiesType,
        ),
      )
      .filter((item): item is string => item !== null);

    if (paint) {
      if (fillNone) {
        attrLines.push('fill="none"');
        attrLines.push(`stroke={${paint}.strokeWidth > 0 ? ${paint}.stroke : 'none'}`);
        attrLines.push(`strokeWidth={${paint}.strokeWidth}`);
      } else {
        attrLines.push(`fill={${paint}.fill} stroke={${paint}.stroke} strokeWidth={${paint}.strokeWidth}`);
      }
    }

    const attrStr = attrLines.join(' ');
    const open = attrStr ? `${pad}<${node.tag} ${attrStr}` : `${pad}<${node.tag}`;
    if (node.text !== undefined && node.children.length === 0) {
      lines.push(`${open}>{${JSON.stringify(node.text)}}</${node.tag}>`);
      return;
    }
    if (!node.children.length) {
      lines.push(`${open} />`);
      return;
    }
    const inner = serializeSvgNodesToJsx(node.children, indent + 2, {
      ...options,
      nodeFilter: filter === 'defs-only' && isDef ? 'all' : filter,
      referencedIds: refs,
      inheritedFillNone: fillNone,
      prefixPath: nodePath,
      lookups,
      inDefinition,
    });
    lines.push(`${open}>\n${inner}\n${pad}</${node.tag}>`);
  });

  return lines.join('\n');
}

export function sanitizeIdentifier(raw: string, fallback = 'SvgComponent'): string {
  const words = raw
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return fallback;
  let pascal = words.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  if (/^[0-9]/.test(pascal)) pascal = 'Component' + pascal;
  const reserved = new Set([
    'Class', 'Default', 'Function', 'Return', 'Import', 'Export', 'Switch', 'Case',
  ]);
  if (reserved.has(pascal)) pascal += 'Component';
  return pascal;
}

/**
 * Converts raw SVG markup into a React component matching SVGR with:
 * - exportType: 'named' | 'default'
 * - svgoConfig: { plugins: [] } (preserves groups, filters, gradients, IDs)
 * - typescript: true | false
 */
export function convertSvgToReactComponent(
  markup: string,
  options: {
    name?: string;
    typescript?: boolean;
    exportType?: 'named' | 'default';
  } = {},
): string | null {
  const parsed = parseSvgToGraphic(markup, options.name ?? 'ReactComponent');
  if (!parsed) return null;

  const { graphic, rootAttrs, sourceNodes } = parsed;
  const ts = options.typescript ?? true;
  const exportType = options.exportType ?? 'named';
  const requested = options.name?.trim();
  const exportName = requested
    ? sanitizeIdentifier(requested, 'ReactComponent')
    : 'ReactComponent';

  const rootAttrEntries: [string, string][] = [];
  const seen = new Set<string>();
  for (const [k, v] of Object.entries(rootAttrs)) {
    rootAttrEntries.push([k, v]);
    seen.add(k);
  }
  if (!seen.has('viewBox')) rootAttrEntries.push(['viewBox', graphic.viewBox]);
  if (!seen.has('xmlns')) rootAttrEntries.push(['xmlns', 'http://www.w3.org/2000/svg']);

  const cssType = ts ? 'React.CSSProperties' : undefined;
  const rootPropsStr = rootAttrEntries
    .map(([k, v]) => formatJsxAttr(k, v, undefined, undefined, false, cssType))
    .filter((item): item is string => item !== null)
    .map(item => `    ${item}`)
    .join('\n');

  const bodyJsx = serializeSvgNodesToJsx(sourceNodes, 4, {
    cssPropertiesType: cssType,
  });

  if (exportType === 'default') {
    const fnName = exportName === 'ReactComponent' ? 'SvgComponent' : exportName;
    return [
      ...(ts ? ['import * as React from "react";', ''] : []),
      `const ${fnName} = (props${ts ? ': React.SVGProps<SVGSVGElement>' : ''}) => (`,
      '  <svg',
      rootPropsStr,
      '    {...props}',
      '  >',
      bodyJsx,
      '  </svg>',
      ');',
      '',
      `export default ${fnName};`,
      '',
    ].join('\n');
  }

  return [
    ...(ts ? ['import * as React from "react";', ''] : []),
    `const SvgComponent = (props${ts ? ': React.SVGProps<SVGSVGElement>' : ''}) => (`,
    '  <svg',
    rootPropsStr,
    '    {...props}',
    '  >',
    bodyJsx,
    '  </svg>',
    ');',
    '',
    `export { SvgComponent as ${exportName === 'SvgComponent' ? 'ReactComponent' : exportName} };`,
    '',
  ].join('\n');
}
