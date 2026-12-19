import { validEffects } from './effectModel';
import { normalizeNativeTextAnimation } from './nativeTextAnimation';
import { normalizeNativeText, normalizeNativeTypography } from './nativeTextModel';
import { normalizeNativeTextRuns, normalizeTextAxes } from './nativeTextRuns';
import { normalizeNativeTextFont } from './googleFonts';
import { createInitialProject } from './defaults';
import { normalizeHierarchy } from './hierarchy';
import { normalizeVectorGeometry } from './vectorPath';
import { migrateGraph } from './interactionGraph';
import { isShapeType } from './shapes';
import { ensureGraphicPaintSlots, seedLayerPropsFromSvg } from './svgPaint';
import { isImportedSvgGraphic, type ComponentProject } from './types';
import { parseHexInput } from '../personalization/colorMath';
import { resolveMotionEngine } from './engines';

const SAVED_COMPONENTS_KEY = 'cac.saved-components.v1';
const ACTIVE_COMPONENT_KEY = 'cac.active-component-id.v1';

export type SaveStatus = 'saving' | 'saved' | 'unsaved' | 'error';

export type SavedComponentEntry = {
  id: string;
  updatedAt: number;
  exportedAt?: number;
  lastExportFormat?: 'tsx' | 'jsx';
  stateIndex?: number;
  project: ComponentProject;
};

