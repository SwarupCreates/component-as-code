export type LayerKind = 'shape' | 'icon' | 'group' | 'path' | 'text';

export type HandleMode = 'corner' | 'smooth' | 'mirrored' | 'independent';
export type BezierHandle = { dx: number; dy: number };
export type BezierAnchor = {
  id: string;
  x: number;
  y: number;
  inHandle?: BezierHandle;
  outHandle?: BezierHandle;
  handleMode: HandleMode;
};
export type VectorSubpath = { id: string; closed: boolean; anchors: BezierAnchor[] };
export type VectorGeometry = {
  width: number;
  height: number;
  fillRule: 'nonzero' | 'evenodd';
  subpaths: VectorSubpath[];
};

export type ShapeType =
  | 'rectangle'
  | 'rounded-rectangle'
  | 'square'
  | 'rounded-square'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'right-triangle'
  | 'diamond'
  | 'rhombus'
  | 'parallelogram'
  | 'trapezoid'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star-5'
  | 'star-6'
  | 'line-horizontal'
  | 'line-vertical'
  | 'line-diagonal'
  | 'curved-line'
  | 'arc'
  | 'arrow'
  | 'pill'
  | 'semicircle'
  | 'ring'
  | 'cross';

export type SymbolStyle = 'outlined' | 'rounded' | 'sharp';

export type VectorPaint =
  | { kind: 'none' }
  | { kind: 'solid'; color: string; opacity: number }
  | { kind: 'gradient'; gradientId: string; opacity: number; definition?: NativeGradient };

export type NativeGradient = {
  kind: 'linear' | 'radial';
  stops: { id?: string; offset: number; color: string; opacity: number }[];
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  r: number;
};

export type StrokeLinecap = 'butt' | 'round' | 'square';
export type StrokeLinejoin = 'miter' | 'round' | 'bevel';
export type StrokePattern = 'solid' | 'dashed' | 'dotted';
export type FillRule = 'nonzero' | 'evenodd';
export type SvgEditMode = 'preserve' | 'override';

export type SvgPaintSlot = {
  id: string;
  channel: 'fill' | 'stroke' | 'stop';
  paint: VectorPaint;
  nodePaths: string[];
  label?: string;
  gradientId?: string;
  stopIndex?: number;
  offset?: string;
  isInherited?: boolean;
};

export type SvgPaintOverride = {
  paint: VectorPaint;
};

export type SvgNode = {
  tag: string;
  attrs: Record<string, string>;
  children: SvgNode[];
  text?: string;
};

export type SvgGraphic = {
  name: string;
  style: SymbolStyle;
  filled: boolean;
  viewBox: string;
  paths: string[];
  sourceKind?: 'symbol' | 'svg';
  nodes?: SvgNode[];
  paintSlots?: SvgPaintSlot[];
  preserveColors?: boolean;
  rawWidth?: number;
  rawHeight?: number;
  preserveAspectRatio?: string;
  rootPresentation?: boolean;
  preservedReason?: string;
};

export type LayerProps = {
  effects?: import('./effectModel').LayerEffect[];
  flipX?: boolean;
  flipY?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scale: number;
  opacity?: number;
  fill: string;
  fillOpacity: number;
  fillPaint?: VectorPaint;
  textFill?: string;
  textFillOpacity?: number;
  textTypography?: Partial<NativeTextTypography>;
  textFont?: NativeTextFont | null;
  textAxes?: NativeTextAxes;
  textRuns?: NativeTextRun[];
  stroke: string;
  strokeOpacity: number;
  strokePaint?: VectorPaint;
  strokeWidth: number;
  strokeAlignment?: 'inner' | 'center' | 'outer';
  strokeLinecap?: StrokeLinecap;
  strokeLinejoin?: StrokeLinejoin;
  strokePattern?: StrokePattern;
  strokeDashLength?: number;
  strokeGapLength?: number;
  strokeDashOffset?: number;
  strokeTrimStart?: number;
  strokeTrimEnd?: number;
  strokeTrimOffset?: number;
  strokeTrimDirection?: 'forward' | 'reverse';
  /** Native geometry for just this state. Other states resolve the layer's shared geometry. */
  pathGeometry?: VectorGeometry;
  cornerRadius: number;
  cornerRadii?: Record<string, number>;
  cornerSmoothing?: number;
  sides?: number;
  points?: number;
  innerRadius?: number;
  ringThickness?: number;
  arcStart?: number;
  arcSweep?: number;
  skew?: number;
  lineX1?: number;
  lineY1?: number;
  lineX2?: number;
  lineY2?: number;
  curveCx?: number;
  curveCy?: number;
  svgEditMode?: SvgEditMode;
  svgPaintOverrides?: Record<string, SvgPaintOverride>;
};

export type RootProps = {
  x: number;
  y: number;
  rotation: number;
  scale: number;
};

