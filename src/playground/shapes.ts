import {
  clamp,
  resolveLayerProps,
  type ComponentState,
  type LayerBase,
  type LayerProps,
  type ShapeType,
} from './types';
import { roundedGeometry, cornerNodes } from './corners';
import type { VectorGeometry } from './types';
import { compileSubpath, compileVectorPath } from './vectorPath';

export type ShapeCategory = 'all' | 'basic' | 'polygons' | 'lines' | 'geometric';

export type ShapeEditableCapabilities = {
  fill: boolean;
  cornerRadius: boolean;
  polygonSides?: boolean;
  starPoints?: boolean;
  innerRadius?: boolean;
  ringThickness?: boolean;
  arcAngles?: boolean;
  skew?: boolean;
  endpoints?: boolean;
  curveControl?: boolean;
};

export type ShapeDefinition = {
  type: ShapeType;
  name: string;
  layerBaseName: string;
  category: Exclude<ShapeCategory, 'all'>;
  keywords: string[];
  renderAs: 'box' | 'svg';
  isOpenPath?: boolean;
  fillRule?: 'nonzero' | 'evenodd';
  fixedCornerRadius?: 'half-min';
  defaultProps: LayerProps;
  editable: ShapeEditableCapabilities;
};

export const SHAPE_CATEGORIES: ReadonlyArray<{
  id: ShapeCategory;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'basic', label: 'Basic' },
  { id: 'polygons', label: 'Polygons' },
  { id: 'lines', label: 'Lines & curves' },
  { id: 'geometric', label: 'Geometric' },
];

// Creation only. Legacy resolution and template defaults must not recolor saved layers.
export function closedArtworkPaint(): Partial<LayerProps> {
  const fill = '#EEEEEE', stroke = '#000000';
  return {
    fill, stroke, strokeAlignment: 'center', opacity: 1, fillOpacity: 1, strokeOpacity: 1,
    fillPaint: { kind: 'solid', color: fill, opacity: 1 },
    strokePaint: { kind: 'solid', color: stroke, opacity: 1 },
  };
}

const DEFAULT_FILL = '#f4e3d4';
const DEFAULT_STROKE = '#963d22';

function makeProps(overrides: Partial<LayerProps>): LayerProps {
  return {
    x: 0,
    y: 0,
    width: 112,
    height: 112,
    rotation: 0,
    scale: 1,
    fill: DEFAULT_FILL,
    fillOpacity: 1,
    stroke: DEFAULT_STROKE,
    strokeOpacity: 1,
    strokeWidth: 2,
    cornerRadius: 0,
    ...overrides,
  };
}

