import { getGroupChildren, getLayerMap, getRootLayers, getTopmostSelectedIds, isLayerEffectivelyVisible } from './hierarchy';
import { shapeExtrema } from './shapeExtrema';
import { buildLayerVectorGeometry, isBoxShape, resolveShapeLayerProps, resolveShapeType } from './shapes';
import { applySrtToPoint, boundingBoxFromPoints, cleanNumber, composeSrt, getLayerCornersInSpace, getLayerWorldSrt,
  relativeSrt, screenDeltaToLocalDelta, type BoundingBox2D } from './transforms';
import { resolveLayerProps, resolveRootProps, type ComponentState, type LayerBase, type LayerProps } from './types';

export type LayoutReference = 'selection' | 'parent' | 'root';
export type LayoutAction = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'distributeX' | 'distributeY' | 'rotateCW' | 'rotateCCW' | 'flipX' | 'flipY';
type LayoutUpdate = { id: string; patch: Partial<LayerProps> };
type Item = { layer: LayerBase; bounds: BoundingBox2D };

function union(bounds: BoundingBox2D[]) {
  return boundingBoxFromPoints(bounds.flatMap(b => [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY }]));
}

export function getLayoutTargets(layers: LayerBase[], selection: string[]) {
  const byId = getLayerMap(layers);
  return getTopmostSelectedIds(layers, selection).flatMap(id => {
    const layer = byId.get(id);
    return layer && isLayerEffectivelyVisible(layers, id) ? [layer] : [];
  });
}

export function getLayoutReferences(layers: LayerBase[], selection: string[]): LayoutReference[] {
  const targets = getLayoutTargets(layers, selection);
  if (!targets.length) return [];
  const [first] = targets;
  const parent = first.parentId && targets.every(layer => layer.parentId === first.parentId);
  return [...(targets.length > 1 ? ['selection' as const] : []), ...(parent ? ['parent' as const] : []), 'root'];
}

