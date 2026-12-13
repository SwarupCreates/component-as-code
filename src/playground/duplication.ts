import { createVectorGeometryRekeyer } from './vectorPath';
import { normalizeNativeText } from './nativeTextModel';
import { normalizeNativeTextRuns } from './nativeTextRuns';
import {
  expandIdsWithDescendants,
  getLayerMap,
  getTopmostSelectedIds,
  normalizeHierarchy,
} from './hierarchy';
import { cleanNumber } from './transforms';
import type {
  ComponentProject,
  ComponentState,
  LayerBase,
  LayerProps,
} from './types';

export type DuplicationDisplacement = {
  dx: number;
  dy: number;
};

export const DEFAULT_DUPLICATION_DISPLACEMENT: DuplicationDisplacement = {
  dx: 16,
  dy: -16,
};

export type CacClipboardStateSnapshot = {
  stateId: string;
  stateName: string;
  isBase: boolean;
  layerProps: Record<string, Partial<LayerProps>>;
};

export type CacClipboardPayload = {
  kind: 'cac-layers-v1';
  sourceProjectId?: string;
  layers: LayerBase[];
  rootIds: string[];
  stateSnapshots: CacClipboardStateSnapshot[];
};

const CLIPBOARD_STORAGE_KEY = 'cac.clipboard.v1';
const CLIPBOARD_TEXT_PREFIX = 'CAC_LAYERS_V1:';
type GeometryRekeyers = Map<string, ReturnType<typeof createVectorGeometryRekeyer>>;

function rekeyLayerProps(props: Partial<LayerProps>, rekey: ReturnType<typeof createVectorGeometryRekeyer> | undefined) {
  if (rekey && props.pathGeometry) props.pathGeometry = rekey(props.pathGeometry);
  return props;
}
let memoryClipboard: CacClipboardPayload | null = null;

function deepCloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function shiftRootOverrideCoords(
  sourceProps: Partial<LayerProps>,
  dx: number,
  dy: number,
  isBase: boolean,
): Partial<LayerProps> {
  const copy = deepCloneValue(sourceProps);
  if (isBase) {
    copy.x = cleanNumber((copy.x ?? 0) + dx, 1000);
    copy.y = cleanNumber((copy.y ?? 0) + dy, 1000);
  } else {
    if (copy.x !== undefined) copy.x = cleanNumber(copy.x + dx, 1000);
    if (copy.y !== undefined) copy.y = cleanNumber(copy.y + dy, 1000);
  }
  return copy;
}

function makeCopyLabel(name: string, siblingNames: Set<string>): string {
  const base = name.replace(/\s+copy(?:\s+\d+)?$/i, '').trim() || name;
  let candidate = `${base} copy`;
  if (!siblingNames.has(candidate.toLowerCase())) {
    siblingNames.add(candidate.toLowerCase());
    return candidate;
  }
  for (let n = 2; n < 1000; n++) {
    candidate = `${base} copy ${n}`;
    if (!siblingNames.has(candidate.toLowerCase())) {
      siblingNames.add(candidate.toLowerCase());
      return candidate;
    }
  }
  return candidate;
}

/**
 * Duplicates the selected layer/group subtrees inside the SAME project with fresh unique IDs,
 * preserving hierarchy, SVG graphics/paint slots, state overrides, and shifting topmost copies
 * by `displacement`.
 */