export const SHAPE_DEFINITIONS: readonly ShapeDefinition[] = [
  // Basic shapes (12)
  {
    type: 'rectangle',
    name: 'Rectangle',
    layerBaseName: 'Rectangle',
    category: 'basic',
    keywords: ['rect', 'box', 'card', 'panel', 'frame'],
    renderAs: 'box',
    defaultProps: makeProps({ width: 148, height: 96, cornerRadius: 0 }),
    editable: { fill: true, cornerRadius: true },
  },
  {
    type: 'rounded-rectangle',
    name: 'Rounded rectangle',
    layerBaseName: 'Rounded rectangle',
    category: 'basic',
    keywords: ['rect', 'rounded', 'card', 'button', 'box'],
    renderAs: 'box',
    defaultProps: makeProps({ width: 148, height: 96, cornerRadius: 20 }),
    editable: { fill: true, cornerRadius: true },
  },
  {
    type: 'square',
    name: 'Square',
    layerBaseName: 'Square',
    category: 'basic',
    keywords: ['box', 'tile', 'quad', 'equal'],
    renderAs: 'box',
    defaultProps: makeProps({ width: 112, height: 112, cornerRadius: 0 }),
    editable: { fill: true, cornerRadius: true },
  },
  {
    type: 'rounded-square',
    name: 'Rounded square',
    layerBaseName: 'Rounded square',
    category: 'basic',
    keywords: ['squircle', 'tile', 'app icon', 'rounded', 'box'],
    renderAs: 'box',
    defaultProps: makeProps({ width: 112, height: 112, cornerRadius: 22 }),
    editable: { fill: true, cornerRadius: true },
  },
  {
    type: 'circle',
    name: 'Circle',
    layerBaseName: 'Circle',
    category: 'basic',
    keywords: ['round', 'dot', 'disk', 'disc', 'orb', 'badge'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 112, height: 112 }),
    editable: { fill: true, cornerRadius: false },
  },
  {
    type: 'ellipse',
    name: 'Ellipse',
    layerBaseName: 'Ellipse',
    category: 'basic',
    keywords: ['oval', 'round', 'shadow'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 148, height: 92 }),
    editable: { fill: true, cornerRadius: false },
  },
  {
    type: 'triangle',
    name: 'Triangle',
    layerBaseName: 'Triangle',
    category: 'basic',
    keywords: ['play', 'delta', 'pyramid', 'cone', '3-sided'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 116, height: 102 }),
    editable: { fill: true, cornerRadius: false },
  },
  {
    type: 'right-triangle',
    name: 'Right triangle',
    layerBaseName: 'Right triangle',
    category: 'basic',
    keywords: ['corner', 'wedge', '90', 'slope'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 112, height: 112 }),
    editable: { fill: true, cornerRadius: false },
  },
  {
    type: 'diamond',
    name: 'Diamond',
    layerBaseName: 'Diamond',
    category: 'basic',
    keywords: ['gem', 'kite', 'crystal', 'lozenge'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 104, height: 124 }),
    editable: { fill: true, cornerRadius: false },
  },
  {
    type: 'rhombus',
    name: 'Rhombus',
    layerBaseName: 'Rhombus',
    category: 'basic',
    keywords: ['slant', 'lozenge', 'isometric', 'tilt'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 116, height: 96, skew: 26 }),
    editable: { fill: true, cornerRadius: false, skew: true },
  },
  {
    type: 'parallelogram',
    name: 'Parallelogram',
    layerBaseName: 'Parallelogram',
    category: 'basic',
    keywords: ['skew', 'italic', 'slant', 'stripe'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 148, height: 86, skew: 22 }),
    editable: { fill: true, cornerRadius: false, skew: true },
  },
  {
    type: 'trapezoid',
    name: 'Trapezoid',
    layerBaseName: 'Trapezoid',
    category: 'basic',
    keywords: ['trapezium', 'pedestal', 'wedge', 'keystone'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 144, height: 92, skew: 20 }),
    editable: { fill: true, cornerRadius: false, skew: true },
  },

  // Polygons (5)
  {
    type: 'pentagon',
    name: 'Pentagon',
    layerBaseName: 'Pentagon',
    category: 'polygons',
    keywords: ['5-sided', 'polygon', 'house', 'shield'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 114, height: 110, sides: 5 }),
    editable: { fill: true, cornerRadius: false, polygonSides: true },
  },
  {
    type: 'hexagon',
    name: 'Hexagon',
    layerBaseName: 'Hexagon',
    category: 'polygons',
    keywords: ['6-sided', 'polygon', 'honeycomb', 'nut', 'bolt'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 112, height: 116, sides: 6 }),
    editable: { fill: true, cornerRadius: false, polygonSides: true },
  },
  {
    type: 'octagon',
    name: 'Octagon',
    layerBaseName: 'Octagon',
    category: 'polygons',
    keywords: ['8-sided', 'polygon', 'stop', 'badge'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 112, height: 112, sides: 8 }),
    editable: { fill: true, cornerRadius: false, polygonSides: true },
  },
  {
    type: 'star-5',
    name: 'Five-point star',
    layerBaseName: 'Star',
    category: 'polygons',
    keywords: ['star', 'rating', 'favorite', 'sparkle', '5'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 116, height: 112, points: 5, innerRadius: 42 }),
    editable: { fill: true, cornerRadius: false, starPoints: true, innerRadius: true },
  },
  {
    type: 'star-6',
    name: 'Six-point star',
    layerBaseName: 'Six-point star',
    category: 'polygons',
    keywords: ['star', 'burst', 'asterisk', '6', 'seal'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 116, height: 116, points: 6, innerRadius: 52 }),
    editable: { fill: true, cornerRadius: false, starPoints: true, innerRadius: true },
  },

  // Lines and curves (6)
  {
    type: 'line-horizontal',
    name: 'Horizontal line',
    layerBaseName: 'Horizontal line',
    category: 'lines',
    keywords: ['divider', 'rule', 'hr', 'dash', 'stroke'],
    renderAs: 'svg',
    isOpenPath: true,
    defaultProps: makeProps({
      width: 148,
      height: 32,
      strokeWidth: 4,
      lineX1: 4,
      lineY1: 50,
      lineX2: 96,
      lineY2: 50,
    }),
    editable: { fill: false, cornerRadius: false, endpoints: true },
  },
  {
    type: 'line-vertical',
    name: 'Vertical line',
    layerBaseName: 'Vertical line',
    category: 'lines',
    keywords: ['divider', 'separator', 'bar', 'rule', 'stroke'],
    renderAs: 'svg',
    isOpenPath: true,
    defaultProps: makeProps({
      width: 32,
      height: 148,
      strokeWidth: 4,
      lineX1: 50,
      lineY1: 4,
      lineX2: 50,
      lineY2: 96,
    }),
    editable: { fill: false, cornerRadius: false, endpoints: true },
  },
  {
    type: 'line-diagonal',
    name: 'Diagonal line',
    layerBaseName: 'Diagonal line',
    category: 'lines',
    keywords: ['slash', 'slope', 'stroke', 'vector'],
    renderAs: 'svg',
    isOpenPath: true,
    defaultProps: makeProps({
      width: 116,
      height: 116,
      strokeWidth: 4,
      lineX1: 8,
      lineY1: 92,
      lineX2: 92,
      lineY2: 8,
    }),
    editable: { fill: false, cornerRadius: false, endpoints: true },
  },
  {
    type: 'curved-line',
    name: 'Curved line',
    layerBaseName: 'Curved line',
    category: 'lines',
    keywords: ['bezier', 'quadratic', 'arch', 'wave', 'spline'],
    renderAs: 'svg',
    isOpenPath: true,
    defaultProps: makeProps({
      width: 140,
      height: 88,
      strokeWidth: 4,
      lineX1: 8,
      lineY1: 82,
      lineX2: 92,
      lineY2: 82,
      curveCx: 50,
      curveCy: 6,
    }),
    editable: { fill: false, cornerRadius: false, endpoints: true, curveControl: true },
  },
  {
    type: 'arc',
    name: 'Arc',
    layerBaseName: 'Arc',
    category: 'lines',
    keywords: ['loader', 'spinner', 'gauge', 'ring', 'progress'],
    renderAs: 'svg',
    isOpenPath: true,
    defaultProps: makeProps({
      width: 112,
      height: 112,
      strokeWidth: 5,
      arcStart: -140,
      arcSweep: 220,
    }),
    editable: { fill: false, cornerRadius: false, arcAngles: true },
  },
  {
    type: 'arrow',
    name: 'Arrow',
    layerBaseName: 'Arrow',
    category: 'lines',
    keywords: ['pointer', 'direction', 'next', 'chevron', 'vector'],
    renderAs: 'svg',
    isOpenPath: true,
    defaultProps: makeProps({
      width: 148,
      height: 48,
      strokeWidth: 4,
      lineX1: 6,
      lineY1: 50,
      lineX2: 94,
      lineY2: 50,
    }),
    editable: { fill: false, cornerRadius: false, endpoints: true },
  },

  // Additional geometric shapes (4) — Sphere deferred pending editable gradient stops across engines
  {
    type: 'pill',
    name: 'Pill / Capsule',
    layerBaseName: 'Pill',
    category: 'geometric',
    keywords: ['capsule', 'badge', 'tag', 'chip', 'button'],
    renderAs: 'box',
    fixedCornerRadius: 'half-min',
    defaultProps: makeProps({ width: 148, height: 56, cornerRadius: 28 }),
    editable: { fill: true, cornerRadius: false },
  },
  {
    type: 'semicircle',
    name: 'Semicircle',
    layerBaseName: 'Semicircle',
    category: 'geometric',
    keywords: ['half', 'dome', 'arch', 'hemisphere'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 140, height: 74 }),
    editable: { fill: true, cornerRadius: false },
  },
  {
    type: 'ring',
    name: 'Ring / Donut',
    layerBaseName: 'Ring',
    category: 'geometric',
    keywords: ['donut', 'doughnut', 'circle', 'o', 'track'],
    renderAs: 'svg',
    fillRule: 'evenodd',
    defaultProps: makeProps({ width: 116, height: 116, ringThickness: 34 }),
    editable: { fill: true, cornerRadius: false, ringThickness: true },
  },
  {
    type: 'cross',
    name: 'Cross / Plus',
    layerBaseName: 'Cross',
    category: 'geometric',
    keywords: ['plus', 'add', 'medical', 'x'],
    renderAs: 'svg',
    defaultProps: makeProps({ width: 112, height: 112, ringThickness: 34 }),
    editable: { fill: true, cornerRadius: false, ringThickness: true },
  },
];

