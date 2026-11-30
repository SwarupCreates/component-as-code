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
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
  'pattern',
  'use',
  'title',
  'desc',
]);

const SVG_ATTR_TO_REACT: Record<string, string> = {
  'accent-height': 'accentHeight',
  'alignment-baseline': 'alignmentBaseline',
  'arabic-form': 'arabicForm',
  'baseline-shift': 'baselineShift',
  'cap-height': 'capHeight',
  'clip-path': 'clipPath',
  'clip-rule': 'clipRule',
  'color-interpolation': 'colorInterpolation',
  'color-interpolation-filters': 'colorInterpolationFilters',
  'color-profile': 'colorProfile',
  'color-rendering': 'colorRendering',
  'dominant-baseline': 'dominantBaseline',
  'enable-background': 'enableBackground',
  'fill-opacity': 'fillOpacity',
  'fill-rule': 'fillRule',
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
  'horiz-adv-x': 'horizAdvX',
  'horiz-origin-x': 'horizOriginX',
  'image-rendering': 'imageRendering',
  'letter-spacing': 'letterSpacing',
  'lighting-color': 'lightingColor',
  'marker-end': 'markerEnd',
  'marker-mid': 'markerMid',
  'marker-start': 'markerStart',
  'overline-position': 'overlinePosition',
  'overline-thickness': 'overlineThickness',
  'paint-order': 'paintOrder',
  'panose-1': 'panose1',
  'pointer-events': 'pointerEvents',
  'rendering-intent': 'renderingIntent',
  'shape-rendering': 'shapeRendering',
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
  'text-anchor': 'textAnchor',
  'text-decoration': 'textDecoration',
  'text-rendering': 'textRendering',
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
  'word-spacing': 'wordSpacing',
  'writing-mode': 'writingMode',
  'x-height': 'xHeight',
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
  class: 'className',
  tabindex: 'tabIndex',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  patternunits: 'patternUnits',
  patterntransform: 'patternTransform',
  patterncontentunits: 'patternContentUnits',
  clippathunits: 'clipPathUnits',
  maskunits: 'maskUnits',
  maskcontentunits: 'maskContentUnits',
  spreadmethod: 'spreadMethod',
  preserveaspectratio: 'preserveAspectRatio',
  viewbox: 'viewBox',
};

const TAG_CASE_MAP: Record<string, string> = {
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  clippath: 'clipPath',
};

const NUMERIC_SVG_ATTRS = new Set([
  'strokeWidth',
  'strokeMiterlimit',
  'strokeOpacity',
  'fillOpacity',
  'stopOpacity',
  'opacity',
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
  'tabIndex',
]);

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
  return prop.trim().toLowerCase().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

export function parseInlineStyleString(styleStr: string): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const part of styleStr.split(';')) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const key = cssPropToCamel(part.slice(0, colon));
    const val = part.slice(colon + 1).trim();
    if (!key || !val) continue;
    out[key] = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
  }
  return out;
}

function isSafeAttrValue(name: string, value: string): boolean {
  const lowerName = name.toLowerCase();
  if (lowerName.startsWith('on')) return false;
  if (
    (lowerName === 'href' || lowerName === 'xlink:href') &&
    /^\s*(javascript|data|vbscript):/i.test(value)
  ) {
    return false;
  }
  return true;
}

