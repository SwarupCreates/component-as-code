import {
  resolveLayerProps,
  resolveRootProps,
  type ComponentState,
  type LayerBase,
  type LayerProps,
} from './types';
import { vectorExtrema } from './vectorPath';

export type Srt2D = {
  x: number;
  y: number;
  rotation: number;
  scale: number;
};

export type BoundingBox2D = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
};

export const IDENTITY_SRT: Srt2D = {
  x: 0,
  y: 0,
  rotation: 0,
  scale: 1,
};

export function cleanNumber(value: number, precision = 1000): number {
  const rounded = Math.round(value * precision) / precision;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizeAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let wrapped = ((deg % 360) + 360) % 360;
  if (wrapped > 180) wrapped -= 360;
  return cleanNumber(wrapped, 1000);
}

/**
 * Exact 2D similarity composition matching CAC CSS transforms:
 * `translate(x px, -y px) rotate(rotation deg) scale(scale)` in Cartesian coordinates (+Y up).
 */
export function composeSrt(parent: Srt2D, child: Srt2D): Srt2D {
  const rad = (parent.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: cleanNumber(parent.x + parent.scale * (child.x * cos + child.y * sin), 1000),
    y: cleanNumber(parent.y + parent.scale * (-child.x * sin + child.y * cos), 1000),
    rotation: normalizeAngleDeg(parent.rotation + child.rotation),
    scale: cleanNumber(parent.scale * child.scale, 10000),
  };
}

/**
 * Computes `child` relative to `parentWorld` so `composeSrt(parentWorld, child) === targetWorld`.
 * Reports `degenerate: true` when `parentWorld.scale` is effectively zero (non-invertible).
 */
