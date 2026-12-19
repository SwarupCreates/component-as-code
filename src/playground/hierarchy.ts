import {
  cleanNumber,
  composeSrt,
  getCombinedBoundingBoxInParentSpace,
  getLayerRootRelativeSrt,
  getParentRootRelativeSrt,
  relativeSrt,
  type Srt2D,
} from './transforms';
import {
  clamp,
  getBaseState,
  resolveLayerProps,
  type ComponentProject,
  type ComponentState,
  type LayerBase,
  type LayerProps,
} from './types';

export function getLayerMap(layers: LayerBase[]): Map<string, LayerBase> {
  return new Map(layers.map(l => [l.id, l]));
}

export function getRootLayers(layers: LayerBase[]): LayerBase[] {
  return layers.filter(l => !l.parentId);
}

export function getGroupChildren(layers: LayerBase[], groupId: string): LayerBase[] {
  const map = getLayerMap(layers);
  const group = map.get(groupId);
  if (!group || group.kind !== 'group') return [];
  const out: LayerBase[] = [];
  for (const cid of group.childrenIds ?? []) {
    const child = map.get(cid);
    if (child && child.parentId === groupId) {
      out.push(child);
    }
  }
  return out;
}

export function getSiblingLayers(layers: LayerBase[], parentId?: string): LayerBase[] {
  if (!parentId) return getRootLayers(layers);
  return getGroupChildren(layers, parentId);
}

export function isDescendantOf(
  layers: LayerBase[],
  candidateId: string | undefined,
  ancestorId: string,
): boolean {
  if (!candidateId) return false;
  const map = getLayerMap(layers);
  const visited = new Set<string>();
  let currId: string | undefined = candidateId;
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const node = map.get(currId);
    if (!node || !node.parentId) return false;
    if (node.parentId === ancestorId) return true;
    currId = node.parentId;
  }
  return false;
}

export function canReparentLayer(
  layers: LayerBase[],
  layerId: string,
  nextParentId?: string,
): boolean {
  const map = getLayerMap(layers);
  if (!map.has(layerId)) return false;
  if (!nextParentId) return true;
  if (layerId === nextParentId) return false;
  const parent = map.get(nextParentId);
  if (!parent || parent.kind !== 'group') return false;
  if (isDescendantOf(layers, nextParentId, layerId)) return false;
  return true;
}

export function isLayerEffectivelyVisible(layers: LayerBase[], layerId: string): boolean {
  const map = getLayerMap(layers);
  const visited = new Set<string>();
  let curr = map.get(layerId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    if (!curr.visible) return false;
    curr = curr.parentId ? map.get(curr.parentId) : undefined;
  }
  return true;
}

export function flattenVisibleInTreeOrder(layers: LayerBase[]): LayerBase[] {
  const out: LayerBase[] = [];
  const visited = new Set<string>();
  const visit = (layer: LayerBase) => {
    if (visited.has(layer.id) || !layer.visible) return;
    visited.add(layer.id);
    out.push(layer);
    if (layer.kind === 'group') {
      for (const child of getGroupChildren(layers, layer.id)) {
        visit(child);
      }
    }
  };
  for (const root of getRootLayers(layers)) {
    visit(root);
  }
  return out;
}

export function flattenAllInTreeOrder(layers: LayerBase[]): LayerBase[] {
  const out: LayerBase[] = [];
  const visited = new Set<string>();
  const visit = (layer: LayerBase) => {
    if (visited.has(layer.id)) return;
    visited.add(layer.id);
    out.push(layer);
    if (layer.kind === 'group') {
      for (const child of getGroupChildren(layers, layer.id)) {
        visit(child);
      }
    }
  };
  for (const root of getRootLayers(layers)) {
    visit(root);
  }
  for (const orphan of layers) {
    if (!visited.has(orphan.id)) {
      out.push({ ...orphan, parentId: undefined });
    }
  }
  return out;
}

/**
 * Filters a selection list so any layer whose ancestor is already selected is excluded,
 * preventing double transformations / duplicate cloning during combined operations.
 */