export const SHAPE_REGISTRY: Record<ShapeType, ShapeDefinition> = Object.fromEntries(
  SHAPE_DEFINITIONS.map(def => [def.type, def]),
) as Record<ShapeType, ShapeDefinition>;

export function isShapeType(value: unknown): value is ShapeType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SHAPE_REGISTRY, value);
}

export function resolveShapeType(layer?: Pick<LayerBase, 'kind' | 'shapeType'> | null): ShapeType {
  if (layer?.shapeType && isShapeType(layer.shapeType)) {
    return layer.shapeType;
  }
  return 'rectangle';
}

export function getShapeDefinition(shapeType: ShapeType | undefined): ShapeDefinition {
  return SHAPE_REGISTRY[shapeType && isShapeType(shapeType) ? shapeType : 'rectangle'];
}

export function isBoxShape(shapeType: ShapeType | undefined): boolean {
  return getShapeDefinition(shapeType).renderAs === 'box';
}

export function shapeSupportsStrokeJoin(type: ShapeType, props: LayerProps): boolean {
  const shape = getShapeDefinition(type);
  if (shape.renderAs === 'box') return resolveEffectiveCornerRadius(type, props) <= 0.1;
  return type === 'arrow' || !shape.isOpenPath && type !== 'circle' && type !== 'ellipse' && type !== 'ring';
}