type LayerFields = {
  id: string;
  name: string;
  shapeType?: ShapeType;
  visible: boolean;
  graphic?: SvgGraphic;
  parentId?: string;
  childrenIds?: string[];
  sourceSvgId?: string;
};

export type VectorPathLayer = LayerFields & { kind: 'path'; geometry: VectorGeometry };
export type NativeTextAxes = Partial<Record<string, number>>;
export type NativeFontAxis = { tag: string; min: number; max: number; initial?: number; name?: string; decimals?: number; hidden?: boolean };
export type NativeFontVariant = { style: 'normal' | 'italic'; weight: number };
export type NativeFontInstance = NativeFontVariant & { name: string; axes: NativeTextAxes };
export type NativeFontMetadata = { variants: NativeFontVariant[]; scripts: string[]; axes: NativeFontAxis[];
  instances?: NativeFontInstance[]; category?: string; subsets?: string[] };
export type LocalFontReference = { id: string; format: 'ttf' | 'otf' | 'woff' | 'woff2' };
export type NativeTextFont = NativeFontVariant & {
  family: string; axes?: NativeTextAxes; metadata?: NativeFontMetadata; localAsset?: LocalFontReference;
};
export type NativeTextSizing = 'auto-width' | 'auto-height' | 'fixed';
export type NativeTextTypography = {
  size: number;
  lineHeight: number;
  lineHeightUnit?: 'auto' | 'px' | 'percent';
  letterSpacing: number;
  letterSpacingUnit?: 'percent';
  align: 'start' | 'center' | 'end' | 'left' | 'right' | 'justify';
  verticalAlign?: 'middle' | 'bottom';
  sizing?: NativeTextSizing;
  kerning?: 'normal' | 'none';
  commonLigatures?: 'normal' | 'none';
  underline?: boolean;
  strikethrough?: boolean;
  textCase?: 'uppercase' | 'lowercase' | 'capitalize';
  wrap: boolean;
};
export type NativeTextAnimation = { effect: 'none' | 'stagger' | 'typewriter' | 'scramble'; unit: 'character' | 'word' | 'line'; delay: number };
export type NativeTextRangeStyle = {
  font?: NativeTextFont;
  axes?: NativeTextAxes;
  size?: number;
  tracking?: { value: number; unit: 'px' | 'percent' };
  fill?: string;
  fillOpacity?: number;
  underline?: boolean;
  strikethrough?: boolean;
};
/** Sparse style overrides, using half-open UTF-16 offsets at grapheme boundaries. IDs are local to the text layer. */
export type NativeTextRun = { id: string; start: number; end: number; style: NativeTextRangeStyle };
export type NativeTextLayer = LayerFields & {
  kind: 'text'; text: string; font?: NativeTextFont; typography?: NativeTextTypography;
  animation?: NativeTextAnimation; runs?: NativeTextRun[];
};
export type LayerBase = VectorPathLayer | NativeTextLayer | (LayerFields & { kind: Exclude<LayerKind, 'path' | 'text'> });

export type MotionEngine = 'framer-motion' | 'animejs' | 'css';

export type InteractionTrigger =
  | 'none'
  | 'on-click'
  | 'on-drag'
  | 'while-hovering'
  | 'while-pressing'
  | 'key-gamepad'
  | 'mouse-enter'
  | 'mouse-leave'
  | 'mouse-down'
  | 'mouse-up'
  | 'after-delay';

export type DragAxis = 'any' | 'horizontal' | 'vertical';

export type InteractionAction =
  | 'none'
  | 'change-to'
  | 'back'
  | 'play-pause'
  | 'open-link';

export type TransitionAnimation =
  | 'instant'
  | 'dissolve'
  | 'smart-animate'
  | 'move-in'
  | 'move-out'
  | 'push'
  | 'slide-in'
  | 'slide-out';

export type TransitionDirection = 'left' | 'right' | 'top' | 'bottom';

export type EasingPreset =
  | 'linear'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-and-out'
  | 'ease-in-back'
  | 'ease-out-back'
  | 'ease-in-and-out-back'
  | 'custom-bezier'
  | 'gentle'
  | 'quick'
  | 'bouncy'
  | 'slow'
  | 'custom-spring';

export type BezierTuple = [number, number, number, number];

export type SpringConfig = {
  stiffness: number;
  damping: number;
  mass: number;
};

export type TimingOverride = {
  easing?: EasingPreset;
  bezier?: BezierTuple;
  spring?: SpringConfig;
  durationMs?: number;
  delayMs?: number;
};

export type LayerTimingOverride = TimingOverride & {
  opacity?: TimingOverride;
  stagger?: { intervalMs: number; order: 'forward' | 'reverse' };
};