export function relativeSrt(
  parentWorld: Srt2D,
  targetWorld: Srt2D,
): { srt: Srt2D; degenerate: boolean } {
  if (Math.abs(parentWorld.scale) < 1e-6) {
    return {
      srt: { ...targetWorld },
      degenerate: true,
    };
  }
  const dx = targetWorld.x - parentWorld.x;
  const dy = targetWorld.y - parentWorld.y;
  const rad = (parentWorld.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const invScale = 1 / parentWorld.scale;
  return {
    srt: {
      x: cleanNumber((dx * cos - dy * sin) * invScale, 1000),
      y: cleanNumber((dx * sin + dy * cos) * invScale, 1000),
      rotation: normalizeAngleDeg(targetWorld.rotation - parentWorld.rotation),
      scale: cleanNumber(targetWorld.scale * invScale, 10000),
    },
    degenerate: false,
  };
}

export function applySrtToPoint(
  srt: Srt2D,
  pt: { x: number; y: number },
): { x: number; y: number } {
  const rad = (srt.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: srt.x + srt.scale * (pt.x * cos + pt.y * sin),
    y: srt.y + srt.scale * (-pt.x * sin + pt.y * cos),
  };
}

/**
 * Converts a screen-space pointer delta (CSS px, +Y down, divided by zoom) into parent-local
 * Cartesian delta (+Y up).
 */
export function screenDeltaToLocalDelta(
  dxScreen: number,
  dyScreen: number,
  parentRotationDeg: number,
  parentScale: number,
  zoom = 1,
): { dx: number; dy: number } {
  const effScale = (Math.abs(parentScale) < 1e-6 ? 1 : parentScale) * Math.max(0.01, zoom);
  const rad = (parentRotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const ux = dxScreen / effScale;
  const uy = -dyScreen / effScale;
  return {
    dx: ux * cos - uy * sin,
    dy: ux * sin + uy * cos,
  };
}

export function getLayerChain(layers: LayerBase[], layerId: string): LayerBase[] {
  const byId = new Map(layers.map(l => [l.id, l]));
  const chain: LayerBase[] = [];
  const visited = new Set<string>();
  let curr = byId.get(layerId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.push(curr);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  chain.reverse();
  return chain;
}

/**
 * Composed SRT of `layerId` relative to Component Root (excluding root's own transform).
 */
export function getLayerRootRelativeSrt(
  layers: LayerBase[],
  states: ComponentState[],
  stateIndex: number,
  layerId: string,
): Srt2D {
  const chain = getLayerChain(layers, layerId);
  let acc: Srt2D = IDENTITY_SRT;
  for (const item of chain) {
    const p = resolveLayerProps(states, stateIndex, item.id);
    acc = composeSrt(acc, {
      x: p.x,
      y: p.y,
      rotation: p.rotation,
      scale: p.scale ?? 1,
    });
  }
  return acc;
}

export function getParentRootRelativeSrt(
  layers: LayerBase[],
  states: ComponentState[],
  stateIndex: number,
  parentId?: string,
): Srt2D {
  if (!parentId) return IDENTITY_SRT;
  return getLayerRootRelativeSrt(layers, states, stateIndex, parentId);
}

/**
 * Composed SRT of `layerId` relative to Canvas world origin `(0, 0)` (including root transform).
 */
export function getLayerWorldSrt(
  layers: LayerBase[],
  states: ComponentState[],
  stateIndex: number,
  layerId: string,
): Srt2D {
  const root = resolveRootProps(states, stateIndex);
  const rootSrt: Srt2D = {
    x: root.x,
    y: root.y,
    rotation: root.rotation,
    scale: root.scale ?? 1,
  };
  return composeSrt(rootSrt, getLayerRootRelativeSrt(layers, states, stateIndex, layerId));
}

export function getLayerCornersInSpace(
  props: Pick<LayerProps, 'width' | 'height' | 'pathGeometry'>,
  spaceSrt: Srt2D,
  layer?: LayerBase,
): Array<{ x: number; y: number }> {
  if (layer?.kind === 'path') {
    const geometry = props.pathGeometry ?? layer.geometry;
    return vectorExtrema(geometry, p => applySrtToPoint(spaceSrt, {
      x: p.x * props.width / geometry.width,
      y: p.y * props.height / geometry.height,
    }));
  }
  const hw = props.width / 2;
  const hh = props.height / 2;
  return [
    applySrtToPoint(spaceSrt, { x: -hw, y: hh }),
    applySrtToPoint(spaceSrt, { x: hw, y: hh }),
    applySrtToPoint(spaceSrt, { x: hw, y: -hh }),
    applySrtToPoint(spaceSrt, { x: -hw, y: -hh }),
  ];
}

export function boundingBoxFromPoints(pts: Array<{ x: number; y: number }>): BoundingBox2D | null {
  if (!pts.length) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of pts) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  return {
    minX: cleanNumber(minX),
    maxX: cleanNumber(maxX),
    minY: cleanNumber(minY),
    maxY: cleanNumber(maxY),
    width: cleanNumber(maxX - minX),
    height: cleanNumber(maxY - minY),
    centerX: cleanNumber((minX + maxX) / 2),
    centerY: cleanNumber((minY + maxY) / 2),
  };
}

/**
 * Computes tight AABB of `targetIds` expressed relative to `targetParentId` (or Root if omitted).
 * Expands groups into their visible leaf/descendant bounds so empty groups still contribute their box.
 */
export function getCombinedBoundingBoxInParentSpace(
  layers: LayerBase[],
  states: ComponentState[],
  stateIndex: number,
  targetIds: string[],
  targetParentId?: string,
  includeHidden = false,
): BoundingBox2D | null {
  const byId = new Map(layers.map(l => [l.id, l]));
  const parentSrt = getParentRootRelativeSrt(layers, states, stateIndex, targetParentId);
  const corners: Array<{ x: number; y: number }> = [];

  const collectLeaves = (id: string, seen: Set<string>) => {
    if (seen.has(id)) return;
    seen.add(id);
    const layer = byId.get(id);
    if (!layer) return;
    if (!includeHidden && !layer.visible) return;
    const childIds = layer.kind === 'group' ? (layer.childrenIds ?? []) : [];
    const validChildren = childIds.filter(cid => byId.has(cid));
    if (layer.kind === 'group' && validChildren.length > 0) {
      let addedChild = false;
      for (const cid of validChildren) {
        const child = byId.get(cid);
        if (child && (includeHidden || child.visible)) {
          collectLeaves(cid, seen);
          addedChild = true;
        }
      }
      if (addedChild) return;
    }
    const p = resolveLayerProps(states, stateIndex, layer.id);
    const rootRel = getLayerRootRelativeSrt(layers, states, stateIndex, layer.id);
    const rel = relativeSrt(parentSrt, rootRel).srt;
    corners.push(...getLayerCornersInSpace(p, rel, layer));
  };

  const visited = new Set<string>();
  for (const id of targetIds) {
    collectLeaves(id, visited);
  }
  return boundingBoxFromPoints(corners);
}

/**
 * Computes tight AABB of visible artwork in Canvas world Cartesian coordinates (including Root transform).
 */
export function getWorldBoundingBox(
  layers: LayerBase[],
  states: ComponentState[],
  stateIndex: number,
  targetIds?: string[],
): BoundingBox2D | null {
  const ids =
    targetIds ??
    layers.filter(l => l.visible && l.kind !== 'group').map(l => l.id);
  const root = resolveRootProps(states, stateIndex);
  const rootSrt: Srt2D = {
    x: root.x,
    y: root.y,
    rotation: root.rotation,
    scale: root.scale ?? 1,
  };
  const byId = new Map(layers.map(l => [l.id, l]));
  const corners: Array<{ x: number; y: number }> = [];
  const visited = new Set<string>();

  const walk = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const layer = byId.get(id);
    if (!layer || !layer.visible) return;
    if (layer.kind === 'group') {
      const children = (layer.childrenIds ?? []).filter(cid => byId.has(cid));
      if (children.length > 0) {
        for (const cid of children) walk(cid);
        return;
      }
    }
    const p = resolveLayerProps(states, stateIndex, layer.id);
    const worldSrt = composeSrt(rootSrt, getLayerRootRelativeSrt(layers, states, stateIndex, layer.id));
    corners.push(...getLayerCornersInSpace(p, worldSrt, layer));
  };

  for (const id of ids) walk(id);
  return boundingBoxFromPoints(corners);
}