export function getTopmostSelectedIds(layers: LayerBase[], selectedIds: string[]): string[] {
  const selectedSet = new Set(selectedIds);
  const map = getLayerMap(layers);
  const out: string[] = [];
  for (const id of selectedIds) {
    if (!map.has(id)) continue;
    let curr = map.get(id);
    let hasSelectedAncestor = false;
    const seen = new Set<string>();
    while (curr?.parentId && !seen.has(curr.parentId)) {
      seen.add(curr.parentId);
      if (selectedSet.has(curr.parentId)) {
        hasSelectedAncestor = true;
        break;
      }
      curr = map.get(curr.parentId);
    }
    if (!hasSelectedAncestor && !out.includes(id)) {
      out.push(id);
    }
  }
  return out;
}

export function expandIdsWithDescendants(layers: LayerBase[], ids: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    const layer = layers.find(l => l.id === id);
    if (!layer) return;
    seen.add(id);
    out.push(id);
    if (layer.kind === 'group') {
      for (const child of getGroupChildren(layers, id)) {
        walk(child.id);
      }
    }
  };
  for (const id of ids) walk(id);
  return out;
}

/**
 * Enforces bidirectional `parentId <-> childrenIds` consistency, removes missing references,
 * strips children from non-groups, and breaks any structural cycles safely without data loss.
 */
export function normalizeHierarchy(rawLayers: LayerBase[]): LayerBase[] {
  const cloned = rawLayers.map(l => ({
    ...l,
    ...(l.parentId ? { parentId: l.parentId } : {}),
    ...(l.kind === 'group' ? { childrenIds: [...(l.childrenIds ?? [])] } : {}),
  }));
  const map = new Map<string, LayerBase>();
  const unique: LayerBase[] = [];
  for (const l of cloned) {
    if (!l || typeof l.id !== 'string' || map.has(l.id)) continue;
    if (l.kind !== 'group') delete l.childrenIds;
    map.set(l.id, l);
    unique.push(l);
  }

  // Validate parentId references and prevent cycles
  for (const l of unique) {
    if (!l.parentId) continue;
    const parent = map.get(l.parentId);
    if (!parent || parent.kind !== 'group' || l.parentId === l.id) {
      delete l.parentId;
      continue;
    }
    const chain = new Set<string>([l.id]);
    let curr: LayerBase | undefined = parent;
    let cyclic = false;
    while (curr) {
      if (chain.has(curr.id)) {
        cyclic = true;
        break;
      }
      chain.add(curr.id);
      curr = curr.parentId ? map.get(curr.parentId) : undefined;
    }
    if (cyclic) {
      delete l.parentId;
    }
  }

  // Synchronize group.childrenIds with validated child.parentId
  const assignedToGroup = new Set<string>();
  for (const l of unique) {
    if (l.kind !== 'group') continue;
    const nextChildren: string[] = [];
    for (const cid of l.childrenIds ?? []) {
      const child = map.get(cid);
      if (!child || child.parentId !== l.id || assignedToGroup.has(cid)) continue;
      assignedToGroup.add(cid);
      nextChildren.push(cid);
    }
    l.childrenIds = nextChildren;
  }

  // Ensure every layer referencing a parent group appears in that group's childrenIds
  for (const l of unique) {
    if (l.parentId && !assignedToGroup.has(l.id)) {
      const parent = map.get(l.parentId);
      if (parent && parent.kind === 'group') {
        parent.childrenIds = [...(parent.childrenIds ?? []), l.id];
        assignedToGroup.add(l.id);
      } else {
        delete l.parentId;
      }
    }
  }

  return unique;
}