export function duplicateSelectionInProject(
  project: ComponentProject,
  selectedIds: string[],
  displacement: DuplicationDisplacement,
  createId: (prefix: string) => string,
): { project: ComponentProject; duplicatedIds: string[]; skipped?: boolean } {
  const layers = normalizeHierarchy(project.layers);
  const topmostIds = getTopmostSelectedIds(layers, selectedIds);
  if (topmostIds.length === 0) {
    return { project, duplicatedIds: [], skipped: true };
  }

  const allSubtreeIds = expandIdsWithDescendants(layers, topmostIds);
  const idMap = new Map<string, string>();
  const map = getLayerMap(layers);

  for (const oldId of allSubtreeIds) {
    const oldLayer = map.get(oldId);
    const prefix =
      oldLayer?.kind === 'group'
        ? 'group'
        : oldLayer?.kind === 'icon'
          ? 'svg'
          : 'shape';
    idMap.set(oldId, createId(prefix));
  }

  const topmostSet = new Set(topmostIds);
  const existingNames = new Set(layers.map(l => l.name.toLowerCase()));
  const geometryRekeyers: GeometryRekeyers = new Map();
  for (const [oldId, newId] of idMap) {
    if (map.get(oldId)?.kind === 'path') geometryRekeyers.set(oldId, createVectorGeometryRekeyer(newId));
  }

  const clonedLayers: LayerBase[] = allSubtreeIds.map(oldId => {
    const src = deepCloneValue(map.get(oldId)!);
    const newId = idMap.get(oldId)!;
    const isTop = topmostSet.has(oldId);
    const mappedParentId = isTop
      ? src.parentId
      : src.parentId
        ? idMap.get(src.parentId)
        : undefined;
    return {
      ...src,
      id: newId,
      ...(src.kind === 'path' ? { geometry: geometryRekeyers.get(oldId)!(src.geometry) } : {}),
      name: isTop ? makeCopyLabel(src.name, existingNames) : src.name,
      ...(mappedParentId ? { parentId: mappedParentId } : { parentId: undefined }),
      ...(src.kind === 'group'
        ? {
            childrenIds: (src.childrenIds ?? [])
              .map(cid => idMap.get(cid))
              .filter((cid): cid is string => Boolean(cid)),
          }
        : {}),
    };
  });

  // Insert each topmost copy right after its source or append cleanly under shared parent
  const newTopmostIds = topmostIds.map(id => idMap.get(id)!);
  let nextLayers = [...layers, ...clonedLayers];
  for (const oldTopId of topmostIds) {
    const srcParentId = map.get(oldTopId)?.parentId;
    const newTopId = idMap.get(oldTopId)!;
    if (srcParentId) {
      nextLayers = nextLayers.map(l => {
        if (l.id !== srcParentId || l.kind !== 'group') return l;
        const kids = [...(l.childrenIds ?? [])];
        const idx = kids.indexOf(oldTopId);
        if (idx >= 0) kids.splice(idx + 1, 0, newTopId);
        else kids.push(newTopId);
        return { ...l, childrenIds: kids };
      });
    }
  }
  nextLayers = normalizeHierarchy(nextLayers);

  const nextStates: ComponentState[] = project.states.map(st => {
    const nextLayerMap: Record<string, Partial<LayerProps>> = { ...st.layers };
    for (const oldId of allSubtreeIds) {
      const newId = idMap.get(oldId)!;
      const srcProps = st.layers[oldId];
      if (!srcProps && !(st.isBase && topmostSet.has(oldId))) continue;
      if (topmostSet.has(oldId)) {
        nextLayerMap[newId] = shiftRootOverrideCoords(
          srcProps ?? {},
          displacement.dx,
          displacement.dy,
          Boolean(st.isBase),
        );
      } else if (srcProps) {
        nextLayerMap[newId] = deepCloneValue(srcProps);
      }
      rekeyLayerProps(nextLayerMap[newId], geometryRekeyers.get(oldId));
    }
    return { ...st, layers: nextLayerMap };
  });

  return {
    project: {
      ...project,
      schemaVersion: project.schemaVersion === 3 ? 3 : 2,
      layers: nextLayers,
      states: nextStates,
    },
    duplicatedIds: newTopmostIds,
  };
}

export function buildClipboardPayload(
  project: ComponentProject,
  selectedIds: string[],
  sourceProjectId?: string,
): CacClipboardPayload | null {
  const layers = normalizeHierarchy(project.layers);
  const topmostIds = getTopmostSelectedIds(layers, selectedIds);
  if (topmostIds.length === 0) return null;

  const allSubtreeIds = expandIdsWithDescendants(layers, topmostIds);
  const subSet = new Set(allSubtreeIds);
  const topmostSet = new Set(topmostIds);
  const map = getLayerMap(layers);

  const copiedLayers: LayerBase[] = allSubtreeIds.map(id => {
    const cloned = deepCloneValue(map.get(id)!);
    if (topmostSet.has(id)) {
      delete cloned.parentId;
    }
    if (cloned.kind === 'group') {
      cloned.childrenIds = (cloned.childrenIds ?? []).filter(cid => subSet.has(cid));
    }
    return cloned;
  });

  const stateSnapshots: CacClipboardStateSnapshot[] = project.states.map(st => {
    const layerProps: Record<string, Partial<LayerProps>> = {};
    for (const id of allSubtreeIds) {
      if (st.layers[id]) {
        layerProps[id] = deepCloneValue(st.layers[id]);
      }
    }
    return {
      stateId: st.id,
      stateName: st.name,
      isBase: Boolean(st.isBase),
      layerProps,
    };
  });

  return {
    kind: 'cac-layers-v1',
    sourceProjectId,
    layers: copiedLayers,
    rootIds: topmostIds,
    stateSnapshots,
  };
}