export type TransitionConfig = {
  animation: TransitionAnimation;
  direction?: TransitionDirection;
  easing: EasingPreset;
  bezier?: BezierTuple;
  spring?: SpringConfig;
  durationMs: number;
  /** Wait time in milliseconds before the transition animation begins. */
  delayMs?: number;
  layerTiming?: Record<string, LayerTimingOverride>;
};

export type StateInteraction = {
  id: string;
  trigger: InteractionTrigger;
  /** Frozen suggestion for an inactive edge. Never read by playback. */
  suggestedTrigger?: Exclude<InteractionTrigger, 'none'>;
  delayMs?: number;
  dragAxis?: DragAxis;
  key?: string;
  gamepadButton?: number;
  action: InteractionAction;
  destinationStateId?: string;
  url?: string;
  transition: TransitionConfig;
};

export type InteractionConnection = StateInteraction & {
  sourceVariantId: string;
  target: { kind: 'component' };
};

export type InteractionGraph = {
  startingVariantId: string;
  /** Array order determines priority within a source and trigger. */
  connections: InteractionConnection[];
  positions: Record<string, { x: number; y: number }>;
};

export type ComponentState = {
  id: string;
  name: string;
  isBase?: boolean;
  /** @deprecated Legacy state-level delay preserved only for lossless storage migration. */
  entryDelayMs?: number;
  /** @deprecated Legacy state-level delay preserved only for lossless storage migration. */
  exitDelayMs?: number;
  /** Legacy input or transient projection only. Never persisted on v3 states. */
  interactions?: StateInteraction[];
  root: Partial<RootProps>;
  layers: Record<string, Partial<LayerProps>>;
};

export type ComponentProject = {
  schemaVersion?: 1 | 2 | 3;
  interactionGraph?: InteractionGraph;
  fileName: string;
  motionEngine?: MotionEngine;
  boardBackground?: string;
  layers: LayerBase[];
  states: ComponentState[];
};

export type Selection =
  | { type: 'none' }
  | { type: 'root' }
  | { type: 'layers'; ids: string[]; anchorId?: string };

export function singleLayerSelection(id: string): Selection {
  return { type: 'layers', ids: [id], anchorId: id };
}

export function getSelectedLayerIds(selection: Selection): string[] {
  return selection.type === 'layers' ? selection.ids : [];
}

export function isLayerSelected(selection: Selection, layerId: string): boolean {
  return selection.type === 'layers' && selection.ids.includes(layerId);
}

export function getBaseState(states: ComponentState[]): ComponentState {
  return states.find(s => s.isBase) ?? states[0];
}

export function resolveRootProps(states: ComponentState[], stateIndex: number): RootProps {
  const base = getBaseState(states) as ComponentState | undefined;
  const current = states[stateIndex] ?? base;
  return {
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    ...(base?.root ?? {}),
    ...(current && base && current.id !== base.id ? current.root : {}),
  };
}

export function resolveLayerProps(
  states: ComponentState[],
  stateIndex: number,
  layerId: string,
): LayerProps {
  const base = getBaseState(states) as ComponentState | undefined;
  const current = states[stateIndex] ?? base;
  const fallback: LayerProps = {
    x: 0,
    y: 0,
    width: 120,
    height: 120,
    rotation: 0,
    scale: 1,
    opacity: 1,
    fill: '#fffaf1',
    fillOpacity: 1,
    stroke: '#22231e',
    strokeOpacity: 1,
    strokeWidth: 0,
    cornerRadius: 16,
  };
  const baseLayer = base?.layers?.[layerId] ?? {};
  const stateLayer =
    current && base && current.id !== base.id ? (current.layers?.[layerId] ?? {}) : {};
  const mergedSlotOverrides =
    baseLayer.svgPaintOverrides || stateLayer.svgPaintOverrides
      ? {
          ...(baseLayer.svgPaintOverrides ?? {}),
          ...(stateLayer.svgPaintOverrides ?? {}),
        }
      : undefined;
  const merged: LayerProps = {
    ...fallback,
    ...baseLayer,
    ...stateLayer,
    ...(stateLayer.cornerRadii && stateLayer.cornerRadius === undefined
      ? {cornerRadii:{...baseLayer.cornerRadii,...stateLayer.cornerRadii}} : {}),
    ...(mergedSlotOverrides ? { svgPaintOverrides: mergedSlotOverrides } : {}),
  };
  if (baseLayer.pathGeometry !== undefined || stateLayer.pathGeometry !== undefined) {
    merged.pathGeometry = current?.layers[layerId]?.pathGeometry;
  }
  if (
    current &&
    base &&
    current.id !== base.id &&
    stateLayer.fillPaint === undefined &&
    (stateLayer.fill !== undefined || stateLayer.fillOpacity !== undefined)
  ) {
    if (stateLayer.fill === 'none') {
      merged.fillPaint = { kind: 'none' };
    } else if (stateLayer.fill !== undefined || merged.fillPaint?.kind !== 'none') {
      merged.fillPaint = {
        kind: 'solid',
        color: normalizeHex(merged.fill, '#22231e'),
        opacity: clamp(merged.fillOpacity, 0, 1),
      };
    }
  }
  if (
    current &&
    base &&
    current.id !== base.id &&
    stateLayer.strokePaint === undefined &&
    (stateLayer.stroke !== undefined || stateLayer.strokeOpacity !== undefined)
  ) {
    if (stateLayer.stroke === 'none') {
      merged.strokePaint = { kind: 'none' };
    } else if (stateLayer.stroke !== undefined || merged.strokePaint?.kind !== 'none') {
      merged.strokePaint = {
        kind: 'solid',
        color: normalizeHex(merged.stroke, '#22231e'),
        opacity: clamp(merged.strokeOpacity, 0, 1),
      };
    }
  }
  return merged;
}