export function needsVectorStrokeJoin(states: ComponentState[], layer: Pick<LayerBase, 'id' | 'shapeType' | 'kind'>): boolean {
  if (layer.kind !== 'shape' || !isBoxShape(resolveShapeType(layer))) return false;
  return states.some(state => {
    if (state.layers[layer.id]?.cornerRadii || state.layers[layer.id]?.cornerSmoothing !== undefined || state.layers[layer.id]?.strokeAlignment) return true;
    const join = state.layers[layer.id]?.strokeLinejoin;
    // Legacy boxes without a named shape used CSS borders even when their stored defaults included round.
    return join === 'bevel' || join === 'round' && (Boolean(layer.shapeType) || !state.isBase);
  });
}

export function buildLayerVectorGeometry(layer: LayerBase, props: LayerProps, normalizeCubics = false) {
  if (layer.kind === 'path') {
    return { ...compileVectorPath(props.pathGeometry ?? layer.geometry, normalizeCubics), preserveAspectRatio: 'none', minimumStroke: 0 };
  }
  const geometry = buildShapeSvgPath(resolveShapeType(layer), props);
  return { ...geometry, openD: '', preserveAspectRatio: undefined, minimumStroke: geometry.isOpen ? 1 : 0 };
}

export function resolveShapeLayerProps(
  states: ComponentState[],
  stateIndex: number,
  layer: Pick<LayerBase, 'id' | 'kind' | 'shapeType'>,
): LayerProps {
  const baseResolved = resolveLayerProps(states, stateIndex, layer.id);
  if (layer.kind !== 'shape') return baseResolved;
  const def = getShapeDefinition(resolveShapeType(layer));
  return {
    ...def.defaultProps,
    ...(needsVectorStrokeJoin(states, layer) ? { strokeLinejoin: 'miter' as const } : {}),
    ...baseResolved,
  };
}

export function supportsStrokeAlignment(layer: LayerBase, props: LayerProps) {
  if (layer.kind === 'path') {
    const paths = (props.pathGeometry ?? layer.geometry).subpaths;
    return paths.length > 0 && paths.every(path => path.closed);
  }
  return layer.kind === 'text' || (layer.kind === 'shape' && !getShapeDefinition(resolveShapeType(layer)).isOpenPath);
}

// Only the drawing pass sees the expanded pen. The mask keeps one half.
export function resolveRenderedLayerProps(states: ComponentState[], index: number, layer: LayerBase) {
  let props = resolveShapeLayerProps(states, index, layer);
  if (states.some(state => state.layers[layer.id]?.cornerRadii || state.layers[layer.id]?.cornerSmoothing !== undefined)) {
    props = {...props, cornerRadii:props.cornerRadii ?? {},
      cornerRadius:cornerRadiusValue(layer,props)};
    if (layer.kind === 'path') {
      const pathGeometry=props.pathGeometry ?? layer.geometry;
      props.pathGeometry=roundedGeometry(pathGeometry,{...props,pathGeometry});
    }
  }
  if (!props.strokeAlignment || layer.kind === 'text' || !supportsStrokeAlignment(layer, props)) return props;
  if (props.strokeAlignment === 'center') return props;
  return { ...props, strokeWidth: props.strokeWidth * 2,
    strokeGapLength: props.strokeGapLength ?? (props.strokePattern === 'dotted' ? Math.max(2, props.strokeWidth * 2) : undefined) };
}