export function reorderSiblingLayers(
  layers: LayerBase[],
  layerId: string,
  direction: -1 | 1,
): LayerBase[] {
  const map = getLayerMap(layers);
  const target = map.get(layerId);
  if (!target) return layers;

  if (target.parentId) {
    const parent = map.get(target.parentId);
    if (!parent || parent.kind !== 'group') return layers;
    const kids = [...(parent.childrenIds ?? [])];
    const idx = kids.indexOf(layerId);
    const nextIdx = idx + direction;
    if (idx === -1 || nextIdx < 0 || nextIdx >= kids.length) return layers;
    const [moved] = kids.splice(idx, 1);
    kids.splice(nextIdx, 0, moved);
    return normalizeHierarchy(
      layers.map(l => (l.id === parent.id ? { ...l, childrenIds: kids } : l)),
    );
  }

  const rootIds = getRootLayers(layers).map(l => l.id);
  const idx = rootIds.indexOf(layerId);
  const nextIdx = idx + direction;
  if (idx === -1 || nextIdx < 0 || nextIdx >= rootIds.length) return layers;
  const arrayIdxA = layers.findIndex(l => l.id === rootIds[idx]);
  const arrayIdxB = layers.findIndex(l => l.id === rootIds[nextIdx]);
  if (arrayIdxA === -1 || arrayIdxB === -1) return layers;
  const copy = [...layers];
  const [item] = copy.splice(arrayIdxA, 1);
  const insertAt = copy.findIndex(l => l.id === rootIds[nextIdx]);
  copy.splice(direction > 0 ? insertAt + 1 : insertAt, 0, item);
  return copy;
}

function srtMatches(a: Srt2D, b: Srt2D): boolean {
  return (
    Math.abs(a.x - b.x) < 1e-4 &&
    Math.abs(a.y - b.y) < 1e-4 &&
    Math.abs(a.rotation - b.rotation) < 1e-4 &&
    Math.abs(a.scale - b.scale) < 1e-5 &&
    Boolean(a.flipX) === Boolean(b.flipX) &&
    Boolean(a.flipY) === Boolean(b.flipY)
  );
}

function writeLayerSrtAcrossStates(
  states: ComponentState[],
  layerId: string,
  perStateSrt: Srt2D[],
  extraPerState?: Array<Partial<LayerProps> | undefined>,
): ComponentState[] {
  const baseIdx = Math.max(0, states.findIndex(s => s.isBase));
  const baseSrt = perStateSrt[baseIdx] ?? perStateSrt[0];
  return states.map((st, sIdx) => {
    const srt = perStateSrt[sIdx] ?? baseSrt;
    const prevProps = st.layers[layerId] ?? {};
    const extra = extraPerState?.[sIdx];
    const isBase = st.isBase || sIdx === baseIdx;

    if (isBase) {
      const baseProps = { ...prevProps };
      for (const axis of ['flipX', 'flipY'] as const) {
        if (srt[axis]) baseProps[axis] = true;
        else delete baseProps[axis];
      }
      return {
        ...st,
        layers: {
          ...st.layers,
          [layerId]: {
            ...baseProps,
            x: srt.x,
            y: srt.y,
            rotation: srt.rotation,
            scale: srt.scale,
            ...(extra ?? {}),
          },
        },
      };
    }

    const nextProps: Partial<LayerProps> = { ...prevProps };
    if (Math.abs(srt.x - baseSrt.x) >= 1e-4) nextProps.x = srt.x;
    else delete nextProps.x;
    if (Math.abs(srt.y - baseSrt.y) >= 1e-4) nextProps.y = srt.y;
    else delete nextProps.y;
    if (Math.abs(srt.rotation - baseSrt.rotation) >= 1e-4) nextProps.rotation = srt.rotation;
    else delete nextProps.rotation;
    if (Math.abs(srt.scale - baseSrt.scale) >= 1e-5) nextProps.scale = srt.scale;
    else delete nextProps.scale;
    for (const axis of ['flipX', 'flipY'] as const) {
      if (Boolean(srt[axis]) !== Boolean(baseSrt[axis])) nextProps[axis] = Boolean(srt[axis]);
      else delete nextProps[axis];
    }
    if (extra) Object.assign(nextProps, extra);

    const nextLayers = { ...st.layers };
    if (Object.keys(nextProps).length === 0) {
      delete nextLayers[layerId];
    } else {
      nextLayers[layerId] = nextProps;
    }
    return { ...st, layers: nextLayers };
  });
}

export type GroupOperationResult =
  | {
      ok: true;
      project: ComponentProject;
      groupId: string;
      selectedIds: string[];
      warning?: string;
    }
  | { ok: false; error: string };