export function createComponentId(): string {
  return `comp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeProject(raw: unknown): ComponentProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<ComponentProject>;
  if (!Array.isArray(candidate.layers) || !Array.isArray(candidate.states) || candidate.states.length === 0) {
    return null;
  }
  if (candidate.states.some(st => !st || typeof st !== 'object')) return null;
  const explicitBase = candidate.schemaVersion === 3 && candidate.states.some(st => st.isBase);
  const normalizedStates = candidate.states.map((st, idx) => ({
    ...st,
    isBase: Boolean(st.isBase) || (!explicitBase && idx === 0),
    root: st.root && typeof st.root === 'object' ? { ...st.root } : {},
    layers: st.layers && typeof st.layers === 'object' ? { ...st.layers } : {},
  }));
  const states = normalizedStates;
  for (const state of states) {
    for (const props of Object.values(state.layers)) {
      if (props?.effects !== undefined && !validEffects(props.effects)) return null;
    }
  }
  const rawLayers = candidate.layers
    .filter(layer => layer && typeof layer === 'object' && typeof layer.id === 'string')
    .map(layer => {
      if (layer.kind === 'group') {
        return {
          ...layer,
          kind: 'group' as const,
          childrenIds: Array.isArray(layer.childrenIds)
            ? layer.childrenIds.filter((cid): cid is string => typeof cid === 'string')
            : [],
        };
      }
      if (layer.kind === 'shape') {
        return {
          ...layer,
          shapeType: isShapeType(layer.shapeType) ? layer.shapeType : ('rectangle' as const),
        };
      }
      if (layer.kind === 'path') {
        return { ...layer, geometry: normalizeVectorGeometry(layer.geometry) };
      }
      if (layer.kind === 'text') {
        const text = normalizeNativeText(layer.text);
        return { ...layer, text, font: normalizeNativeTextFont(layer.font), runs: normalizeNativeTextRuns(text, layer.runs),
          typography: layer.typography ? normalizeNativeTypography(layer.typography) : undefined,
          animation: layer.animation ? normalizeNativeTextAnimation(layer.animation) : undefined };
      }
      if (layer.kind === 'icon' && layer.graphic) {
        const imported = isImportedSvgGraphic(layer.graphic);
        const paintSlots = layer.graphic.nodes?.length
          ? ensureGraphicPaintSlots(layer.graphic)
          : layer.graphic.paintSlots;
        return {
          ...layer,
          graphic: {
            ...layer.graphic,
            sourceKind: layer.graphic.sourceKind ?? (imported ? 'svg' : 'symbol'),
            ...(paintSlots ? { paintSlots } : {}),
          },
        };
      }
      return layer;
    });
  const layers = normalizeHierarchy(rawLayers);
  for (const state of states) {
    for (const layer of layers) {
      const props = state.layers[layer.id];
      if (layer.kind === 'text' && props && (props.textRuns || props.textFont !== undefined || props.textAxes)) {
        state.layers[layer.id] = { ...props,
          textRuns: normalizeNativeTextRuns(layer.text, props.textRuns),
          textFont: props.textFont === null ? null : normalizeNativeTextFont(props.textFont),
          textAxes: normalizeTextAxes(props.textAxes),
        };
      }
      if (layer.kind !== 'path') continue;
      if (!props?.pathGeometry) continue;
      const geometry = normalizeVectorGeometry(props.pathGeometry);
      state.layers[layer.id] = { ...props, pathGeometry: geometry.subpaths.length ? geometry : undefined };
    }
  }

  // Backfill v1 SVG layer paint seeds non-destructively when svgEditMode / paint unions are absent.
  const baseState = states.find(state => state.isBase);
  if (baseState) {
    for (const layer of layers) {
      if (layer.kind !== 'icon' || !layer.graphic) continue;
      const existing = baseState.layers[layer.id] ?? {};
      const imported = isImportedSvgGraphic(layer.graphic);
      if (imported && existing.svgEditMode === undefined) {
        const seeded = seedLayerPropsFromSvg(
          layer.graphic,
          existing.width ?? 68,
          existing.height ?? 68,
        );
        const preserve = layer.graphic.preserveColors !== false;
        const looksLikeOldIconDefault =
          existing.fill === '#df5936' && (existing.strokeWidth ?? 0) === 0;
        baseState.layers[layer.id] = preserve || looksLikeOldIconDefault
          ? {
              ...seeded,
              ...existing,
              fill: seeded.fill ?? existing.fill,
              fillOpacity: seeded.fillOpacity ?? existing.fillOpacity,
              fillPaint: seeded.fillPaint,
              stroke: seeded.stroke ?? existing.stroke,
              strokeOpacity: seeded.strokeOpacity ?? existing.strokeOpacity,
              strokePaint: seeded.strokePaint,
              strokeWidth: seeded.strokeWidth ?? existing.strokeWidth,
              strokeLinecap: seeded.strokeLinecap,
              strokeLinejoin: seeded.strokeLinejoin,
              svgEditMode: preserve ? 'preserve' : 'override',
            }
          : {
              ...existing,
              fillPaint: existing.fillPaint ?? {
                kind: 'solid',
                color: existing.fill ?? '#22231e',
                opacity: existing.fillOpacity ?? 1,
              },
              strokePaint: existing.strokePaint ?? (
                (existing.strokeWidth ?? 0) > 0
                  ? {
                      kind: 'solid',
                      color: existing.stroke ?? '#22231e',
                      opacity: existing.strokeOpacity ?? 1,
                    }
                  : { kind: 'none' }
              ),
              svgEditMode: preserve ? 'preserve' : 'override',
            };
      }
    }
  }
  const boardBackground = typeof candidate.boardBackground === 'string'
    ? parseHexInput(candidate.boardBackground)
    : null;
  try {
    return migrateGraph({
      schemaVersion: candidate.schemaVersion,
      interactionGraph: candidate.interactionGraph,
      ...(boardBackground ? { boardBackground } : {}),
      fileName: typeof candidate.fileName === 'string' && candidate.fileName.trim() ? candidate.fileName : 'Untitled',
      motionEngine: resolveMotionEngine(candidate.motionEngine),
      layers,
      states,
    });
  } catch {
    return null;
  }
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function readSavedCollection(): { items: unknown[]; entries: SavedComponentEntry[] } | null {
  try {
    const raw = window.localStorage.getItem(SAVED_COMPONENTS_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const list: SavedComponentEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
      let project: ComponentProject | null;
      try {
        project = normalizeProject(item.project);
      } catch {
        continue;
      }
      if (!project) continue;
      list.push({
        id: item.id,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        exportedAt: typeof item.exportedAt === 'number' ? item.exportedAt : undefined,
        lastExportFormat:
          item.lastExportFormat === 'tsx' || item.lastExportFormat === 'jsx'
            ? item.lastExportFormat
            : undefined,
        stateIndex: Number.isInteger(item.stateIndex) ? Math.max(0, item.stateIndex) : 0,
        project,
      });
    }
    return { items: parsed, entries: list.sort((a, b) => b.updatedAt - a.updatedAt) };
  } catch {
    return null;
  }
}

export function loadSavedComponents(): SavedComponentEntry[] {
  return readSavedCollection()?.entries ?? [];
}

function isStoredEntry(item: unknown, id: string) {
  return Boolean(item && typeof item === 'object' && 'id' in item && item.id === id);
}

/** Re-read on open so a stale sidebar row cannot open an unavailable project. */
export function loadSavedComponent(id: string): SavedComponentEntry | undefined {
  return loadSavedComponents().find(item => item.id === id);
}

export function hasProjectProgress(project: ComponentProject): boolean {
  if (project.boardBackground || resolveMotionEngine(project.motionEngine) !== 'framer-motion') return true;
  if (project.layers.length > 0 || project.states.length > 1) return true;
  if ((project.fileName || 'Untitled').trim() !== 'Untitled') return true;
  const base = project.states[0];
  if (!base) return false;
  if (project.interactionGraph?.connections.length || (base.interactions?.length ?? 0) > 0) return true;
  return (
    (base.root.x ?? 0) !== 0 ||
    (base.root.y ?? 0) !== 0 ||
    (base.root.rotation ?? 0) !== 0 ||
    (base.root.scale ?? 1) !== 1
  );
}

export function loadInitialWorkspace(): {
  activeId: string;
  project: ComponentProject;
  stateIndex: number;
  saved: SavedComponentEntry[];
  saveStatus: Exclude<SaveStatus, 'saving'>;
} {
  const collection = readSavedCollection();
  const saved = collection?.entries ?? [];
  const storedActiveId = readStorage(ACTIVE_COMPONENT_KEY);
  const matched = storedActiveId ? saved.find(item => item.id === storedActiveId) : undefined;
  if (matched) {
    const safeIdx = Math.min(matched.stateIndex ?? 0, matched.project.states.length - 1);
    return {
      activeId: matched.id,
      project: matched.project,
      stateIndex: Math.max(0, safeIdx),
      saved,
      saveStatus: 'saved',
    };
  }
  const freshId = storedActiveId && collection && !collection.items.some(item => isStoredEntry(item, storedActiveId))
    ? storedActiveId : createComponentId();
  const activeOk = collection !== null && setActiveComponentId(freshId);
  return {
    activeId: freshId,
    project: migrateGraph(createInitialProject()),
    stateIndex: 0,
    saved,
    saveStatus: activeOk ? 'unsaved' : 'error',
  };
}

export function persistActiveComponent(
  activeId: string,
  project: ComponentProject,
  stateIndex: number,
  options: { forceSave?: boolean; exportedFormat?: 'tsx' | 'jsx' } = {},
): { entries: SavedComponentEntry[]; status: Exclude<SaveStatus, 'saving'> } {
  const collection = readSavedCollection();
  if (!collection) return { entries: [], status: 'error' };
  const { entries: existing, items } = collection;
  const prev = existing.find(item => item.id === activeId);
  if (!prev && items.some(item => isStoredEntry(item, activeId))) return { entries: existing, status: 'error' };
  try {
    project = migrateGraph(project);
  } catch {
    return { entries: existing, status: 'error' };
  }
  if (!prev && !options.forceSave && !hasProjectProgress(project)) {
    return { entries: existing, status: setActiveComponentId(activeId) ? 'unsaved' : 'error' };
  }

  const now = Date.now();
  const nextEntry: SavedComponentEntry = {
    id: activeId,
    updatedAt: now,
    exportedAt: options.exportedFormat ? now : prev?.exportedAt,
    lastExportFormat: options.exportedFormat ?? prev?.lastExportFormat,
    stateIndex,
    project,
  };

  if (!writeStorage(SAVED_COMPONENTS_KEY, JSON.stringify([nextEntry, ...items.filter(item => !isStoredEntry(item, activeId))]))) {
    return { entries: existing, status: 'error' };
  }
  const nextList = [nextEntry, ...existing.filter(item => item.id !== activeId)];
  return { entries: nextList, status: setActiveComponentId(activeId) ? 'saved' : 'error' };
}

export function setActiveComponentId(id: string): boolean {
  return writeStorage(ACTIVE_COMPONENT_KEY, id);
}

export function deleteSavedComponentEntry(id: string, nextActiveId?: string): SavedComponentEntry[] | null {
  const collection = readSavedCollection();
  if (!collection?.entries.some(item => item.id === id)) return null;
  if (nextActiveId && !setActiveComponentId(nextActiveId)) return null;
  if (!writeStorage(SAVED_COMPONENTS_KEY, JSON.stringify(collection.items.filter(item => !isStoredEntry(item, id))))) {
    if (nextActiveId) setActiveComponentId(id);
    return null;
  }
  return collection.entries.filter(item => item.id !== id);
}

export function cloneComponentProject(project: ComponentProject): ComponentProject {
  return JSON.parse(JSON.stringify(project)) as ComponentProject;
}

export type TemplateOpenResult = {
  activeId: string;
  project: ComponentProject;
  saved: SavedComponentEntry[];
  status: Exclude<SaveStatus, 'saving'>;
  previousActiveId?: string;
  previousHasProgress: boolean;
  previousTitle?: string;
};

/**
 * Creates a fresh saved project entry from a library template without mutating the source
 * template or silently overwriting existing saved user projects.
 */
export function openProjectFromTemplate(templateProject: ComponentProject): TemplateOpenResult {
  const current = loadInitialWorkspace();
  const previousHasProgress = hasProjectProgress(current.project);
  let saved = current.saved;
  let preserveOk = true;

  if (previousHasProgress && !saved.some(item => item.id === current.activeId)) {
    const preserved = persistActiveComponent(
      current.activeId,
      current.project,
      current.stateIndex,
      { forceSave: true },
    );
    saved = preserved.entries;
    preserveOk = preserved.status === 'saved';
  }

  const newId = createComponentId();
  const cloned = migrateGraph(cloneComponentProject(templateProject));
  const created = persistActiveComponent(newId, cloned, 0, { forceSave: true });
  const overallStatus: Exclude<SaveStatus, 'saving'> =
    preserveOk && created.status === 'saved' ? 'saved' : 'error';

  return {
    activeId: newId,
    project: cloned,
    saved: created.entries,
    status: overallStatus,
    previousActiveId: current.activeId,
    previousHasProgress,
    previousTitle: current.project.fileName,
  };
}

export function duplicateSavedComponentEntry(id: string): {
  saved: SavedComponentEntry[];
  created?: SavedComponentEntry;
} {
  const collection = readSavedCollection();
  if (!collection) return { saved: [] };
  const list = collection.entries;
  const source = list.find(item => item.id === id);
  if (!source) return { saved: list };
  const clonedProject: ComponentProject = cloneComponentProject(source.project);
  clonedProject.fileName = `${source.project.fileName || 'Untitled'} Copy`;
  const created: SavedComponentEntry = {
    id: createComponentId(),
    updatedAt: Date.now(),
    stateIndex: 0,
    project: clonedProject,
  };
  if (!writeStorage(SAVED_COMPONENTS_KEY, JSON.stringify([created, ...collection.items]))) return { saved: list };
  return { saved: [created, ...list], created };
}