export function resolveEffectiveCornerRadius(shapeType: ShapeType | undefined, props: LayerProps): number {
  const def = getShapeDefinition(shapeType);
  if (def.fixedCornerRadius === 'half-min') {
    return Math.round(Math.min(props.width, props.height) / 2);
  }
  return props.cornerRadius;
}

const fmt = (v: number): number => Number(v.toFixed(2));

function buildFittedPolygonPoints(
  count: number,
  ix: number,
  iy: number,
  iw: number,
  ih: number,
  angleOffsetRad: number,
): Array<[number, number]> {
  const raw: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    const theta = angleOffsetRad + (i * Math.PI * 2) / count;
    raw.push([Math.cos(theta), Math.sin(theta)]);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [rx, ry] of raw) {
    minX = Math.min(minX, rx);
    maxX = Math.max(maxX, rx);
    minY = Math.min(minY, ry);
    maxY = Math.max(maxY, ry);
  }
  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);
  return raw.map(([rx, ry]) => [
    fmt(ix + ((rx - minX) / spanX) * iw),
    fmt(iy + ((ry - minY) / spanY) * ih),
  ]);
}

function buildFittedStarPoints(
  points: number,
  innerRatioPct: number,
  ix: number,
  iy: number,
  iw: number,
  ih: number,
): Array<[number, number]> {
  const count = clamp(Math.round(points), 3, 12);
  const innerR = clamp(innerRatioPct, 15, 85) / 100;
  const raw: Array<[number, number]> = [];
  for (let i = 0; i < count * 2; i++) {
    const r = i % 2 === 0 ? 1 : innerR;
    const theta = -Math.PI / 2 + (i * Math.PI) / count;
    raw.push([Math.cos(theta) * r, Math.sin(theta) * r]);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [rx, ry] of raw) {
    minX = Math.min(minX, rx);
    maxX = Math.max(maxX, rx);
    minY = Math.min(minY, ry);
    maxY = Math.max(maxY, ry);
  }
  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);
  return raw.map(([rx, ry]) => [
    fmt(ix + ((rx - minX) / spanX) * iw),
    fmt(iy + ((ry - minY) / spanY) * ih),
  ]);
}

function pointsToPath(pts: Array<[number, number]>): string {
  return pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ') + ' Z';
}

export type ShapeSvgGeometry = {
  viewBox: string;
  d: string;
  isOpen: boolean;
  fillRule: 'nonzero' | 'evenodd';
};

export function cornerRadiusValue(layer: LayerBase, props: LayerProps) {
  return props.cornerRadii || layer.kind === 'shape' && getShapeDefinition(resolveShapeType(layer)).editable.cornerRadius
    ? props.cornerRadius : 0;
}

// Reuse the canonical M/L/H/V perimeter. Curved primitives stay untouched.
function polygonGeometry(type: ShapeType, props: LayerProps): VectorGeometry | undefined {
  if (!getShapeDefinition(type).editable.cornerRadius &&
      !['triangle','right-triangle','diamond','rhombus','parallelogram','trapezoid','pentagon','hexagon','octagon','star-5','star-6','cross'].includes(type)) return;
  const d = primitivePath(type,{...props,cornerRadius:0}).d;
  let x=0,y=0;
  const points=Array.from(d.matchAll(/([MLHV]) ([^ ]+)(?: ([\d.-]+))?/g),([,command,a,b])=>{
    if(command !== 'V') x=Number(a);
    if(command !== 'H') y=Number(b ?? a);
    return {x,y:-y};
  });
  if(points.length<3 || points.some(p=>!Number.isFinite(p.x+p.y)))return;
  const key=type+'-'+points.length;
  return {width:props.width,height:props.height,fillRule:'nonzero',subpaths:[{id:key,closed:true,
    anchors:points.map((p,i)=>({...p,id:key+'-'+i,handleMode:'corner'}))}]};
}

export function cornerFields(layer:LayerBase,props:LayerProps) {
  const type=resolveShapeType(layer);
  const shape=layer.kind==='shape';
  const geometry=shape ? polygonGeometry(type,props) : layer.kind==='path' ? props.pathGeometry ?? layer.geometry : undefined;
  if(!geometry)return [];
  const box=shape && getShapeDefinition(type).editable.cornerRadius;
  return geometry.subpaths.flatMap(cornerNodes).map(({p},i)=>({
    id:p.id,
    label:box ? ['Top left','Top right','Bottom right','Bottom left'][i]
      : shape && type.startsWith('star') ? (i%2?'Inner ':'Outer ')+(1+Math.floor(i/2)) : 'Vertex '+(i+1),
    x:shape ? p.x-props.width/2 : p.x*props.width/(geometry.width||1),
    y:shape ? p.y+props.height/2 : p.y*props.height/(geometry.height||1),
  }));
}