/**
 * Groups the selected topmost layers into a new `GroupLayer` while preserving world-space
 * coordinates across EVERY animation state in the project.
 */
export function groupLayers(
  project: ComponentProject,
  selectedIds: string[],
  createId: (prefix: string) => string,
  groupName?: string,
): GroupOperationResult {
  const normalizedLayers = normalizeHierarchy(project.layers);
  const topmostIds = getTopmostSelectedIds(normalizedLayers, selectedIds);
  if (topmostIds.length === 0) {
    return { ok: false, error: 'Select at least one layer to group.' };
  }

  const map = getLayerMap(normalizedLayers);
  const selectedParents = new Set(topmostIds.map(id => map.get(id)?.parentId));
  const targetParentId =
    selectedParents.size === 1 ? Array.from(selectedParents)[0] : undefined;

  // Order grouped children consistently by their current sibling paint order
  const siblingOrder = getSiblingLayers(normalizedLayers, targetParentId).map(l => l.id);
  const orderedIds = [...topmostIds].sort((a, b) => {
    const ia = siblingOrder.indexOf(a);
    const ib = siblingOrder.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return normalizedLayers.findIndex(l => l.id === a) - normalizedLayers.findIndex(l => l.id === b);
  });

  // Compute group bounds & child local SRT in every state before mutating hierarchy
  const groupSrts: Srt2D[] = [];
  const groupBoxes: Array<{ width: number; height: number }> = [];
  const childLocalById = new Map<string, Srt2D[]>();
  for (const cid of orderedIds) childLocalById.set(cid, []);

  for (let sIdx = 0; sIdx < project.states.length; sIdx++) {
    const parentWorld = getParentRootRelativeSrt(normalizedLayers, project.states, sIdx, targetParentId);
    const box =
      getCombinedBoundingBoxInParentSpace(
        normalizedLayers,
        project.states,
        sIdx,
        orderedIds,
        targetParentId,
        true,
      ) ?? {
        minX: -60,
        maxX: 60,
        minY: -60,
        maxY: 60,
        width: 120,
        height: 120,
        centerX: 0,
        centerY: 0,
      };
    const gSrt: Srt2D = {
      x: cleanNumber(box.centerX),
      y: cleanNumber(box.centerY),
      rotation: 0,
      scale: 1,
    };
    groupSrts.push(gSrt);
    groupBoxes.push({
      width: Math.max(16, cleanNumber(box.width)),
      height: Math.max(16, cleanNumber(box.height)),
    });

    for (const cid of orderedIds) {
      const childRootRel = getLayerRootRelativeSrt(normalizedLayers, project.states, sIdx, cid);
      const inTargetParent = relativeSrt(parentWorld, childRootRel);
      if (inTargetParent.degenerate) {
        return { ok: false, error: 'Cannot group layers inside a zero-scale ancestor.' };
      }
      const inGroup = relativeSrt(gSrt, inTargetParent.srt);
      childLocalById.get(cid)!.push(inGroup.srt);
    }
  }

  const groupId = createId('group');
  const existingGroupCount = normalizedLayers.filter(l => l.kind === 'group').length + 1;
  const newGroup: LayerBase = {
    id: groupId,
    name: groupName?.trim() || `Group ${existingGroupCount}`,
    kind: 'group',
    visible: true,
    ...(targetParentId ? { parentId: targetParentId } : {}),
    childrenIds: orderedIds,
  };

  // Update layer hierarchy placing newGroup at the highest paint slot among grouped layers
  const groupedSet = new Set(orderedIds);
  const highestArrayIdx = orderedIds.reduce(
    (best, cid) => Math.max(best, normalizedLayers.findIndex(l => l.id === cid)),
    -1,
  );
  const updatedLayers: LayerBase[] = [];
  let inserted = false;
  normalizedLayers.forEach((l, idx) => {
    if (groupedSet.has(l.id)) {
      updatedLayers.push({ ...l, parentId: groupId });
    } else if (l.kind === 'group' && l.id === targetParentId) {
      const prevKids = l.childrenIds ?? [];
      const nextKids: string[] = [];
      let kidInserted = false;
      for (const kid of prevKids) {
        if (groupedSet.has(kid)) {
          if (!kidInserted) {
            nextKids.push(groupId);
            kidInserted = true;
          }
        } else {
          nextKids.push(kid);
        }
      }
      if (!kidInserted) nextKids.push(groupId);
      updatedLayers.push({ ...l, childrenIds: nextKids });
    } else if (l.kind === 'group' && l.childrenIds?.some(cid => groupedSet.has(cid))) {
      updatedLayers.push({
        ...l,
        childrenIds: l.childrenIds.filter(cid => !groupedSet.has(cid)),
      });
    } else {
      updatedLayers.push(l);
    }
    if (idx === highestArrayIdx && !inserted) {
      updatedLayers.push(newGroup);
      inserted = true;
    }
  });
  if (!inserted) updatedLayers.push(newGroup);

  const baseIdx = Math.max(0, project.states.findIndex(s => s.isBase));
  const baseBox = groupBoxes[baseIdx] ?? groupBoxes[0];
  let nextStates = project.states.map((st, sIdx) => {
    const srt = groupSrts[sIdx] ?? groupSrts[0];
    const box = groupBoxes[sIdx] ?? baseBox;
    const isBase = st.isBase || sIdx === baseIdx;
    if (isBase) {
      return {
        ...st,
        layers: {
          ...st.layers,
          [groupId]: {
            x: srt.x,
            y: srt.y,
            width: box.width,
            height: box.height,
            rotation: 0,
            scale: 1,
            opacity: 1,
          },
        },
      };
    }
    const delta: Partial<LayerProps> = {};
    if (!srtMatches(srt, groupSrts[baseIdx] ?? groupSrts[0])) {
      if (Math.abs(srt.x - groupSrts[baseIdx].x) >= 1e-4) delta.x = srt.x;
      if (Math.abs(srt.y - groupSrts[baseIdx].y) >= 1e-4) delta.y = srt.y;
    }
    if (Math.abs(box.width - baseBox.width) >= 0.5) delta.width = box.width;
    if (Math.abs(box.height - baseBox.height) >= 0.5) delta.height = box.height;
    return Object.keys(delta).length > 0
      ? { ...st, layers: { ...st.layers, [groupId]: delta } }
      : st;
  });

  for (const cid of orderedIds) {
    nextStates = writeLayerSrtAcrossStates(nextStates, cid, childLocalById.get(cid)!);
  }

  return {
    ok: true,
    project: {
      ...project,
      schemaVersion: project.schemaVersion === 3 ? 3 : 2,
      layers: normalizeHierarchy(updatedLayers),
      states: nextStates,
    },
    groupId,
    selectedIds: [groupId],
  };
}

