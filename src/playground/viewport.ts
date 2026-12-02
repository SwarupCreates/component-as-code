import { cleanNumber, type BoundingBox2D } from './transforms';
import { clamp } from './types';

export type ViewportState = {
  zoom: number;
  panX: number;
  panY: number;
};

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;

export const INITIAL_VIEWPORT: ViewportState = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

export function clampZoom(zoom: number): number {
  return cleanNumber(clamp(zoom, MIN_ZOOM, MAX_ZOOM), 1000);
}

/**
 * Converts client coordinates inside the artboard rect to Canvas Cartesian coords (+Y up).
 */
export function clientToCanvasCartesian(
  clientX: number,
  clientY: number,
  artboardRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  viewport: ViewportState,
): { x: number; y: number } {
  const cx = artboardRect.left + artboardRect.width / 2;
  const cy = artboardRect.top + artboardRect.height / 2;
  const sx = clientX - cx;
  const sy = clientY - cy;
  const safeZoom = Math.max(MIN_ZOOM, viewport.zoom);
  return {
    x: cleanNumber((sx - viewport.panX) / safeZoom, 1000),
    y: cleanNumber(-((sy - viewport.panY) / safeZoom), 1000),
  };
}

/**
 * Adjusts pan when changing zoom so the canvas point directly under `(clientX, clientY)`
 * stays pinned at the exact same screen coordinate.
 */
export function zoomViewportAtClientPoint(
  prev: ViewportState,
  targetZoom: number,
  clientX: number,
  clientY: number,
  artboardRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): ViewportState {
  const nextZoom = clampZoom(targetZoom);
  const cx = artboardRect.left + artboardRect.width / 2;
  const cy = artboardRect.top + artboardRect.height / 2;
  const sx = clientX - cx;
  const sy = clientY - cy;
  const safePrev = Math.max(MIN_ZOOM, prev.zoom);
  const canvasScreenX = (sx - prev.panX) / safePrev;
  const canvasScreenY = (sy - prev.panY) / safePrev;
  return {
    zoom: nextZoom,
    panX: cleanNumber(sx - canvasScreenX * nextZoom, 1000),
    panY: cleanNumber(sy - canvasScreenY * nextZoom, 1000),
  };
}

export function zoomViewportAtCenter(prev: ViewportState, targetZoom: number): ViewportState {
  const nextZoom = clampZoom(targetZoom);
  const ratio = nextZoom / Math.max(MIN_ZOOM, prev.zoom);
  return {
    zoom: nextZoom,
    panX: cleanNumber(prev.panX * ratio, 1000),
    panY: cleanNumber(prev.panY * ratio, 1000),
  };
}

export function computeFitViewport(
  box: BoundingBox2D | null,
  artboardSize: { width: number; height: number },
  padding = { x: 96, y: 120 },
): ViewportState {
  if (!box) return INITIAL_VIEWPORT;
  const availW = Math.max(80, artboardSize.width - padding.x);
  const availH = Math.max(80, artboardSize.height - padding.y);
  const boxW = Math.max(40, box.width);
  const boxH = Math.max(40, box.height);
  const fitZoom = cleanNumber(clamp(Math.min(availW / boxW, availH / boxH), MIN_ZOOM, 4), 1000);
  return {
    zoom: fitZoom,
    panX: cleanNumber(-box.centerX * fitZoom, 1000),
    panY: cleanNumber(box.centerY * fitZoom, 1000),
  };
}