export function buildShapeSvgPath(type: ShapeType, props: LayerProps): ShapeSvgGeometry {
  if (props.cornerRadii) {
    const geometry=polygonGeometry(type,props);
    if(geometry) return {viewBox:'0 0 '+fmt(Math.max(8,props.width))+' '+fmt(Math.max(8,props.height)),
      d:compileSubpath(roundedGeometry(geometry,props).subpaths[0],true),isOpen:false,fillRule:'nonzero'};
  }
  return primitivePath(type,props);
}

function primitivePath(
  shapeType: ShapeType,
  props: LayerProps,
): ShapeSvgGeometry {
  const def = getShapeDefinition(shapeType);
  const w = Math.max(8, props.width);
  const h = Math.max(8, props.height);
  const viewBox = `0 0 ${fmt(w)} ${fmt(h)}`;
  const effectiveStroke = def.isOpenPath ? Math.max(1, props.strokeWidth) : Math.max(0, props.strokeWidth);
  const pad = props.strokeAlignment && !def.isOpenPath ? 0 : Math.min(effectiveStroke / 2, Math.min(w, h) * 0.3);
  const ix = fmt(pad);
  const iy = fmt(pad);
  const iw = fmt(Math.max(2, w - pad * 2));
  const ih = fmt(Math.max(2, h - pad * 2));
  const rEdge = fmt(ix + iw);
  const bEdge = fmt(iy + ih);
  const cx = fmt(w / 2);
  const cy = fmt(h / 2);

  switch (shapeType) {
    case 'rectangle':
    case 'rounded-rectangle':
    case 'square':
    case 'rounded-square':
    case 'pill': {
      const r = clamp(
        resolveEffectiveCornerRadius(shapeType, props),
        0,
        Math.min(iw, ih) / 2,
      );
      if (r <= 0.1) {
        return {
          viewBox,
          d: `M ${ix} ${iy} H ${rEdge} V ${bEdge} H ${ix} Z`,
          isOpen: false,
          fillRule: 'nonzero',
        };
      }
      const rr = fmt(r);
      return {
        viewBox,
        d:
          `M ${fmt(ix + rr)} ${iy} H ${fmt(rEdge - rr)} ` +
          `A ${rr} ${rr} 0 0 1 ${rEdge} ${fmt(iy + rr)} V ${fmt(bEdge - rr)} ` +
          `A ${rr} ${rr} 0 0 1 ${fmt(rEdge - rr)} ${bEdge} H ${fmt(ix + rr)} ` +
          `A ${rr} ${rr} 0 0 1 ${ix} ${fmt(bEdge - rr)} V ${fmt(iy + rr)} ` +
          `A ${rr} ${rr} 0 0 1 ${fmt(ix + rr)} ${iy} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };
    }

    case 'circle':
    case 'ellipse': {
      const rx = fmt(iw / 2);
      const ry = fmt(ih / 2);
      return {
        viewBox,
        d: `M ${cx} ${iy} A ${rx} ${ry} 0 1 0 ${cx} ${bEdge} A ${rx} ${ry} 0 1 0 ${cx} ${iy} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };
    }

    case 'triangle':
      return {
        viewBox,
        d: `M ${cx} ${iy} L ${rEdge} ${bEdge} L ${ix} ${bEdge} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };

    case 'right-triangle':
      return {
        viewBox,
        d: `M ${ix} ${iy} L ${rEdge} ${bEdge} L ${ix} ${bEdge} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };

    case 'diamond':
      return {
        viewBox,
        d: `M ${cx} ${iy} L ${rEdge} ${cy} L ${cx} ${bEdge} L ${ix} ${cy} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };

    case 'rhombus':
    case 'parallelogram': {
      const skewPct = clamp(props.skew ?? def.defaultProps.skew ?? 22, 2, 45) / 100;
      const dx = fmt(iw * skewPct);
      return {
        viewBox,
        d: `M ${fmt(ix + dx)} ${iy} L ${rEdge} ${iy} L ${fmt(rEdge - dx)} ${bEdge} L ${ix} ${bEdge} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };
    }

    case 'trapezoid': {
      const insetPct = clamp(props.skew ?? def.defaultProps.skew ?? 20, 0, 42) / 100;
      const dx = fmt(iw * insetPct);
      return {
        viewBox,
        d: `M ${fmt(ix + dx)} ${iy} L ${fmt(rEdge - dx)} ${iy} L ${rEdge} ${bEdge} L ${ix} ${bEdge} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };
    }

    case 'pentagon':
    case 'hexagon':
    case 'octagon': {
      const fallbackSides = shapeType === 'pentagon' ? 5 : shapeType === 'hexagon' ? 6 : 8;
      const sides = clamp(Math.round(props.sides ?? def.defaultProps.sides ?? fallbackSides), 3, 12);
      const offset = sides % 2 === 0 && sides !== 6 ? Math.PI / sides : -Math.PI / 2;
      return {
        viewBox,
        d: pointsToPath(buildFittedPolygonPoints(sides, ix, iy, iw, ih, offset)),
        isOpen: false,
        fillRule: 'nonzero',
      };
    }

    case 'star-5':
    case 'star-6': {
      const fallbackPts = shapeType === 'star-5' ? 5 : 6;
      const pts = props.points ?? def.defaultProps.points ?? fallbackPts;
      const inner = props.innerRadius ?? def.defaultProps.innerRadius ?? 44;
      return {
        viewBox,
        d: pointsToPath(buildFittedStarPoints(pts, inner, ix, iy, iw, ih)),
        isOpen: false,
        fillRule: 'nonzero',
      };
    }

    case 'line-horizontal':
    case 'line-vertical':
    case 'line-diagonal': {
      const x1 = fmt(ix + (clamp(props.lineX1 ?? def.defaultProps.lineX1 ?? 5, 0, 100) / 100) * iw);
      const y1 = fmt(iy + (clamp(props.lineY1 ?? def.defaultProps.lineY1 ?? 50, 0, 100) / 100) * ih);
      const x2 = fmt(ix + (clamp(props.lineX2 ?? def.defaultProps.lineX2 ?? 95, 0, 100) / 100) * iw);
      const y2 = fmt(iy + (clamp(props.lineY2 ?? def.defaultProps.lineY2 ?? 50, 0, 100) / 100) * ih);
      return {
        viewBox,
        d: `M ${x1} ${y1} L ${x2} ${y2}`,
        isOpen: true,
        fillRule: 'nonzero',
      };
    }

    case 'curved-line': {
      const x1 = fmt(ix + (clamp(props.lineX1 ?? def.defaultProps.lineX1 ?? 8, 0, 100) / 100) * iw);
      const y1 = fmt(iy + (clamp(props.lineY1 ?? def.defaultProps.lineY1 ?? 82, 0, 100) / 100) * ih);
      const x2 = fmt(ix + (clamp(props.lineX2 ?? def.defaultProps.lineX2 ?? 92, 0, 100) / 100) * iw);
      const y2 = fmt(iy + (clamp(props.lineY2 ?? def.defaultProps.lineY2 ?? 82, 0, 100) / 100) * ih);
      const qx = fmt(ix + (clamp(props.curveCx ?? def.defaultProps.curveCx ?? 50, 0, 100) / 100) * iw);
      const qy = fmt(iy + (clamp(props.curveCy ?? def.defaultProps.curveCy ?? 6, 0, 100) / 100) * ih);
      return {
        viewBox,
        d: `M ${x1} ${y1} Q ${qx} ${qy} ${x2} ${y2}`,
        isOpen: true,
        fillRule: 'nonzero',
      };
    }

    case 'arc': {
      const rx = iw / 2;
      const ry = ih / 2;
      const startDeg = clamp(props.arcStart ?? def.defaultProps.arcStart ?? -140, -180, 180);
      const sweepDeg = clamp(props.arcSweep ?? def.defaultProps.arcSweep ?? 220, 15, 350);
      const a1 = (startDeg * Math.PI) / 180;
      const a2 = ((startDeg + sweepDeg) * Math.PI) / 180;
      const sx = fmt(cx + rx * Math.cos(a1));
      const sy = fmt(cy + ry * Math.sin(a1));
      const ex = fmt(cx + rx * Math.cos(a2));
      const ey = fmt(cy + ry * Math.sin(a2));
      const largeArc = sweepDeg > 180 ? 1 : 0;
      return {
        viewBox,
        d: `M ${sx} ${sy} A ${fmt(rx)} ${fmt(ry)} 0 ${largeArc} 1 ${ex} ${ey}`,
        isOpen: true,
        fillRule: 'nonzero',
      };
    }

    case 'arrow': {
      const x1 = ix + (clamp(props.lineX1 ?? def.defaultProps.lineX1 ?? 6, 0, 100) / 100) * iw;
      const y1 = iy + (clamp(props.lineY1 ?? def.defaultProps.lineY1 ?? 50, 0, 100) / 100) * ih;
      const x2 = ix + (clamp(props.lineX2 ?? def.defaultProps.lineX2 ?? 94, 0, 100) / 100) * iw;
      const y2 = iy + (clamp(props.lineY2 ?? def.defaultProps.lineY2 ?? 50, 0, 100) / 100) * ih;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1e-4, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const headLen = clamp(Math.min(len * 0.42, Math.min(iw, ih) * 0.46), 7, 26);
      const wing = headLen * 0.65;
      const bx = x2 - ux * headLen;
      const by = y2 - uy * headLen;
      const hx1 = fmt(bx - uy * wing);
      const hy1 = fmt(by + ux * wing);
      const hx2 = fmt(bx + uy * wing);
      const hy2 = fmt(by - ux * wing);
      return {
        viewBox,
        d: `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x2)} ${fmt(y2)} M ${hx1} ${hy1} L ${fmt(x2)} ${fmt(y2)} L ${hx2} ${hy2}`,
        isOpen: true,
        fillRule: 'nonzero',
      };
    }

    case 'semicircle': {
      const rx = fmt(iw / 2);
      const ry = ih;
      return {
        viewBox,
        d: `M ${ix} ${bEdge} A ${rx} ${ry} 0 0 1 ${rEdge} ${bEdge} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };
    }

    case 'ring': {
      const rx = fmt(iw / 2);
      const ry = fmt(ih / 2);
      const thickPct = clamp(props.ringThickness ?? def.defaultProps.ringThickness ?? 34, 15, 82) / 100;
      const innerScale = clamp(1 - thickPct, 0.14, 0.85);
      const irx = fmt((iw / 2) * innerScale);
      const iry = fmt((ih / 2) * innerScale);
      const itop = fmt(cy - iry);
      const ibot = fmt(cy + iry);
      return {
        viewBox,
        d:
          `M ${cx} ${iy} A ${rx} ${ry} 0 1 1 ${cx} ${bEdge} A ${rx} ${ry} 0 1 1 ${cx} ${iy} Z ` +
          `M ${cx} ${itop} A ${irx} ${iry} 0 1 0 ${cx} ${ibot} A ${irx} ${iry} 0 1 0 ${cx} ${itop} Z`,
        isOpen: false,
        fillRule: 'evenodd',
      };
    }

    case 'cross': {
      const armPct = clamp(props.ringThickness ?? def.defaultProps.ringThickness ?? 34, 16, 65) / 100;
      const ax = (iw * armPct) / 2;
      const ay = (ih * armPct) / 2;
      const xL = fmt(cx - ax);
      const xR = fmt(cx + ax);
      const yT = fmt(cy - ay);
      const yB = fmt(cy + ay);
      return {
        viewBox,
        d:
          `M ${xL} ${iy} H ${xR} V ${yT} H ${rEdge} V ${yB} H ${xR} ` +
          `V ${bEdge} H ${xL} V ${yB} H ${ix} V ${yT} H ${xL} Z`,
        isOpen: false,
        fillRule: 'nonzero',
      };
    }
  }
}