export function parseClipboardPayload(rawText: string): CacClipboardPayload | null {
  if (!rawText || !rawText.startsWith(CLIPBOARD_TEXT_PREFIX)) return null;
  try {
    const parsed = JSON.parse(rawText.slice(CLIPBOARD_TEXT_PREFIX.length)) as Partial<CacClipboardPayload>;
    if (
      parsed.kind !== 'cac-layers-v1' ||
      !Array.isArray(parsed.layers) ||
      !Array.isArray(parsed.rootIds) ||
      !Array.isArray(parsed.stateSnapshots)
    ) {
      return null;
    }
    return parsed as CacClipboardPayload;
  } catch {
    return null;
  }
}

export function saveInternalClipboard(payload: CacClipboardPayload): void {
  memoryClipboard = deepCloneValue(payload);
  try {
    window.localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage quota or private browsing must not block internal clipboard.
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(CLIPBOARD_TEXT_PREFIX + JSON.stringify(payload)).catch(() => {});
    }
  } catch {
    // Ignore restricted system clipboard environments.
  }
}

export async function readCacClipboard(): Promise<CacClipboardPayload | null> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      const text = await navigator.clipboard.readText();
      const parsed = parseClipboardPayload(text);
      if (parsed) return parsed;
    }
  } catch {
    // Permission denied or unsupported readText falls back seamlessly.
  }
  if (memoryClipboard) return deepCloneValue(memoryClipboard);
  try {
    const raw = window.localStorage.getItem(CLIPBOARD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CacClipboardPayload>;
      if (
        parsed.kind === 'cac-layers-v1' &&
        Array.isArray(parsed.layers) &&
        Array.isArray(parsed.rootIds) &&
        Array.isArray(parsed.stateSnapshots)
      ) {
        return parsed as CacClipboardPayload;
      }
    }
  } catch {
    // Ignore parse errors.
  }
  return null;
}

/**
 * Pastes copied CAC layers into `targetProject`, generating fresh unique IDs and matching
 * states deterministically:
 * 1) Base snapshot maps to target Base state;
 * 2) Same state ID;
 * 3) Case-insensitive trimmed state name match.
 * Unmatched source states are omitted cleanly without leaving broken references.
 */
