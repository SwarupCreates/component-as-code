export type LayerKind = 'shape' | 'icon';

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
  nodes?: SvgNode[];
  preserveColors?: boolean;
  rawWidth?: number;
  rawHeight?: number;
  preserveAspectRatio?: string;
};

export type LayerProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scale: number;
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeOpacity: number;
  strokeWidth: number;
  cornerRadius: number;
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
};

export type RootProps = {
  x: number;
  y: number;
  rotation: number;
  scale: number;
};

export type LayerBase = {
  id: string;
  name: string;
  kind: LayerKind;
  shapeType?: ShapeType;
  visible: boolean;
  graphic?: SvgGraphic;
};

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

export type TransitionConfig = {
  animation: TransitionAnimation;
  direction?: TransitionDirection;
  easing: EasingPreset;
  bezier?: BezierTuple;
  spring?: SpringConfig;
  durationMs: number;
  /** Wait time in milliseconds before the transition animation begins. */
  delayMs?: number;
};

export type StateInteraction = {
  id: string;
  trigger: InteractionTrigger;
  delayMs?: number;
  dragAxis?: DragAxis;
  key?: string;
  gamepadButton?: number;
  action: InteractionAction;
  destinationStateId?: string;
  url?: string;
  transition: TransitionConfig;
};

export type ComponentState = {
  id: string;
  name: string;
  isBase?: boolean;
  /** @deprecated Legacy state-level delay preserved only for lossless storage migration. */
  entryDelayMs?: number;
  /** @deprecated Legacy state-level delay preserved only for lossless storage migration. */
  exitDelayMs?: number;
  interactions?: StateInteraction[];
  root: Partial<RootProps>;
  layers: Record<string, Partial<LayerProps>>;
};

export type ComponentProject = {
  fileName: string;
  motionEngine?: MotionEngine;
  layers: LayerBase[];
  states: ComponentState[];
};

export type Selection = { type: 'root' } | { type: 'layer'; id: string };

export function getBaseState(states: ComponentState[]): ComponentState {
  return states.find(s => s.isBase) ?? states[0];
}

export function resolveRootProps(states: ComponentState[], stateIndex: number): RootProps {
  const base = getBaseState(states);
  const current = states[stateIndex] ?? base;
  return {
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    ...base.root,
    ...(current.id === base.id ? {} : current.root),
  };
}

export function resolveLayerProps(
  states: ComponentState[],
  stateIndex: number,
  layerId: string,
): LayerProps {
  const base = getBaseState(states);
  const current = states[stateIndex] ?? base;
  const fallback: LayerProps = {
    x: 0,
    y: 0,
    width: 120,
    height: 120,
    rotation: 0,
    scale: 1,
    fill: '#fffaf1',
    fillOpacity: 1,
    stroke: '#22231e',
    strokeOpacity: 1,
    strokeWidth: 0,
    cornerRadius: 16,
  };
  return {
    ...fallback,
    ...(base.layers[layerId] ?? {}),
    ...(current.id === base.id ? {} : current.layers[layerId] ?? {}),
  };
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
