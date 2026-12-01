import type { SvgGraphic, SvgNode } from './types';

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
const SHAPE_TAGS = new Set(['path', 'circle', 'rect', 'ellipse', 'polygon', 'polyline', 'line']);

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

function cssPropToCamel(prop: string): string {
  const trimmed = prop.trim();
  if (trimmed.startsWith('--')) return trimmed;
  return trimmed.toLowerCase().replace(/^-([a-z])/, (_, c: string) => c.toUpperCase()).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

function splitCssDeclarations(styleStr: string): string[] {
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

export function parseInlineStyleString(
  styleStr: string,
  overridePaint: 'none' | 'fill' | 'stroke' | false = false,
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const part of splitCssDeclarations(styleStr)) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const key = cssPropToCamel(part.slice(0, colon));
    const val = part.slice(colon + 1).trim();
    if (!key || !val) continue;
    if (/expression\s*\(|javascript:|vbscript:/i.test(val)) continue;
    if (overridePaint && (key === 'fill' || key === 'stroke' || key === 'strokeWidth')) continue;
    out[key] = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
  }
  return out;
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

  return {
    rootAttrs,
    sourceNodes: nodes,
    graphic: {
      name,
      style: 'outlined',
      filled: false,
      viewBox,
      paths,
      nodes: Object.keys(presentation).length
        ? [{ tag: 'g', attrs: presentation, children: nodes }]
        : nodes,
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
  overridePaint: 'none' | 'fill' | 'stroke' | false = false,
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

export function serializeSvgNodesToJsx(
  nodes: SvgNode[],
  indent = 4,
  options: {
    paint?: string;
    prefix?: string;
    pathTransition?: string;
    referencedIds?: Set<string>;
    inheritedFillNone?: boolean;
    cssPropertiesType?: string;
  } = {},
): string {
  const pad = ' '.repeat(indent);
  const refs = options.referencedIds ?? collectReferencedIds(nodes);
  const inheritedNone = options.inheritedFillNone ?? false;

  return nodes
    .map(node => {
      if (node.tag === '#text') {
        return `${pad}{${JSON.stringify(node.text ?? '')}}`;
      }

      const fillNone = resolveNodeFillNone(node, inheritedNone);
      const attrs = { ...node.attrs };
      const isShape = SHAPE_TAGS.has(node.tag);
      const paint = isShape && options.paint ? options.paint : undefined;
      const origStrokeWidth = attrs.strokeWidth;

      if (paint) {
        delete attrs.fill;
        delete attrs.stroke;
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
          attrLines.push(`stroke={${paint}.strokeWidth > 0 ? ${paint}.stroke : ${paint}.fill}`);
          if (origStrokeWidth !== undefined) {
            const fallbackSw = /^-?\d+(\.\d+)?$/.test(origStrokeWidth.trim())
              ? Number(origStrokeWidth.trim())
              : JSON.stringify(origStrokeWidth);
            attrLines.push(`strokeWidth={${paint}.strokeWidth > 0 ? ${paint}.strokeWidth : ${fallbackSw}}`);
          } else {
            attrLines.push(`strokeWidth={${paint}.strokeWidth > 0 ? ${paint}.strokeWidth : undefined}`);
          }
        } else {
          attrLines.push(`fill={${paint}.fill} stroke={${paint}.stroke} strokeWidth={${paint}.strokeWidth}`);
        }
      }

      const attrStr = attrLines.join(' ');
      const open = attrStr ? `${pad}<${node.tag} ${attrStr}` : `${pad}<${node.tag}`;
      if (node.text !== undefined && node.children.length === 0) {
        return `${open}>{${JSON.stringify(node.text)}}</${node.tag}>`;
      }
      if (!node.children.length) {
        return `${open} />`;
      }
      const inner = serializeSvgNodesToJsx(node.children, indent + 2, {
        ...options,
        referencedIds: refs,
        inheritedFillNone: fillNone,
      });
      return `${open}>\n${inner}\n${pad}</${node.tag}>`;
    })
    .join('\n');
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