function collectElementNodes(el: Element): SvgNode | null {
  const tagLower = el.tagName.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(tagLower) || tagLower === 'svg') return null;

  const attrs: Record<string, string> = {};
  for (const attr of Array.from(el.attributes)) {
    if (!isSafeAttrValue(attr.name, attr.value)) continue;
    attrs[mapSvgAttrName(attr.name)] = attr.value;
  }

  const children: SvgNode[] = [];
  for (const child of Array.from(el.children)) {
    const parsed = collectElementNodes(child);
    if (parsed) children.push(parsed);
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
): { graphic: SvgGraphic; rootAttrs: Record<string, string> } | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(markup, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  const svg = doc.querySelector('svg');
  if (parserError || !svg) return null;

  const rootAttrs: Record<string, string> = {};
  for (const attr of Array.from(svg.attributes)) {
    if (!isSafeAttrValue(attr.name, attr.value)) continue;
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
  return {
    rootAttrs,
    graphic: {
      name,
      style: 'outlined',
      filled: false,
      viewBox,
      paths,
      nodes,
      preserveColors: true,
      rawWidth: Number.isFinite(rawW) && rawW > 0 ? rawW : undefined,
      rawHeight: Number.isFinite(rawH) && rawH > 0 ? rawH : undefined,
    },
  };
}

function formatJsxAttr(key: string, value: string): string {
  if (key === 'style') {
    const styleObj = parseInlineStyleString(value);
    return `style={${JSON.stringify(styleObj)}}`;
  }
  if (NUMERIC_SVG_ATTRS.has(key) && /^-?\d+(\.\d+)?$/.test(value.trim())) {
    return `${key}={${Number(value.trim())}}`;
  }
  return `${key}=${JSON.stringify(value)}`;
}

export function serializeSvgNodesToJsx(
  nodes: SvgNode[],
  indent = 4,
  overrideAttrs?: { fill?: string; stroke?: string; strokeWidth?: number },
): string {
  const pad = ' '.repeat(indent);
  return nodes
    .map(node => {
      const attrs = { ...node.attrs };
      const isShape =
        node.tag === 'path' ||
        node.tag === 'circle' ||
        node.tag === 'rect' ||
        node.tag === 'ellipse' ||
        node.tag === 'polygon' ||
        node.tag === 'polyline' ||
        node.tag === 'line';
      if (overrideAttrs && isShape) {
        if (overrideAttrs.fill !== undefined) attrs.fill = overrideAttrs.fill;
        if (overrideAttrs.stroke !== undefined) attrs.stroke = overrideAttrs.stroke;
        if (overrideAttrs.strokeWidth !== undefined) {
          attrs.strokeWidth = String(overrideAttrs.strokeWidth);
        }
      }

      const attrStr = Object.entries(attrs)
        .map(([k, v]) => formatJsxAttr(k, v))
        .join(' ');
      const open = attrStr ? `${pad}<${node.tag} ${attrStr}` : `${pad}<${node.tag}`;
      if (!node.children.length) {
        return `${open} />`;
      }
      const inner = serializeSvgNodesToJsx(node.children, indent + 2, overrideAttrs);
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
  let pascal = words
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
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
 * - svgoConfig: { plugins: [] } (no destructive path/group optimization)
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
  const parsed = parseSvgToGraphic(markup, options.name ?? 'icon');
  if (!parsed) return null;

  const { graphic, rootAttrs } = parsed;
  const ts = options.typescript ?? true;
  const exportType = options.exportType ?? 'named';
  const exportName = sanitizeIdentifier(options.name ?? 'ReactComponent', 'ReactComponent');

  const rootAttrEntries: [string, string][] = [];
  const seen = new Set<string>();
  for (const [k, v] of Object.entries(rootAttrs)) {
    rootAttrEntries.push([k, v]);
    seen.add(k);
  }
  if (!seen.has('viewBox')) rootAttrEntries.push(['viewBox', graphic.viewBox]);
  if (!seen.has('fill')) rootAttrEntries.push(['fill', 'none']);
  if (!seen.has('xmlns')) rootAttrEntries.push(['xmlns', 'http://www.w3.org/2000/svg']);

  const rootPropsStr = rootAttrEntries
    .map(([k, v]) => `    ${formatJsxAttr(k, v)}`)
    .join('\n');

  const bodyJsx = serializeSvgNodesToJsx(graphic.nodes ?? [], 4);

  if (ts) {
    const header = `import * as React from "react";\nimport type { SVGProps } from "react";\n\n`;
    const fn =
      `const SvgComponent = (props: SVGProps<SVGSVGElement>) => (\n` +
      `  <svg\n` +
      `${rootPropsStr}\n` +
      `    {...props}\n` +
      `  >\n` +
      `${bodyJsx}\n` +
      `  </svg>\n` +
      `);\n\n`;
    const footer =
      exportType === 'named'
        ? `export { SvgComponent as ${exportName === 'SvgComponent' ? 'ReactComponent' : exportName} };\n`
        : `export default SvgComponent;\n`;
    return header + fn + footer;
  }

  const fnJsx =
    `const SvgComponent = (props) => (\n` +
    `  <svg\n` +
    `${rootPropsStr}\n` +
    `    {...props}\n` +
    `  >\n` +
    `${bodyJsx}\n` +
    `  </svg>\n` +
    `);\n\n`;
  const footerJsx =
    exportType === 'named'
      ? `export { SvgComponent as ${exportName === 'SvgComponent' ? 'ReactComponent' : exportName} };\n`
      : `export default SvgComponent;\n`;
  return fnJsx + footerJsx;
}