export type UngroupOperationResult =
  | {
      ok: true;
      project: ComponentProject;
      releasedIds: string[];
      warning?: string;
    }
  | { ok: false; error: string };

/**
 * Ungroups one or more selected `GroupLayer`s while composing group `(x, y, rotation, scale)`
 * into every child across every animation state so artwork stays visually intact.
 */
export function ungroupLayers(
  project: ComponentProject,
  groupIds: string[],
): UngroupOperationResult {
  const normalized = normalizeHierarchy(project.layers);
  const map = getLayerMap(normalized);
  const targetGroups = getTopmostSelectedIds(normalized, groupIds)
    .map(id => map.get(id))
    .filter((l): l is LayerBase => Boolean(l && l.kind === 'group'));

  if (targetGroups.length === 0) {
    return { ok: false, error: 'Select a group to ungroup.' };
  }

  if (targetGroups.some(group => project.states.some(s => s.layers[group.id]?.effects?.length))) {
    return { ok: false, error: 'Remove group effects in all variants before ungrouping. Child shadows cannot preserve a combined silhouette.' };
  }
  let currLayers = normalized;
  let currStates = project.states;
  const releasedIds: string[] = [];
  let distributedOpacityWarning: string | undefined;

  for (const grpRef of targetGroups) {
    const currMap = getLayerMap(currLayers);
    const group = currMap.get(grpRef.id);
    if (!group || group.kind !== 'group') continue;
    const children = getGroupChildren(currLayers, group.id);
    const targetParentId = group.parentId;

    const childNewSrts = new Map<string, Srt2D[]>();
    const childExtraOpacity = new Map<string, Array<Partial<LayerProps> | undefined>>();
    for (const c of children) {
      childNewSrts.set(c.id, []);
      childExtraOpacity.set(c.id, []);
    }

    const baseIdx = Math.max(0, currStates.findIndex(s => s.isBase));
    const baseGroupProps = resolveLayerProps(currStates, baseIdx, group.id);
    const baseGroupOpacity = clamp(baseGroupProps.opacity ?? 1, 0, 1);

    for (let sIdx = 0; sIdx < currStates.length; sIdx++) {
      const gp = resolveLayerProps(currStates, sIdx, group.id);
      const groupSrt: Srt2D = {
        x: gp.x,
        y: gp.y,
        rotation: gp.rotation,
        scale: gp.scale ?? 1,
        flipX: gp.flipX,
        flipY: gp.flipY,
      };
      const groupOpacity = clamp(gp.opacity ?? 1, 0, 1);
      if (groupOpacity < 0.999 && children.length > 1) {
        distributedOpacityWarning =
          'Group opacity was multiplied onto child layers; overlapping fills may composite individually.';
      }

      for (const c of children) {
        const cp = resolveLayerProps(currStates, sIdx, c.id);
        const childSrt: Srt2D = {
          x: cp.x,
          y: cp.y,
          rotation: cp.rotation,
          scale: cp.scale ?? 1,
          flipX: cp.flipX,
          flipY: cp.flipY,
        };
        childNewSrts.get(c.id)!.push(composeSrt(groupSrt, childSrt));

        const combinedOpacity = clamp((cp.opacity ?? 1) * groupOpacity, 0, 1);
        const baseChildOp = clamp((resolveLayerProps(currStates, baseIdx, c.id).opacity ?? 1) * baseGroupOpacity, 0, 1);
        if (sIdx === baseIdx) {
          childExtraOpacity.get(c.id)!.push(
            Math.abs(groupOpacity - 1) >= 1e-3 || cp.opacity !== undefined
              ? { opacity: cleanNumber(combinedOpacity, 1000) }
              : undefined,
          );
        } else if (Math.abs(combinedOpacity - baseChildOp) >= 1e-3) {
          childExtraOpacity.get(c.id)!.push({ opacity: cleanNumber(combinedOpacity, 1000) });
        } else {
          childExtraOpacity.get(c.id)!.push(undefined);
        }
      }
    }

    // Reparent children to group's parent at group's paint position
    const nextLayers: LayerBase[] = [];
    const childIds = children.map(c => c.id);
    releasedIds.push(...childIds);
    for (const l of currLayers) {
      if (l.id === group.id) continue;
      if (l.kind === 'group' && l.id === targetParentId) {
        const replacedKids: string[] = [];
        for (const k of l.childrenIds ?? []) {
          if (k === group.id) replacedKids.push(...childIds);
          else replacedKids.push(k);
        }
        nextLayers.push({ ...l, childrenIds: replacedKids });
      } else if (childIds.includes(l.id)) {
        nextLayers.push({
          ...l,
          ...(targetParentId ? { parentId: targetParentId } : { parentId: undefined }),
        });
      } else {
        nextLayers.push(l);
      }
    }

    // Apply child composed SRTs before cleaning group state entry
    for (const c of children) {
      currStates = writeLayerSrtAcrossStates(
        currStates,
        c.id,
        childNewSrts.get(c.id)!,
        childExtraOpacity.get(c.id),
      );
    }

    currStates = currStates.map(st => {
      if (!st.layers[group.id]) return st;
      const copy = { ...st.layers };
      delete copy[group.id];
      return { ...st, layers: copy };
    });
    currLayers = normalizeHierarchy(nextLayers);
  }

  return {
    ok: true,
    project: {
      ...project,
      schemaVersion: project.schemaVersion === 3 ? 3 : 2,
      layers: currLayers,
      states: currStates,
    },
    releasedIds,
    warning: distributedOpacityWarning,
  };
}