export function isImportedSvgGraphic(graphic?: SvgGraphic): boolean {
  if (!graphic) return false;
  if (graphic.sourceKind === 'svg') return true;
  if (graphic.sourceKind === 'symbol') return false;
  return Boolean(graphic.nodes?.length);
}

export function resolveLayerFillPaint(props: LayerProps): VectorPaint {
  if (props.fillPaint) {
    if (props.fillPaint.kind === 'none') return { kind: 'none' };
    if (props.fillPaint.kind === 'gradient') {
      return {
        kind: 'gradient',
        gradientId: props.fillPaint.gradientId,
        ...(props.fillPaint.definition ? { definition: props.fillPaint.definition } : {}),
        opacity: clamp(props.fillPaint.opacity, 0, 1),
      };
    }
    return {
      kind: 'solid',
      color: normalizeHex(props.fillPaint.color, normalizeHex(props.fill, '#22231e')),
      opacity: clamp(props.fillPaint.opacity, 0, 1),
    };
  }
  return {
    kind: 'solid',
    color: normalizeHex(props.fill, '#22231e'),
    opacity: clamp(props.fillOpacity, 0, 1),
  };
}

export function resolveLayerStrokePaint(props: LayerProps): VectorPaint {
  if (props.strokePaint) {
    if (props.strokePaint.kind === 'none') return { kind: 'none' };
    if (props.strokePaint.kind === 'gradient') {
      return {
        kind: 'gradient',
        gradientId: props.strokePaint.gradientId,
        ...(props.strokePaint.definition ? { definition: props.strokePaint.definition } : {}),
        opacity: clamp(props.strokePaint.opacity, 0, 1),
      };
    }
    return {
      kind: 'solid',
      color: normalizeHex(props.strokePaint.color, normalizeHex(props.stroke, '#22231e')),
      opacity: clamp(props.strokePaint.opacity, 0, 1),
    };
  }
  return {
    kind: 'solid',
    color: normalizeHex(props.stroke, '#22231e'),
    opacity: clamp(props.strokeOpacity, 0, 1),
  };
}

export function vectorPaintToCss(paint: VectorPaint, fallbackGradientCss = 'none'): string {
  if (paint.kind === 'none') return 'none';
  if (paint.kind === 'gradient') return fallbackGradientCss;
  return colorWithOpacity(paint.color, paint.opacity);
}

export function isRootOverridden<K extends keyof RootProps>(
  state: ComponentState,
  prop: K,
): boolean {
  return !state.isBase && Object.hasOwn(state.root, prop);
}

export function isLayerOverridden<K extends keyof LayerProps>(
  state: ComponentState,
  layerId: string,
  prop: K,
): boolean {
  if (state.isBase) return false;
  const entry = state.layers[layerId];
  return Boolean(entry && Object.hasOwn(entry, prop));
}

export function normalizeHex(value: string, fallback = '#22231e'): string {
  const cleaned = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function colorWithOpacity(hex: string, opacity: number): string {
  const safeHex = normalizeHex(hex);
  const alpha = Math.max(0, Math.min(1, opacity));
  const r = parseInt(safeHex.slice(1, 3), 16);
  const g = parseInt(safeHex.slice(3, 5), 16);
  const b = parseInt(safeHex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type StateNameValidation =
  | { ok: true; name: string }
  | { ok: false; error: 'empty' | 'duplicate'; message: string };

export function validateStateName(
  states: ComponentState[],
  stateId: string,
  rawName: string,
): StateNameValidation {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return {
      ok: false,
      error: 'empty',
      message: 'State name cannot be empty.',
    };
  }
  const duplicate = states.some(
    s => s.id !== stateId && s.name.trim().toLowerCase() === cleaned.toLowerCase(),
  );
  if (duplicate) {
    return {
      ok: false,
      error: 'duplicate',
      message: `"${cleaned}" already exists.`,
    };
  }
  return { ok: true, name: cleaned };
}