export function pasteClipboardIntoProject(
  targetProject: ComponentProject,
  payload: CacClipboardPayload,
  createId: (prefix: string) => string,
  options: { displacement?: DuplicationDisplacement; targetParentId?: string } = {},
): {
  project: ComponentProject;
  pastedIds: string[];
  unmatchedSourceStateCount: number;
} {
  const displacement = options.displacement ?? DEFAULT_DUPLICATION_DISPLACEMENT;
  const srcLayers = normalizeHierarchy(payload.layers);
  const srcMap = getLayerMap(srcLayers);
  const rootIds = payload.rootIds.filter(id => srcMap.has(id));
  if (rootIds.length === 0) {
    return { project: targetProject, pastedIds: [], unmatchedSourceStateCount: 0 };
  }

  const allSrcIds = expandIdsWithDescendants(srcLayers, rootIds);
  const idMap = new Map<string, string>();
  for (const oldId of allSrcIds) {
    const l = srcMap.get(oldId)!;
    const prefix = l.kind === 'group' ? 'group' : l.kind === 'icon' ? 'svg' : 'shape';
    idMap.set(oldId, createId(prefix));
  }

  const rootSet = new Set(rootIds);
  const targetParentId = options.targetParentId;
  const geometryRekeyers: GeometryRekeyers = new Map();
  for (const [oldId, newId] of idMap) {
    if (srcMap.get(oldId)?.kind === 'path') geometryRekeyers.set(oldId, createVectorGeometryRekeyer(newId));
  }
  const pastedLayers: LayerBase[] = allSrcIds.map(oldId => {
    const src = deepCloneValue(srcMap.get(oldId)!);
    if (src.kind === 'text') {
      src.text = normalizeNativeText(src.text);
      src.runs = normalizeNativeTextRuns(src.text, src.runs);
    }
    const newId = idMap.get(oldId)!;
    const mappedParent = rootSet.has(oldId)
      ? targetParentId
      : src.parentId
        ? idMap.get(src.parentId)
        : undefined;
    return {
      ...src,
      id: newId,
      ...(src.kind === 'path' ? { geometry: geometryRekeyers.get(oldId)!(src.geometry) } : {}),
      ...(mappedParent ? { parentId: mappedParent } : { parentId: undefined }),
      ...(src.kind === 'group'
        ? {
            childrenIds: (src.childrenIds ?? [])
              .map(cid => idMap.get(cid))
              .filter((cid): cid is string => Boolean(cid)),
          }
        : {}),
    };
  });

  const existingLayers = normalizeHierarchy(targetProject.layers);
  const pastedTopIds = rootIds.map(id => idMap.get(id)!);
  let nextLayers = [...existingLayers, ...pastedLayers];
  if (targetParentId) {
    nextLayers = nextLayers.map(l =>
      l.id === targetParentId && l.kind === 'group'
        ? { ...l, childrenIds: [...(l.childrenIds ?? []), ...pastedTopIds] }
        : l,
    );
  }
  nextLayers = normalizeHierarchy(nextLayers);

  const matchedSnapshotIndices = new Set<number>();
  const baseSnapshot =
    payload.stateSnapshots.find(s => s.isBase) ?? payload.stateSnapshots[0];

  const findMatchingSnapshot = (targetState: ComponentState): CacClipboardStateSnapshot | undefined => {
    if (targetState.isBase && baseSnapshot) {
      const i = payload.stateSnapshots.indexOf(baseSnapshot);
      if (i >= 0) matchedSnapshotIndices.add(i);
      return baseSnapshot;
    }
    const byIdIdx = payload.stateSnapshots.findIndex(s => s.stateId === targetState.id);
    if (byIdIdx >= 0) {
      matchedSnapshotIndices.add(byIdIdx);
      return payload.stateSnapshots[byIdIdx];
    }
    const targetName = targetState.name.trim().toLowerCase();
    const byNameIdx = payload.stateSnapshots.findIndex(
      s => !s.isBase && s.stateName.trim().toLowerCase() === targetName,
    );
    if (byNameIdx >= 0) {
      matchedSnapshotIndices.add(byNameIdx);
      return payload.stateSnapshots[byNameIdx];
    }
    return undefined;
  };

  const nextStates: ComponentState[] = targetProject.states.map(st => {
    const snap = findMatchingSnapshot(st);
    if (!snap) return st;
    const nextLayerMap: Record<string, Partial<LayerProps>> = { ...st.layers };
    for (const oldId of allSrcIds) {
      const newId = idMap.get(oldId)!;
      const srcProps = snap.layerProps[oldId];
      if (!srcProps && !(st.isBase && rootSet.has(oldId))) continue;
      if (rootSet.has(oldId)) {
        nextLayerMap[newId] = shiftRootOverrideCoords(
          srcProps ?? {},
          displacement.dx,
          displacement.dy,
          Boolean(st.isBase),
        );
      } else if (srcProps) {
        nextLayerMap[newId] = deepCloneValue(srcProps);
      }
      rekeyLayerProps(nextLayerMap[newId], geometryRekeyers.get(oldId));
    }
    return { ...st, layers: nextLayerMap };
  });

  const unmatchedSourceStateCount = Math.max(
    0,
    payload.stateSnapshots.length - matchedSnapshotIndices.size,
  );

  return {
    project: {
      ...targetProject,
      schemaVersion: targetProject.schemaVersion === 3 ? 3 : 2,
      layers: nextLayers,
      states: nextStates,
    },
    pastedIds: pastedTopIds,
    unmatchedSourceStateCount,
  };
}
