import type { Srt2D } from './transforms';

type Point = { x: number; y: number };
const rect = (element: Element) => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};

function tryRead<T>(read: () => T): T | null {
  try { return read() ?? null; } catch { return null; }
}

export function modelMatrix({ x, y, rotation, scale, flipX, flipY }: Srt2D) {
  const angle = rotation * Math.PI / 180;
  const sx = scale * (flipX ? -1 : 1);
  const sy = scale * (flipY ? -1 : 1);
  return [Math.cos(angle) * sx, Math.sin(angle) * sx, -Math.sin(angle) * sy, Math.cos(angle) * sy, x, -y];
}

function matrix(value: (Pick<DOMMatrixReadOnly, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'> & {
  toFloat64Array?: () => Float64Array;
}) | null) {
  if (!value) return null;
  return value.toFloat64Array ? Array.from(value.toFloat64Array()) : [value.a, value.b, value.c, value.d, value.e, value.f];
}

function markup(element: Element) {
  const style = getComputedStyle(element);
  const inline = 'style' in element ? (element as HTMLElement | SVGElement).style : null;
  return {
    tag: element.localName,
    className: element.getAttribute('class'),
    layerId: element.getAttribute('data-layer-id'),
    bounds: rect(element),
    computed: Object.fromEntries([
      'transform', 'rotate', 'scale', 'translate', 'transform-origin', 'transform-box', 'transform-style',
      'perspective', 'perspective-origin', 'backface-visibility', 'will-change', 'filter', 'contain',
      'position', 'overflow', 'touch-action', 'outline', 'transition-property',
    ].map(property => [property, style.getPropertyValue(property)])),
    localCssMatrix: tryRead(() => {
      const Matrix = window.DOMMatrixReadOnly ?? window.DOMMatrix;
      return Matrix ? matrix(new Matrix(style.transform === 'none' ? undefined : style.transform)) : null;
    }),
    inline: inline && Object.fromEntries(['transform', 'rotate', 'scale', 'translate', 'transform-origin', 'transform-box', 'opacity']
      .map(property => [property, inline.getPropertyValue(property)])),
    svgTransform: element.getAttribute('transform'),
    animations: tryRead(() => element.getAnimations?.().map(animation => ({
      type: animation.constructor.name, playState: animation.playState, currentTime: animation.currentTime,
    }))),
  };
}

const orientation = (points: { origin: Point; x: Point; y: Point }) => {
  const dx = points.x.x - points.origin.x;
  const dy = points.x.y - points.origin.y;
  return {
    ...points,
    clockwiseDegrees: Math.hypot(dx, dy) > 1e-6 ? Math.atan2(dy, dx) * 180 / Math.PI : null,
  };
};

function measure(element: Element) {
  if ('getScreenCTM' in element) {
    const svg = element as SVGGraphicsElement;
    const screen = tryRead(() => svg.getScreenCTM());
    const point = (m: DOMMatrix, x: number, y: number): Point => ({
      x: m.a * x + m.c * y + m.e,
      y: m.b * x + m.d * y + m.f,
    });
    return {
      method: 'SVG getScreenCTM projected reference points',
      ctm: matrix(tryRead(() => svg.getCTM())),
      screenCtm: matrix(screen),
      bbox: tryRead(() => {
        const { x, y, width, height } = svg.getBBox();
        return { x, y, width, height };
      }),
      reference: screen ? orientation({ origin: point(screen, 0, 0), x: point(screen, 20, 0), y: point(screen, 0, 20) }) : null,
    };
  }
  // Bounding rectangles are axis-aligned. Measure three positioned zero-size points instead.
  if (!(element instanceof HTMLElement) || getComputedStyle(element).position === 'static' ||
    !element.offsetWidth || !element.offsetHeight) return null;
  return tryRead(() => {
    const reference = (x: number, y: number) => {
      const marker = document.createElement('span');
      marker.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:0;height:0;visibility:hidden;pointer-events:none;`;
      element.append(marker);
      try {
        const bounds = marker.getBoundingClientRect();
        return { x: bounds.x, y: bounds.y };
      } finally { marker.remove(); }
    };
    return {
      method: 'HTML layout probe points in client coordinates',
      reference: orientation({ origin: reference(0, 0), x: reference(20, 0), y: reference(0, 20) }),
    };
  });
}

export function inspectCanvasNode(element: Element, ancestors = false) {
  const parents = [];
  if (ancestors) {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) parents.push(markup(parent));
  }
  return { ...markup(element), measurement: measure(element), ancestors: parents };
}

export function readDevice() {
  const viewport = window.visualViewport;
  const orientation = window.screen.orientation;
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    touchCoarse: matchMedia('(pointer: coarse)').matches,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    pixelRatio: devicePixelRatio,
    viewport: { width: innerWidth, height: innerHeight, clientWidth: document.documentElement.clientWidth,
      clientHeight: document.documentElement.clientHeight, scrollX, scrollY },
    visualViewport: viewport && {
      width: viewport.width, height: viewport.height, scale: viewport.scale,
      offsetLeft: viewport.offsetLeft, offsetTop: viewport.offsetTop, pageLeft: viewport.pageLeft, pageTop: viewport.pageTop,
    },
    screen: { width: screen.width, height: screen.height, orientation: orientation?.type ?? null,
      angle: orientation?.angle ?? (typeof window.orientation === 'number' ? window.orientation : null),
      viewportOrientation: matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape' },
  };
}