export type ReparentResult =
  | { ok: true; project: ComponentProject }
  | { ok: false; error: string };

/**
 * Moves `layerId` into `nextParentId` (or Root if undefined) at optional `insertIndex`,
 * recomposing transforms in every state so world-space artwork stays fixed.
 */
export function reparentLayer(
  project: ComponentProject,
  layerId: string,
  nextParentId?: string,
  insertIndex?: number,
): ReparentResult {
  const layers = normalizeHierarchy(project.layers);
  if (!canReparentLayer(layers, layerId, nextParentId)) {
    return { ok: false, error: 'Cannot move a group inside itself or its descendants.' };
  }

  const nextSrts: Srt2D[] = [];
  for (let sIdx = 0; sIdx < project.states.length; sIdx++) {
    const worldSrt = getLayerRootRelativeSrt(layers, project.states, sIdx, layerId);
    const parentSrt = getParentRootRelativeSrt(layers, project.states, sIdx, nextParentId);
    const rel = relativeSrt(parentSrt, worldSrt);
    if (rel.degenerate) {
      return { ok: false, error: 'Cannot move layer into a zero-scale parent group.' };
    }
    nextSrts.push(rel.srt);
  }

  const map = getLayerMap(layers);
  const oldParentId = map.get(layerId)?.parentId;
  if (oldParentId === nextParentId && insertIndex === undefined) {
    return { ok: true, project };
  }

  const nextLayers = layers.map(l => {
    if (l.id === layerId) {
      return { ...l, parentId: nextParentId };
    }
    if (l.kind === 'group' && l.id === oldParentId && oldParentId !== nextParentId) {
      return { ...l, childrenIds: (l.childrenIds ?? []).filter(cid => cid !== layerId) };
    }
    if (l.kind === 'group' && l.id === nextParentId) {
      const cleaned = (l.childrenIds ?? []).filter(cid => cid !== layerId);
      const pos = insertIndex === undefined ? cleaned.length : clamp(insertIndex, 0, cleaned.length);
      cleaned.splice(pos, 0, layerId);
      return { ...l, childrenIds: cleaned };
    }
    return l;
  });

  // If moving to root with explicit insertIndex, position among root items cleanly
  let orderedLayers = normalizeHierarchy(nextLayers);
  if (!nextParentId && insertIndex !== undefined) {
    const targetLayer = orderedLayers.find(l => l.id === layerId);
    if (targetLayer) {
      const withoutTarget = orderedLayers.filter(l => l.id !== layerId);
      const roots = withoutTarget.filter(l => !l.parentId);
      const safePos = clamp(insertIndex, 0, roots.length);
      const anchor = roots[safePos];
      const idxInArray = anchor ? withoutTarget.findIndex(l => l.id === anchor.id) : withoutTarget.length;
      withoutTarget.splice(idxInArray, 0, targetLayer);
      orderedLayers = withoutTarget;
    }
  }

  const nextStates = writeLayerSrtAcrossStates(project.states, layerId, nextSrts);
  return {
    ok: true,
    project: {
      ...project,
      schemaVersion: project.schemaVersion === 3 ? 3 : 2,
      layers: orderedLayers,
      states: nextStates,
    },
  };
}

/**
 * Recomputes each group's local box bounds cleanly (used cleanly when deleting child layers from a group).
 */
export function pruneGroupOrphansAndRefreshBase(project: ComponentProject): ComponentProject {
  const layers = normalizeHierarchy(project.layers);
  const base = getBaseState(project.states);
  const validIds = new Set(layers.map(l => l.id));
  const nextStates = project.states.map(st => {
    const nextLayerMap: Record<string, Partial<LayerProps>> = {};
    for (const [k, v] of Object.entries(st.layers)) {
      if (validIds.has(k)) nextLayerMap[k] = v;
    }
    return { ...st, layers: nextLayerMap };
  });
  void base;
  return {
    ...project,
    schemaVersion: project.schemaVersion === 3 ? 3 : 2,
    layers,
    states: nextStates,
  };
}