export function calculateLayoutUpdates(layers: LayerBase[], states: ComponentState[], stateIndex: number,
  selection: string[], action: LayoutAction, reference: LayoutReference): LayoutUpdate[] | null {
  const targets = getLayoutTargets(layers, selection);
  if (!targets.length || !getLayoutReferences(layers, selection).includes(reference)) return null;
  const byId = getLayerMap(layers);
  const root = resolveRootProps(states, stateIndex);
  const boundsById = new Map<string, BoundingBox2D | null>();
  const getBounds = (layer: LayerBase): BoundingBox2D | null => {
    if (boundsById.has(layer.id)) return boundsById.get(layer.id) ?? null;
    if (!layer.visible) return null;
    boundsById.set(layer.id, null);
    const props = resolveShapeLayerProps(states, stateIndex, layer);
    const world = getLayerWorldSrt(layers, states, stateIndex, layer.id);
    let bounds: BoundingBox2D | null;
    if (layer.kind === 'group') bounds = union(getGroupChildren(layers, layer.id).flatMap(child => {
      const childBounds = getBounds(child);
      return childBounds ? [childBounds] : [];
    }));
    else if (layer.kind === 'shape') {
      const box = isBoxShape(resolveShapeType(layer));
      const path = buildLayerVectorGeometry(layer, box ? { ...props, strokeWidth: 0 } : props);
      const [, , width, height] = path.viewBox.split(' ').map(Number);
      bounds = boundingBoxFromPoints(shapeExtrema(path.d, p => applySrtToPoint(world, {
        x: (p.x / width - 0.5) * props.width, y: (0.5 - p.y / height) * props.height,
      })));
    } else bounds = boundingBoxFromPoints(getLayerCornersInSpace(props, world, layer));
    boundsById.set(layer.id, bounds);
    return bounds;
  };
  const items: Item[] = targets.flatMap(layer => {
    const bounds = getBounds(layer);
    return bounds ? [{ layer, bounds }] : [];
  });
  const selectedBounds = union(items.map(item => item.bounds));
  if (!selectedBounds) return null;

  const parentWorld = (layer: LayerBase) => layer.parentId
    ? getLayerWorldSrt(layers, states, stateIndex, layer.parentId) : { ...root, scale: root.scale ?? 1 };
  const move = ({ layer }: Item, dx: number, dy: number): LayoutUpdate | null => {
    const parent = parentWorld(layer);
    if (Math.abs(parent.scale) < 1e-6) return null;
    const p = resolveLayerProps(states, stateIndex, layer.id);
    const local = screenDeltaToLocalDelta(dx, -dy, parent.rotation, parent.scale, 1, parent);
    const x = cleanNumber(p.x + local.dx);
    const y = cleanNumber(p.y + local.dy);
    if (x === p.x && y === p.y) return null;
    return { id: layer.id, patch: { ...(x !== p.x ? { x } : {}), ...(y !== p.y ? { y } : {}) } };
  };
  if (action === 'rotateCW' || action === 'rotateCCW' || action === 'flipX' || action === 'flipY') {
    return items.map(item => {
      const world = getLayerWorldSrt(layers, states, stateIndex, item.layer.id);
      const pivot = items.length === 1 ? world : { x: selectedBounds.centerX, y: selectedBounds.centerY };
      const operation = { ...pivot, scale: 1, rotation: action === 'rotateCW' ? 90 : action === 'rotateCCW' ? -90 : 0,
        flipX: action === 'flipX', flipY: action === 'flipY' };
      const target = composeSrt(operation, { ...world, x: world.x - pivot.x, y: world.y - pivot.y });
      const next = relativeSrt(parentWorld(item.layer), target);
      if (next.degenerate) return null;
      const previous = resolveLayerProps(states, stateIndex, item.layer.id);
      const { x, y, rotation, flipX = false, flipY = false } = next.srt;
      return { id: item.layer.id, patch: {
        ...(items.length > 1 ? { x, y } : {}),
        ...(rotation !== previous.rotation ? { rotation } : {}),
        ...(flipX !== Boolean(previous.flipX) ? { flipX } : {}),
        ...(flipY !== Boolean(previous.flipY) ? { flipY } : {}),
      } };
    }).filter(update => update !== null);
  }
  if (action === 'distributeX' || action === 'distributeY') {
    if (items.length < 3) return null;
    const [min, max, size] = action === 'distributeX' ? ['minX', 'maxX', 'width'] as const : ['minY', 'maxY', 'height'] as const;
    const ordered = [...items].sort((a, b) => a.bounds[min] - b.bounds[min] || a.bounds[max] - b.bounds[max]);
    const first = ordered[0];
    const last = ordered.reduce((candidate, item) => item.bounds[max] >= candidate.bounds[max] ? item : candidate);
    if (first === last) return null;
    const gap = (selectedBounds[size] - ordered.reduce((sum, item) => sum + item.bounds[size], 0)) / (items.length - 1);
    let edge = first.bounds[max] + gap;
    return ordered.filter(item => item !== first && item !== last).map(item => {
      const delta = edge - item.bounds[min];
      edge += item.bounds[size] + gap;
      return action === 'distributeX' ? move(item, delta, 0) : move(item, 0, delta);
    }).filter(update => update !== null);
  }
  const parent = targets[0].parentId ? byId.get(targets[0].parentId) : undefined;
  const referenceBounds = reference === 'selection' ? selectedBounds : reference === 'parent' && parent ? getBounds(parent)
    : union(getRootLayers(layers).flatMap(layer => {
      const bounds = getBounds(layer);
      return bounds ? [bounds] : [];
    }));
  if (!referenceBounds) return null;
  const keys = { left: 'minX', centerX: 'centerX', right: 'maxX', top: 'maxY', centerY: 'centerY', bottom: 'minY' } as const;
  const key = keys[action];
  return items.map(item => {
    const delta = referenceBounds[key] - item.bounds[key];
    return key.endsWith('X') ? move(item, delta, 0) : move(item, 0, delta);
  }).filter(update => update !== null);
}