export function samePathTopology(a: string, b: string): boolean {
  const cmdsA = a.replace(/[^A-Za-z]/g, '');
  const cmdsB = b.replace(/[^A-Za-z]/g, '');
  return cmdsA === cmdsB;
}

export function buildShapePreviewSvg(def: ShapeDefinition): ShapeSvgGeometry {
  const aspect = def.defaultProps.width / Math.max(1, def.defaultProps.height);
  const box = 44;
  let w = box;
  let h = box;
  if (aspect > 1.25) {
    w = 46;
    h = Math.max(18, Math.round(46 / aspect));
  } else if (aspect < 0.8) {
    h = 46;
    w = Math.max(18, Math.round(46 * aspect));
  }
  const scaledCorner =
    def.type === 'pill'
      ? Math.round(Math.min(w, h) / 2)
      : def.defaultProps.cornerRadius > 0
        ? Math.round((def.defaultProps.cornerRadius / Math.min(def.defaultProps.width, def.defaultProps.height)) * Math.min(w, h))
        : 0;
  const geom = buildShapeSvgPath(def.type, {
    ...def.defaultProps,
    width: w,
    height: h,
    strokeWidth: def.isOpenPath ? 3.2 : 2.2,
    cornerRadius: scaledCorner,
  });
  return geom;
}
