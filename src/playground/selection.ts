import {
  getGroupChildren,
  getLayerMap,
  getRootLayers,
  getSiblingLayers,
  isLayerEffectivelyVisible,
} from './hierarchy';
import { getLayerChain, getWorldBoundingBox, type BoundingBox2D } from './transforms';
import {
  getSelectedLayerIds,
  singleLayerSelection,
  type ComponentState,
  type LayerBase,
  type Selection,
} from './types';

export function pruneSelection(selection: Selection, layers: LayerBase[]): Selection {
  if (selection.type !== 'layers') return selection;
  const map = getLayerMap(layers);
  const valid = selection.ids.filter(id => map.has(id));
  if (valid.length === 0) return { type: 'none' };
  const anchor = selection.anchorId && map.has(selection.anchorId) ? selection.anchorId : valid[0];
  return { type: 'layers', ids: valid, anchorId: anchor };
}

export function toggleLayerInSelection(prev: Selection, layerId: string): Selection {
  if (prev.type !== 'layers') {
    return singleLayerSelection(layerId);
  }
  if (prev.ids.includes(layerId)) {
    const remaining = prev.ids.filter(id => id !== layerId);
    if (remaining.length === 0) return { type: 'none' };
    return {
      type: 'layers',
      ids: remaining,
      anchorId: prev.anchorId && remaining.includes(prev.anchorId) ? prev.anchorId : remaining[0],
    };
  }
  return {
    type: 'layers',
    ids: [...prev.ids, layerId],
    anchorId: prev.anchorId ?? prev.ids[0] ?? layerId,
  };
}

export function selectRangeInList(
  orderedRowIds: string[],
  prev: Selection,
  targetId: string,
): Selection {
  const targetIdx = orderedRowIds.indexOf(targetId);
  if (targetIdx === -1) return singleLayerSelection(targetId);
  const anchorId =
    prev.type === 'layers' && prev.anchorId && orderedRowIds.includes(prev.anchorId)
      ? prev.anchorId
      : prev.type === 'layers' && prev.ids.length > 0 && orderedRowIds.includes(prev.ids[0])
        ? prev.ids[0]
        : targetId;
  const anchorIdx = orderedRowIds.indexOf(anchorId);
  if (anchorIdx === -1) return singleLayerSelection(targetId);
  const start = Math.min(anchorIdx, targetIdx);
  const end = Math.max(anchorIdx, targetIdx);
  return {
    type: 'layers',
    ids: orderedRowIds.slice(start, end + 1),
    anchorId,
  };
}

export function selectAllEditableLayers(
  layers: LayerBase[],
  enteredGroupId?: string | null,
): Selection {
  const scope = enteredGroupId
    ? getGroupChildren(layers, enteredGroupId)
    : getRootLayers(layers);
  const visible = scope.filter(l => l.visible).map(l => l.id);
  const ids = visible.length > 0 ? visible : scope.map(l => l.id);
  if (ids.length === 0) return { type: 'none' };
  return { type: 'layers', ids, anchorId: ids[0] };
}

/**
 * Resolves which layer ID a canvas pointer click selects under Figma group-navigation rules:
 * - Ctrl/Cmd+Click (`deepSelect = true`): selects the clicked child layer directly.
 * - Normal click inside an entered group: selects direct child of `enteredGroupId`.
 * - Normal click from root scope: selects the topmost group containing the leaf.
 */
export function resolveCanvasHitTarget(
  layers: LayerBase[],
  hitLayerId: string,
  enteredGroupId: string | null,
  deepSelect: boolean,
): { targetId: string; nextEnteredGroupId: string | null } {
  const chain = getLayerChain(layers, hitLayerId);
  if (chain.length === 0) {
    return { targetId: hitLayerId, nextEnteredGroupId: enteredGroupId };
  }
  if (deepSelect) {
    const clicked = chain[chain.length - 1];
    return { targetId: clicked.id, nextEnteredGroupId: clicked.parentId ?? null };
  }
  if (enteredGroupId) {
    const enterIdx = chain.findIndex(l => l.id === enteredGroupId);
    if (enterIdx >= 0 && enterIdx + 1 < chain.length) {
      return {
        targetId: chain[enterIdx + 1].id,
        nextEnteredGroupId: enteredGroupId,
      };
    }
  }
  return {
    targetId: chain[0].id,
    nextEnteredGroupId: null,
  };
}

export function boxesIntersect(a: BoundingBox2D, b: BoundingBox2D): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

/**
 * Returns selectable layer IDs in the current group scope intersecting `marqueeBox` (Canvas Cartesian coords).
 */
export function findLayersIntersectingMarquee(
  layers: LayerBase[],
  states: ComponentState[],
  stateIndex: number,
  marqueeBox: BoundingBox2D,
  enteredGroupId: string | null,
): string[] {
  const scope = getSiblingLayers(layers, enteredGroupId ?? undefined).filter(l =>
    isLayerEffectivelyVisible(layers, l.id),
  );
  const hits: string[] = [];
  for (const candidate of scope) {
    const box = getWorldBoundingBox(layers, states, stateIndex, [candidate.id]);
    if (box && boxesIntersect(box, marqueeBox)) {
      hits.push(candidate.id);
    }
  }
  return hits;
}

export function normalizeSelectionArray(selection: Selection, layers: LayerBase[]): string[] {
  const map = getLayerMap(layers);
  return getSelectedLayerIds(selection).filter(id => map.has(id));
}
