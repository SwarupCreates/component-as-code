import { useWorkspaceEntrance } from './interfaceEntrance';
import { prepareTextFaces } from './playground/authoredFontFace';
import { MaterialLoadingIndicator } from './components/MaterialProgress';
import { MAJOR_LOADING_MS, useOperation } from './components/useOperation';
import { PrototypeWorkspace, type GraphView } from './playground/PrototypeWorkspace';
import { duplicateVariant, newInteraction, addConnection, moveVariant, setStartingVariant, deleteVariant, migrateGraph, projectInteractions, replaceOutgoing } from './playground/interactionGraph';
import { calculateLayoutUpdates, type LayoutAction, type LayoutReference } from './playground/layoutActions';
import type { PaintChannel } from './playground/nativePaint';
import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceSaveStatus } from './playground/WorkspaceSaveStatus';
import { PrecisionScrubContext } from './components/PrecisionInput';
import { AnimatedSegmentedControl } from './components/AnimatedSegmentedControl';
import { CanvasStage } from './playground/CanvasStage';
import { materializeSvg, type SvgConversionSummary } from './playground/materializeSvg';
import {
  isEditableEventTarget,
  isOpenDropdownInDom,
  matchEditorCommand,
  type EditorToolId,
} from './playground/commands';
import { createIconDefaults, createInitialProject, DEFAULT_BOARD_BACKGROUND } from './playground/defaults';
import {
  buildClipboardPayload,
  DEFAULT_DUPLICATION_DISPLACEMENT,
  duplicateSelectionInProject,
  pasteClipboardIntoProject,
  readCacClipboard,
  saveInternalClipboard,
  type DuplicationDisplacement,
} from './playground/duplication';
import { Icon } from './components/Icon';
import { EditorToolbar } from './playground/EditorToolbar';
import { ProjectEngineDialog } from './playground/ProjectEngineDialog';
import { resolveMotionEngine } from './playground/engines';
import {
  expandIdsWithDescendants,
  getLayerMap,
  getRootLayers,
  getTopmostSelectedIds,
  groupLayers,
  normalizeHierarchy,
  reorderSiblingLayers,
  reparentLayer,
  ungroupLayers,
} from './playground/hierarchy';
import {
  cloneHistoryProject,
  createEmptyHistory,
  pushHistoryEntry,
  redoHistoryStep,
  undoHistoryStep,
  type HistorySnapshot,
  type HistoryStack,
} from './playground/history';
import { IconsModal } from './playground/IconsModal';
import { LayerPanel } from './playground/LayerPanel';
import { MyFiles } from './playground/MyFiles';
import { PropertiesPanel, type InspectorTab } from './playground/PropertiesPanel';
import { pruneSelection, selectAllEditableLayers } from './playground/selection';
import { ShapeModal } from './playground/ShapeModal';
import { closedArtworkPaint, getShapeDefinition, resolveShapeType } from './playground/shapes';
import {
  createComponentId,
  deleteSavedComponentEntry,
  duplicateSavedComponentEntry,
  hasProjectProgress,
  loadInitialWorkspace,
  loadSavedComponent,
  loadSavedComponents,
  persistActiveComponent,
  setActiveComponentId,
  type SaveStatus,
  type SavedComponentEntry,
} from './playground/storage';
import { ensureGraphicPaintSlots, seedLayerPropsFromSvg } from './playground/svgPaint';
import { SvgImportModal } from './playground/SvgImportModal';
import { DEFAULT_NATIVE_TYPOGRAPHY, normalizeNativeText, normalizeNativeTypography, resolveTextFill, type TextPlacement } from './playground/nativeTextModel';
import type { RichTextDraft } from './playground/NativeRichTextEditor';
import { patchNativeTextRange, snapNativeTextRange, summarizeNativeTextRange, type NativeTextRangeInspector } from './playground/nativeTextRuns';
import { useNativeTextLayout } from './playground/NativeTextLayout';
import { editSharedText, rebaseStateTextRuns, resolveStateText, typographyStatePatch, type TextEditStep } from './playground/stateTypography';
import { normalizeNativeTextFont } from './playground/googleFonts';
import { normalizeNativeTextAnimation } from './playground/nativeTextAnimation';
import { getWorldBoundingBox } from './playground/transforms';
import { useStateInteractionMachine } from './playground/useStateMachine';
import type { PenContinuation, PenDraftActions } from './playground/usePenDraft';
import type { PointEditSelection } from './playground/useVectorPointEditor';
import { frameSubpath, getOpenEndpoint, isValidSubpath } from './playground/vectorPath';
import {
  computeFitViewport,
  INITIAL_VIEWPORT,
  zoomViewportAtCenter,
  type ViewportState,
} from './playground/viewport';
import {
  getBaseState,
  getSelectedLayerIds,
  resolveLayerProps,
  singleLayerSelection,
  validateStateName,
  type ComponentProject,
  type LayerBase,
  type LayerProps,
  type MotionEngine,
  type NativeTextAnimation,
  type NativeTextFont,
  type NativeTextTypography,
  type NativeTextRun,
  type NativeTextRangeStyle,
  type RootProps,
  type Selection,
  type ShapeType,
  type StateInteraction,
  type StateNameValidation,
  type SvgEditMode,
  type SvgGraphic,
  type SvgPaintOverride,
  type VectorPaint,
  type VectorGeometry,
  type VectorSubpath,
} from './playground/types';

function formatSymbolLabel(name: string): string {
  const spaced = name.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every(id => setB.has(id));
}

const ExportModal = lazy(() => import('./playground/ExportModal').then(module => ({ default: module.ExportModal })));

export type PlaygroundHandoff = {
  id: string;
  project: ComponentProject;
  status: SaveStatus;
  previousTitle?: string;
  previousPreserved?: boolean;
};

export default function Playground({
  starting = false,
  initialHandoff,
  onConsumeHandoff,
  onFallbackDraftChange,
  prepareReloadRef,
}: {
  starting?: boolean;
  initialHandoff?: PlaygroundHandoff | null;
  onConsumeHandoff?: () => void;
  onFallbackDraftChange?: (draft: { id: string; project: ComponentProject; hasProgress: boolean } | null) => void;
  prepareReloadRef?: { current: (() => string | undefined) | null };
} = {}) {
  const [initialWorkspace] = useState(() => {
    const base = loadInitialWorkspace();
    if (initialHandoff && initialHandoff.id !== base.activeId) {
      return {
        activeId: initialHandoff.id,
        project: initialHandoff.project,
        stateIndex: 0,
        saved: base.saved,
        saveStatus: initialHandoff.status,
      };
    }
    return base;
  });
  const [handoffNotice, setHandoffNotice] = useState<string | null>(() => {
    if (!initialHandoff) return null;
    if (initialHandoff.previousPreserved && initialHandoff.previousTitle) {
      return `Opened ${initialHandoff.project.fileName} template · "${initialHandoff.previousTitle}" kept in My Files`;
    }
    return `Opened ${initialHandoff.project.fileName} template as a new editable project`;
  });
  const [activeId, setActiveId] = useState(initialWorkspace.activeId);
  const [savedEntries, setSavedEntries] = useState<SavedComponentEntry[]>(initialWorkspace.saved);
  const [authoredProject, setProject] = useState<ComponentProject>(initialWorkspace.project);
  const [stateIndex, setStateIndex] = useState(initialWorkspace.stateIndex);
  const [selection, setSelection] = useState<Selection>(() => {
    const firstRoot = getRootLayers(initialWorkspace.project.layers)[0];
    return firstRoot ? singleLayerSelection(firstRoot.id) : { type: 'root' };
  });
  const [enteredGroupId, setEnteredGroupId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryStack>(() => createEmptyHistory());
  const [activeTool, setActiveTool] = useState<EditorToolId>('select');
  const [textEdit, setTextEdit] = useState<{ layerId: string; projectId: string; stateId: string } | null>(null);
  const textEditLayerId = textEdit?.projectId === activeId && textEdit.stateId === authoredProject.states[stateIndex]?.id
    ? textEdit.layerId : null;
  const [richDraft, setRichDraft] = useState<(RichTextDraft & { id: string }) | null>(null);
  const richDraftRef = useRef<typeof richDraft>(null);
  const penDraftRef = useRef<PenDraftActions | null>(null);
  const [penContinuation, setPenContinuation] = useState<PenContinuation | null>(null);
  const [pointEdit, setPointEdit] = useState<PointEditSelection | null>(null);
  const [pendingShapeType, setPendingShapeType] = useState<ShapeType | null>(null);
  const [spacePanning, setSpacePanning] = useState(false);
  const [viewport, setViewport] = useState<ViewportState>(INITIAL_VIEWPORT);

  const [gradientTarget, setGradientTarget] = useState<{ projectId: string; stateId: string; layerId: string; channel: PaintChannel } | null>(null);
  const gradientChannel = gradientTarget &&
    gradientTarget.projectId === activeId && gradientTarget.stateId === authoredProject.states[stateIndex]?.id &&
    selection.type === 'layers' && selection.ids.length === 1 && selection.ids[0] === gradientTarget.layerId
    ? gradientTarget.channel : null;
  const graphCamera = useRef<GraphView | null>(null);
  const [edge, setEdge] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('design');
  const [preview, setPreview] = useState(false);
  const opening = useOperation();
  const conversion = useOperation(true);
  const [openingId, setOpeningId] = useState<string>();
  const template = useOperation();
  const [engineDialog, setEngineDialog] = useState<'new' | 'change' | null>(null);
  // A rich-text scrub may first publish pending text as its own history entry.
  const scrubDocument = textEditLayerId ? null : authoredProject;
  const scrubScope = useMemo(() => ({}),
    [activeId, scrubDocument, textEditLayerId, stateIndex, selection, pointEdit, inspectorTab, preview, engineDialog]);
  const [scrubPreview, setScrubPreview] = useState<{ scope: object; project: ComponentProject } | null>(null);
  const displayProject = scrubPreview?.scope === scrubScope ? scrubPreview.project : authoredProject;
  const textLayout = useNativeTextLayout(displayProject);
  const project = useMemo(() => ({ ...displayProject, states: projectInteractions({ ...displayProject, states: textLayout.states }) }), [displayProject, textLayout.states]);
  const entrance = useWorkspaceEntrance(!starting && !template.busy && !initialHandoff, activeId,
    project.layers.some(layer => layer.visible !== false), async () => {
      await Promise.all(project.layers.flatMap(layer => {
        if (layer.kind !== 'text' || layer.visible === false) return [];
        const text = resolveStateText(layer, project.states, stateIndex);
        return [prepareTextFaces(text.font, text.text), ...(text.runs ?? []).map(run =>
          run.style.font && prepareTextFaces(run.style.font, text.text.slice(run.start, run.end)))];
      }));
    });
  const layoutProjectRef = useRef(project);
  layoutProjectRef.current = project;
  const boardBackground = project.boardBackground ?? DEFAULT_BOARD_BACKGROUND;
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialWorkspace.project.fileName);
  const [iconsModal, setIconsModal] = useState<
    { open: false } | { open: true; mode: 'add' } | { open: true; mode: 'replace'; layerId: string }
  >({ open: false });
  const [shapeModalOpen, setShapeModalOpen] = useState(false);
  const [lastShapeType, setLastShapeType] = useState<ShapeType>('rectangle');
  const [svgModalOpen, setSvgModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [myFilesOpen, setMyFilesOpen] = useState(false);
  const myFilesRef = useRef<HTMLElement>(null);
  const fileNameButton = useRef<HTMLButtonElement>(null);
  const restoreFileNameFocus = useRef(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(initialWorkspace.saveStatus);
  const [saveReceipt, setSaveReceipt] = useState(0);
  const [enteringLayerIds, setEnteringLayerIds] = useState<string[]>([]);

  const idCounter = useRef(1);
  const activeIdRef = useRef(activeId);
  const persistedRef = useRef<{ activeId: string; project: ComponentProject; stateIndex: number } | null>(
    initialWorkspace.saveStatus === 'error' ? null : { activeId, project: authoredProject, stateIndex },
  );
  const [savingSnapshot, setSavingSnapshot] = useState<typeof persistedRef.current>(null);

  const projectRef = useRef(authoredProject);
  projectRef.current = authoredProject;
  const scrubScopeRef = useRef(scrubScope);
  scrubScopeRef.current = scrubScope;
  const precisionSessionRef = useRef<{ scope: object; base: ComponentProject; draft: ComponentProject } | null>(null);
  const precisionPreviewingRef = useRef(false);
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const stateIndexRef = useRef(stateIndex);
  stateIndexRef.current = stateIndex;
  const historyRef = useRef(history);
  historyRef.current = history;
  const gestureSnapshotRef = useRef<HistorySnapshot | null>(null);
  const duplicationMemoryRef = useRef<{
    lastDuplicatedIds: string[];
    displacement: DuplicationDisplacement;
  } | null>(null);
  const artboardMeasureRef = useRef<(() => DOMRect | null) | null>(null);

  const nextId = useCallback((prefix: string): string => {
    idCounter.current += 1;
    return `${prefix}-${Date.now().toString(36)}-${idCounter.current}`;
  }, []);

  const commitProjectChange = useCallback(
    (
      label: string,
      updater: (prev: ComponentProject, prevSel: Selection) => {
        project: ComponentProject;
        selection?: Selection;
      } | null,
    ) => {
      const scrub = precisionSessionRef.current;
      if (precisionPreviewingRef.current) {
        if (!scrub || scrub.scope !== scrubScopeRef.current || scrub.base !== projectRef.current) return false;
        const result = updater(scrub.draft, selectionRef.current);
        if (!result) return false;
        scrub.draft = result.project;
        setScrubPreview({ scope: scrub.scope, project: result.project });
        return true;
      }
      const currProj = projectRef.current;
      const currSel = selectionRef.current;
      const res = updater(currProj, currSel);
      if (!res) return false;
      const nextHistory = pushHistoryEntry(historyRef.current, currProj, currSel, label);
      historyRef.current = nextHistory;
      projectRef.current = res.project;
      if (res.selection !== undefined) {
        selectionRef.current = res.selection;
      }
      setHistory(nextHistory);
      setProject(res.project);
      if (res.selection !== undefined) {
        setSelection(res.selection);
      }
      return true;
    },
    [],
  );

  function beginPrecisionScrub(label: string) {
    if (precisionSessionRef.current) return;
    if (textEditLayerId) commitPendingRichText(textEditLayerId);
    const base = projectRef.current;
    const session = { scope: scrubScope, base, draft: base };
    const current = () => precisionSessionRef.current === session && scrubScopeRef.current === session.scope &&
      projectRef.current === base;
    precisionSessionRef.current = session;
    return {
      preview(edit: () => void) {
        if (!current()) return;
        precisionPreviewingRef.current = true;
        try { edit(); } finally { precisionPreviewingRef.current = false; }
      },
      finish(commit: boolean) {
        if (precisionSessionRef.current !== session) return;
        const valid = current();
        precisionSessionRef.current = null;
        setScrubPreview(null);
        if (commit && valid && session.draft !== base) {
          commitProjectChange(label, () => ({ project: session.draft }));
        }
      },
    };
  }

  const flushPendingSave = useCallback((exportedFormat?: 'tsx' | 'jsx', report = true) => {
    const snap = { activeId: activeIdRef.current, project: projectRef.current, stateIndex: stateIndexRef.current };
    const previous = persistedRef.current;
    if (!exportedFormat && previous?.activeId === snap.activeId &&
      previous.project === snap.project && previous.stateIndex === snap.stateIndex) return true;
    const result = persistActiveComponent(snap.activeId, snap.project, snap.stateIndex,
      exportedFormat ? { forceSave: true, exportedFormat } : undefined);
    if (result.status !== 'error') persistedRef.current = snap;
    if (report) {
      if (result.status !== 'error') setSavedEntries(result.entries);
      setSaveStatus(result.status);
      if (result.status === 'saved') setSaveReceipt(receipt => receipt + 1);
    }
    return result.status !== 'error';
  }, []);

  function reportWorkspaceProblem(message: string) {
    setHandoffNotice(message);
  }

  useEffect(() => {
    if (initialHandoff) {
      if (initialHandoff.status !== 'error') void template.run(() => undefined, () => {}, MAJOR_LOADING_MS);
      onConsumeHandoff?.();
    }
    const onUnload = () => { flushPendingSave(undefined, false); };
    const onVisibility = () => { if (document.hidden) onUnload(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      onUnload();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, []);

  useEffect(() => {
    if (saveStatus === 'error') {
      onFallbackDraftChange?.({
        id: activeId,
        project: authoredProject,
        hasProgress: hasProjectProgress(authoredProject),
      });
    } else {
      onFallbackDraftChange?.(null);
    }
  }, [activeId, authoredProject, saveStatus, onFallbackDraftChange]);

  useLayoutEffect(() => {
    const project = authoredProject;
    const previous = persistedRef.current;
    if (previous?.activeId === activeId && previous.project === project && previous.stateIndex === stateIndex) return;
    const isCurrent = () =>
      activeIdRef.current === activeId && projectRef.current === project && stateIndexRef.current === stateIndex;
    let writeFrame: number | undefined;
    const feedbackFrame = window.requestAnimationFrame(() => {
      if (!isCurrent()) return;
      setSavingSnapshot({ activeId, project, stateIndex });
      writeFrame = window.requestAnimationFrame(() => {
        if (isCurrent()) flushPendingSave();
      });
    });
    return () => {
      window.cancelAnimationFrame(feedbackFrame);
      if (writeFrame !== undefined) window.cancelAnimationFrame(writeFrame);
    };
  }, [activeId, authoredProject, stateIndex, flushPendingSave]);

  useLayoutEffect(() => {
    if (!editingTitle && restoreFileNameFocus.current) {
      restoreFileNameFocus.current = false;
      fileNameButton.current?.focus();
    }
  }, [editingTitle]);

  const motionEngine = resolveMotionEngine(project.motionEngine);
  const anyModalOpen =
    iconsModal.open || shapeModalOpen || svgModalOpen || exportModalOpen || Boolean(engineDialog);
  const machine = useStateInteractionMachine(project.states, {
    startingVariantId: project.interactionGraph?.startingVariantId,
    session: JSON.stringify([activeId,motionEngine]),
    enabled: preview && !anyModalOpen,
  });
  const previewStateIndex = machine.resolvedStateIndex;
  const liveState = machine.resolvedState;

  function commitFileName() {
    const trimmed = titleDraft.trim();
    const finalName = trimmed || 'Untitled';
    if (projectRef.current.fileName !== finalName) {
      projectRef.current = { ...projectRef.current, fileName: finalName };
      setProject(projectRef.current);
    }
    setTitleDraft(finalName);
    setEditingTitle(false);
  }

  function handleBeginGesture(label: string) {
    gestureSnapshotRef.current = {
      project: cloneHistoryProject(projectRef.current),
      selection:
        selectionRef.current.type === 'layers'
          ? { ...selectionRef.current, ids: [...selectionRef.current.ids] }
          : selectionRef.current,
      label,
    };
  }

  function handleEndGesture(committed: boolean) {
    const snap = gestureSnapshotRef.current;
    gestureSnapshotRef.current = null;
    if (committed && snap) {
      setHistory(h => pushHistoryEntry(h, snap.project, snap.selection, snap.label));
    }
  }

  function updateRoot<K extends keyof RootProps>(prop: K, value: RootProps[K]) {
    commitProjectChange('Update root transform', prev => ({
      project: {
        ...prev,
        states: prev.states.map((s, i) =>
          i === stateIndexRef.current ? { ...s, root: { ...s.root, [prop]: value } } : s,
        ),
      },
    }));
  }

  function moveRoot(patch: Partial<RootProps>) {
    setProject(prev => ({
      ...prev,
      states: prev.states.map((s, i) =>
        i === stateIndexRef.current ? { ...s, root: { ...s.root, ...patch } } : s,
      ),
    }));
  }

  function resetRoot<K extends keyof RootProps>(prop: K) {
    commitProjectChange('Reset root transform', prev => ({
      project: {
        ...prev,
        states: prev.states.map((s, i) => {
          if (i !== stateIndexRef.current || s.isBase) return s;
          const nextRoot = { ...s.root };
          delete nextRoot[prop];
          return { ...s, root: nextRoot };
        }),
      },
    }));
  }

  function updateLayerProp<K extends keyof LayerProps>(
    layerId: string,
    prop: K,
    value: LayerProps[K],
  ) {
    commitProjectChange('Update layer property', prev => ({
      project: {
        ...prev,
        states: prev.states.map((s, i) => {
          if (i !== stateIndexRef.current) return s;
          const prevLayer = s.layers[layerId] ?? {};
          return {
            ...s,
            layers: {
              ...s.layers,
              [layerId]: { ...prevLayer, [prop]: value },
            },
          };
        }),
      },
    }));
  }

  function patchLayerInteractive(layerId: string, patch: Partial<LayerProps>, sizing?: TextPlacement['sizing']) {
    setProject(prev => ({
      ...prev,
      layers: sizing ? prev.layers.map(layer => layer.id === layerId && layer.kind === 'text'
        ? { ...layer, typography: { ...normalizeNativeTypography(layer.typography), sizing } } : layer) : prev.layers,
      states: prev.states.map((s, i) => {
        if (i !== stateIndexRef.current) return s;
        const prevLayer = s.layers[layerId] ?? {};
        return {
          ...s,
          layers: {
            ...s.layers,
            [layerId]: { ...prevLayer, ...patch },
          },
        };
      }),
    }));
  }

  function batchMoveLayersInteractive(updates: Array<{ id: string; patch: Partial<LayerProps> }>) {
    if (updates.length === 0) return;
    setProject(prev => ({
      ...prev,
      states: prev.states.map((s, i) => {
        if (i !== stateIndexRef.current) return s;
        const nextLayers = { ...s.layers };
        for (const u of updates) {
          nextLayers[u.id] = { ...(nextLayers[u.id] ?? {}), ...u.patch };
        }
        return { ...s, layers: nextLayers };
      }),
    }));
  }

  function applyLayoutAction(action: LayoutAction, reference: LayoutReference, label: string) {
    const current = layoutProjectRef.current;
    const activeState = stateIndexRef.current;
    const updates = calculateLayoutUpdates(current.layers, current.states, activeState,
      getSelectedLayerIds(selectionRef.current), action, reference);
    if (!updates) return false;
    if (updates.length) commitProjectChange(label, prev => ({
      project: {
        ...prev,
        states: prev.states.map((state, index) => {
          if (index !== activeState) return state;
          const nextLayers = { ...state.layers };
          for (const { id, patch } of updates) nextLayers[id] = { ...nextLayers[id], ...patch };
          return { ...state, layers: nextLayers };
        }),
      },
    }));
    return true;
  }

  function batchPatchLayersCommitted(layerIds: string[], patch: Partial<LayerProps> | ((props: LayerProps, index: number) => Partial<LayerProps>)) {
    if (layerIds.length === 0) return;
    commitProjectChange('Edit selected layers', prev => ({
      project: {
        ...prev,
        states: prev.states.map((s, i) => {
          if (i !== stateIndexRef.current) return s;
          const nextLayers = { ...s.layers };
          for (const [index,id] of layerIds.entries()) {
            const changes = typeof patch === 'function' ? patch(resolveLayerProps(prev.states,i,id), index) : patch;
            nextLayers[id] = { ...(nextLayers[id] ?? {}), ...changes };
          }
          return { ...s, layers: nextLayers };
        }),
      },
    }));
  }

  function resetLayerProp(layerId: string, prop: keyof LayerProps, ...additionalProps: (keyof LayerProps)[]) {
    commitProjectChange('Reset layer property', prev => ({
      project: {
        ...prev,
        states: prev.states.map((s, i) => {
          if (i !== stateIndexRef.current || s.isBase) return s;
          const prevLayer = s.layers[layerId];
          if (!prevLayer) return s;
          const nextLayer = { ...prevLayer };
          delete nextLayer[prop];
          for (const additionalProp of additionalProps) delete nextLayer[additionalProp];
          const nextLayers = { ...s.layers };
          if (Object.keys(nextLayer).length === 0) {
            delete nextLayers[layerId];
          } else {
            nextLayers[layerId] = nextLayer;
          }
          return { ...s, layers: nextLayers };
        }),
      },
    }));
  }

  function finishTextPlacement(placement: TextPlacement, content: string | null) {
    if (activeIdRef.current !== activeId || stateIndexRef.current !== stateIndex) return;
    setActiveTool('select');
    if (content === null || !content.trim()) return;
    const id = nextId('text');
    const value = normalizeNativeText(content);
    const { parentId, sizing, ...frame } = placement;
    if (parentId && !projectRef.current.layers.some(layer => layer.id === parentId && layer.kind === 'group')) return;
    const textLayer = { id, name: 'Text', kind: 'text' as const, text: value, visible: true,
      typography: { ...DEFAULT_NATIVE_TYPOGRAPHY, sizing },
      ...(parentId ? { parentId } : {}) };
    commitProjectChange('Add text', prev => ({
      project: {
        ...prev, schemaVersion: prev.schemaVersion ?? 2,
        layers: normalizeHierarchy([...prev.layers, textLayer]),
        states: prev.states.map(state => state.isBase ? { ...state, layers: { ...state.layers, [id]: {
          ...createIconDefaults(), ...frame,
        } } } : state),
      },
      selection: singleLayerSelection(id),
    }));
  }

  function editNativeText(id: string) {
    if (textEditLayerId === id) {
      document.querySelector<HTMLElement>('.artboard [contenteditable="plaintext-only"]')?.focus({ preventScroll: true });
      return;
    }
    richDraftRef.current = null;
    setRichDraft(null);
    setInspectorTab('design');
    setSelection(singleLayerSelection(id));
    setTextEdit({ layerId: id, projectId: activeId, stateId: authoredProject.states[stateIndex].id });
  }

  function receiveRichTextDraft(id: string, draft: RichTextDraft) {
    const next = { ...draft, id };
    richDraftRef.current = next;
    setRichDraft(current => current?.id === id && current.text === draft.text && current.runs === draft.runs && current.edits === draft.edits &&
      current.selection?.start === draft.selection?.start && current.selection?.end === draft.selection?.end ? current : next);
  }

  function commitPendingRichText(id: string) {
    const draft = richDraftRef.current;
    if (textEditLayerId !== id || draft?.id !== id) return;
    commitProjectChange('Edit text', previous => {
      const layer = previous.layers.find(item => item.id === id);
      if (layer?.kind !== 'text' || (layer.text === draft.text && !draft.edits.length)) return null;
      return { project: editSharedText(previous, layer, draft.text, draft.runs, draft.edits) };
    });
  }

  function changeTextRange(id: string, change: (style: NativeTextRangeStyle) => NativeTextRangeStyle) {
    const draft = richDraftRef.current;
    if (textEditLayerId !== id || draft?.id !== id || !draft.selection) return;
    const range = snapNativeTextRange(draft.text, draft.selection);
    if (!precisionPreviewingRef.current) commitPendingRichText(id);
    commitProjectChange('Format text range', previous => {
      const layer = previous.layers.find(item => item.id === id);
      if (layer?.kind !== 'text') return null;
      const active = previous.states[stateIndex];
      if (active && active.id !== getBaseState(previous.states).id) {
        const props = active.layers[id];
        const textRuns = patchNativeTextRange(draft.text, props?.textRuns, range.start, range.end, change);
        if (JSON.stringify(textRuns) === JSON.stringify(props?.textRuns)) return null;
        return { project: { ...previous, states: previous.states.map(state => state === active
          ? { ...state, layers: { ...state.layers, [id]: { ...props, textRuns } } } : state) } };
      }
      const baseRuns = layer.text === draft.text && precisionPreviewingRef.current ? layer.runs : draft.runs;
      const runs = patchNativeTextRange(draft.text, baseRuns, range.start, range.end, change);
      if (layer.text === draft.text && JSON.stringify(layer.runs) === JSON.stringify(runs)) return null;
      return { project: editSharedText(previous, layer, draft.text, runs, draft.edits) };
    });
  }

  const rangeLayer = project.layers.find(layer => layer.id === textEditLayerId);
  let rangeInspector: NativeTextRangeInspector | undefined;
  if (rangeLayer?.kind === 'text' && richDraft?.id === rangeLayer.id && richDraft.selection) {
    const draftLayer = { ...rangeLayer, text: richDraft.text, runs: richDraft.runs };
    const active = project.states[stateIndex];
    const secondary = active?.id !== getBaseState(project.states).id;
    const secondaryRuns = secondary ? rebaseStateTextRuns(rangeLayer.text, richDraft.text, active.layers[rangeLayer.id]?.textRuns, richDraft.edits) : undefined;
    const draftStates = secondary && secondaryRuns !== active.layers[rangeLayer.id]?.textRuns
      ? project.states.map(state => state === active ? { ...state, layers: { ...state.layers,
        [rangeLayer.id]: { ...state.layers[rangeLayer.id], textRuns: secondaryRuns } } } : state) : project.states;
    const resolved = resolveStateText(draftLayer, draftStates, stateIndex);
    const typography = normalizeNativeTypography(resolved.typography);
    const paint = resolveTextFill(resolveLayerProps(project.states, stateIndex, rangeLayer.id));
    const range = snapNativeTextRange(richDraft.text, richDraft.selection);
    rangeInspector = {
      ...summarizeNativeTextRange(richDraft.text, resolved.runs, range, {
        font: resolved.font, size: typography.size,
        tracking: { value: typography.letterSpacing, unit: typography.letterSpacingUnit ?? 'px' },
        fill: paint.color, fillOpacity: paint.opacity, underline: Boolean(typography.underline), strikethrough: Boolean(typography.strikethrough),
      }),
      ...(secondary ? {
        overridden: summarizeNativeTextRange(richDraft.text, secondaryRuns, range, {}).overridden,
        overriddenAxes: Object.assign({}, ...((secondaryRuns ?? []).filter(run =>
          run.start < range.end && run.end > range.start).map(run => run.style.axes ?? {}))),
      } : {}),
      onChange: patch => changeTextRange(rangeLayer.id, () =>
        secondary && Object.hasOwn(patch, 'font') ? { ...patch, axes: undefined } : patch),
      onAxisChange: (tag, value, verified) => changeTextRange(rangeLayer.id, style => {
        if (secondary) {
          const axes = { ...style.axes };
          if (value === undefined) delete axes[tag];
          else axes[tag] = value;
          return { axes };
        }
        const font = style.font ?? (secondary ? verified : resolved.font);
        if (!font) return {};
        const axes = { ...font.axes };
        const inherited = rangeLayer.font?.family === font.family && rangeLayer.font?.style === font.style &&
          rangeLayer.font?.localAsset?.id === font.localAsset?.id ? rangeLayer.font.axes?.[tag] : undefined;
        if (value === undefined && inherited === undefined) delete axes[tag];
        else if (value === undefined) axes[tag] = inherited;
        else axes[tag] = value;
        return { font: { ...font, metadata: verified.metadata, axes } };
      }),
    };
  }

  function setNativeTextFont(id: string, font?: NativeTextFont) {
    const validated = normalizeNativeTextFont(font);
    commitProjectChange('Change text font', prev => {
      const layer = prev.layers.find(item => item.id === id);
      if (layer?.kind !== 'text') return null;
      const active = prev.states[stateIndex];
      if (active && active.id !== getBaseState(prev.states).id) {
        const props = active.layers[id];
        const inherited = props?.textFont === undefined ? layer.font : props.textFont;
        const reset = JSON.stringify(layer.font) === JSON.stringify(validated);
        const sameVariant = inherited && validated && inherited.family === validated.family &&
          inherited.style === validated.style && inherited.weight === validated.weight && inherited.localAsset?.id === validated.localAsset?.id;
        const textFont = reset ? undefined : sameVariant ? props?.textFont : validated ?? null;
        const axisEntries = !reset && sameVariant ? Object.entries(validated.axes ?? {}).filter(([tag, value]) => inherited.axes?.[tag] !== value) : [];
        const textAxes = axisEntries.length ? Object.fromEntries(axisEntries) : undefined;
        if (JSON.stringify([textFont, textAxes]) === JSON.stringify([props?.textFont, props?.textAxes])) return null;
        return { project: { ...prev, states: prev.states.map(state => state === active
          ? { ...state, layers: { ...state.layers, [id]: { ...props, textFont, textAxes } } } : state) } };
      }
      if (JSON.stringify(layer.font) === JSON.stringify(validated)) return null;
      return { project: { ...prev, layers: prev.layers.map(item => item.id === id ? { ...layer, font: validated } : item) } };
    });
  }

  function setNativeTextTypography(id: string, typography: NativeTextTypography) {
    commitProjectChange('Change typography', prev => {
      const layer = prev.layers.find(item => item.id === id);
      if (layer?.kind !== 'text') return null;
      const validated = normalizeNativeTypography(typography);
      const baseTypography = normalizeNativeTypography(layer.typography);
      const active = prev.states[stateIndex];
      if (active && active.id !== getBaseState(prev.states).id && validated.sizing === baseTypography.sizing) {
        const props = active.layers[id];
        const current = normalizeNativeTypography(resolveStateText(layer, prev.states, stateIndex).typography);
        const textTypography = typographyStatePatch(baseTypography, current, validated, props?.textTypography);
        if (JSON.stringify(textTypography) === JSON.stringify(props?.textTypography)) return null;
        return { project: { ...prev, states: prev.states.map(state => state === active
          ? { ...state, layers: { ...state.layers, [id]: { ...props, textTypography } } } : state) } };
      }
      const sharedTypography = active?.id === getBaseState(prev.states).id ? validated : { ...baseTypography, sizing: validated.sizing };
      if (JSON.stringify(baseTypography) === JSON.stringify(sharedTypography)) return null;
      const converts = sharedTypography.sizing !== layer.typography?.sizing;
      const baseIndex = prev.states.findIndex(state => state.isBase);
      const baseFrame = resolveLayerProps(layoutProjectRef.current.states, baseIndex, id);
      const states = converts && sharedTypography.sizing !== 'auto-width'
        ? prev.states.map((state, index) => {
          const measured = resolveLayerProps(layoutProjectRef.current.states, index, id);
          const saved = state.layers[id];
          const setWidth = state.isBase || saved?.width !== undefined || measured.width !== baseFrame.width;
          const setHeight = sharedTypography.sizing === 'fixed' &&
            (state.isBase || saved?.height !== undefined || measured.height !== baseFrame.height);
          if (!setWidth && !setHeight) return state;
          return { ...state, layers: { ...state.layers, [id]: { ...saved,
            ...(setWidth ? { width: measured.width } : {}), ...(setHeight ? { height: measured.height } : {}) } } };
        }) : prev.states;
      return { project: { ...prev, states, layers: prev.layers.map(item => item.id === id ? { ...layer, typography: sharedTypography } : item) } };
    });
  }

  function setNativeTextAnimation(id: string, animation: NativeTextAnimation) {
    const validated = normalizeNativeTextAnimation(animation);
    commitProjectChange('Change text animation', prev => {
      const layer = prev.layers.find(item => item.id === id);
      if (layer?.kind !== 'text' || JSON.stringify(normalizeNativeTextAnimation(layer.animation)) === JSON.stringify(validated)) return null;
      return { project: { ...prev, layers: prev.layers.map(item => item.id === id ? { ...layer, animation: validated } : item) } };
    });
  }

  function finishTextEdit(id: string, content: string | null, runs?: NativeTextRun[], edits: TextEditStep[] = []) {
    if (activeIdRef.current !== activeId || stateIndexRef.current !== stateIndex) return;
    setActiveTool('select');
    setTextEdit(current => current?.layerId === id ? null : current);
    richDraftRef.current = null;
    setRichDraft(null);
    if (content === null) return;
    const value = normalizeNativeText(content);
    commitProjectChange('Edit text', prev => {
      const layer = prev.layers.find(l => l.id === id);
      if (layer?.kind !== 'text' || (layer.text === value && !edits.length && JSON.stringify(layer.runs) === JSON.stringify(runs))) return null;
      return { project: editSharedText(prev, layer, value, runs, edits) };
    });
  }

  function insertShapeLayer(
    shapeType: ShapeType,
    customRect?: { x: number; y: number; width?: number; height?: number },
  ) {
    const id = nextId('shape');
    const def = getShapeDefinition(shapeType);
    const parentId =
      enteredGroupId && getLayerMap(projectRef.current.layers).get(enteredGroupId)?.kind === 'group'
        ? enteredGroupId
        : undefined;

    commitProjectChange('Add shape', prev => {
      const sameTypeCount =
        prev.layers.filter(l => l.kind === 'shape' && resolveShapeType(l) === shapeType).length + 1;
      const baseState = getBaseState(prev.states);
      let defaultX = 0;
      let defaultY = 0;
      if (!customRect) {
        const hasLayerAtOrigin = prev.layers.some(l => {
          const lp = baseState?.layers[l.id];
          return lp && Math.abs(lp.x ?? 0) < 4 && Math.abs(lp.y ?? 0) < 4;
        });
        const cascade = hasLayerAtOrigin ? ((prev.layers.length % 4) + 1) * 18 : 0;
        defaultX = cascade;
        defaultY = -cascade;
      }

      const newLayer: LayerBase = {
        id,
        name: `${def.layerBaseName} ${sameTypeCount}`,
        kind: 'shape',
        shapeType,
        visible: true,
        ...(parentId ? { parentId } : {}),
      };
      const defaults: LayerProps = {
        ...def.defaultProps,
        ...(!def.isOpenPath && closedArtworkPaint()),
        x: customRect?.x ?? defaultX,
        y: customRect?.y ?? defaultY,
        ...(customRect?.width !== undefined ? { width: customRect.width } : {}),
        ...(customRect?.height !== undefined ? { height: customRect.height } : {}),
      };
      const addedLayers = [...prev.layers, newLayer].map(l =>
        parentId && l.id === parentId && l.kind === 'group'
          ? { ...l, childrenIds: [...(l.childrenIds ?? []), id] }
          : l,
      );
      return {
        project: {
          ...prev,
          schemaVersion: prev.schemaVersion ?? 2,
          layers: normalizeHierarchy(addedLayers),
          states: prev.states.map(s =>
            s.isBase ? { ...s, layers: { ...s.layers, [id]: defaults } } : s,
          ),
        },
        selection: singleLayerSelection(id),
      };
    });

    setLastShapeType(shapeType);
    setActiveTool('select');
    setPendingShapeType(null);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setEnteringLayerIds(prev => [...prev, id]);
    }
  }

  function handleChangeShapeType(layerId: string, nextType: ShapeType) {
    const def = getShapeDefinition(nextType);
    commitProjectChange('Change shape type', prev => ({
      project: {
        ...prev,
        layers: prev.layers.map(l =>
          l.id === layerId ? { ...l, shapeType: nextType } : l,
        ),
        states: prev.states.map(s => {
          if (!s.isBase) return s;
          const currentLayer = s.layers[layerId] ?? {};
          const nextBaseLayer: Partial<LayerProps> = {
            ...def.defaultProps,
            ...currentLayer,
            strokeWidth: def.isOpenPath
              ? Math.max(1, currentLayer.strokeWidth ?? def.defaultProps.strokeWidth)
              : currentLayer.strokeWidth ?? def.defaultProps.strokeWidth,
          };
          return {
            ...s,
            layers: {
              ...s.layers,
              [layerId]: nextBaseLayer,
            },
          };
        }),
      },
    }));
  }

  function insertVectorPath(path: VectorSubpath) {
    if (penContinuation) {
      const layer = projectRef.current.layers.find(layer => layer.id === penContinuation.layerId);
      if (layer?.kind === 'path') {
        const geometry = resolveLayerProps(projectRef.current.states, stateIndexRef.current, layer.id).pathGeometry ?? layer.geometry;
        commitVectorGeometry(layer.id, {
          ...geometry, subpaths: geometry.subpaths.map(item => item.id === path.id ? path : item),
        }, 'Continue vector path');
      }
      setPenContinuation(null);
      setActiveTool('select');
      return;
    }
    const id = nextId('path');
    const { geometry, x, y, width, height } = frameSubpath(path);
    commitProjectChange('Draw vector path', prev => {
      const parentId = prev.layers.find(layer => layer.id === enteredGroupId && layer.kind === 'group')?.id;
      const layers: LayerBase[] = prev.layers.map(layer => layer.id === parentId
        ? { ...layer, childrenIds: [...(layer.childrenIds ?? []), id] }
        : layer);
      layers.push({ id, kind: 'path', name: 'Vector path', visible: true, parentId, geometry });
      const base = getBaseState(prev.states);
      const style: Partial<LayerProps> = {
        x, y, width, height, opacity: 1, stroke: '#22231e', strokeWidth: 3, strokeOpacity: 1,
        strokeLinecap: 'round', strokeLinejoin: 'round', fill: '#f5e5ce',
        fillPaint: { kind: 'none' },
        ...(path.closed && closedArtworkPaint()),
      };
      return {
        project: {
          ...prev, schemaVersion: prev.schemaVersion ?? 2, layers,
          states: prev.states.map(s => s.id === base.id ? { ...s, layers: { ...s.layers, [id]: style } } : s),
        },
        selection: singleLayerSelection(id),
      };
    });
  }

  function commitVectorGeometry(id: string, geometry: VectorGeometry, label: string) {
    if (!geometry.subpaths.length || !geometry.subpaths.every(isValidSubpath)) return;
    commitProjectChange(label, prev => {
      const path = prev.layers.find(layer => layer.id === id && layer.kind === 'path');
      if (!path) return null;
      const state = prev.states[stateIndexRef.current];
      if (state && (!state.isBase || state.layers[id]?.pathGeometry)) {
        return { project: { ...prev, states: prev.states.map(item => item.id === state.id
          ? { ...item, layers: { ...item.layers, [id]: { ...item.layers[id], pathGeometry: geometry } } } : item) } };
      }
      return { project: { ...prev, layers: prev.layers.map(layer => layer.kind === 'path' && layer.id === id ? { ...layer, geometry } : layer) } };
    });
  }

  function deleteVectorAnchors(ids: string[]) {
    const path = projectRef.current.layers.find(layer => layer.id === pointEdit?.layerId);
    if (path?.kind !== 'path' || !ids.length) return;
    const geometry = resolveLayerProps(projectRef.current.states, stateIndexRef.current, path.id).pathGeometry ?? path.geometry;
    const subpaths = geometry.subpaths.map(subpath => ({
      ...subpath, anchors: subpath.anchors.filter(anchor => !ids.includes(anchor.id)),
    }));
    if (!subpaths.every(isValidSubpath)) return;
    commitVectorGeometry(path.id, { ...geometry, subpaths }, 'Delete anchors');
    setPointEdit(current => current && { ...current, anchorIds: current.anchorIds.filter(id => !ids.includes(id)) });
  }

  useEffect(() => {
    setPointEdit(null);
  }, [activeId]);

  useEffect(() => { setTextEdit(null); }, [activeId, stateIndex]);

  useEffect(() => {
    if (preview || activeTool !== 'select') setTextEdit(null);
  }, [preview, activeTool]);

  useEffect(() => {
    if ((activeTool !== 'select' && !penContinuation) || preview) setPointEdit(null);
  }, [activeTool, penContinuation, preview]);

  function finishPen() {
    penDraftRef.current?.finish();
    setPenContinuation(null);
  }

  function cancelPen() {
    penDraftRef.current?.cancel();
    setPenContinuation(null);
    setActiveTool('select');
  }

  useLayoutEffect(() => {
    if (!prepareReloadRef) return;
    prepareReloadRef.current = () => {
      if (conversion.busy || opening.busy || template.busy || engineDialog || document.querySelector('dialog[open]'))
        return 'Finish the current operation before restarting.';
      if (textEditLayerId || editingTitle || document.querySelector('.native-text-draft .native-text-input') ||
        gestureSnapshotRef.current || precisionSessionRef.current) {
        return 'Finish your current edit before reloading.';
      }
      if (activeTool === 'pen') finishPen();
      if (!flushPendingSave()) return 'Your project could not be saved. Retry local save before reloading.';
    };
    return () => { prepareReloadRef.current = null; };
  }, [prepareReloadRef, textEditLayerId, editingTitle, activeTool, flushPendingSave, conversion.busy, opening.busy, template.busy, engineDialog]);

  function chooseTool(tool: 'select' | 'pan' | 'pen' | 'shape' | 'text', shapeType?: ShapeType) {
    if (activeTool === 'pen') {
      finishPen();
      if (tool === 'pen') tool = 'select';
    } else if (tool === 'pen' && pointEdit) {
      const path = projectRef.current.layers.find(layer => layer.id === pointEdit.layerId);
      if (path?.kind !== 'path') return;
      const geometry = resolveLayerProps(projectRef.current.states, stateIndexRef.current, path.id).pathGeometry ?? path.geometry;
      const endpoint = getOpenEndpoint(geometry, pointEdit.anchorIds);
      if (!endpoint) return;
      setPenContinuation({ layerId: path.id, ...endpoint });
    }
    setActiveTool(tool);
    setPendingShapeType(shapeType ?? null);
    if (shapeType) setLastShapeType(shapeType);
  }

  useEffect(() => {
    if (pointEdit && !getSelectedLayerIds(selection).includes(pointEdit.layerId)) setPointEdit(null);
  }, [selection, pointEdit]);

  function handleSelectSymbol(graphic: SvgGraphic) {
    if (!iconsModal.open) return;
    if (iconsModal.mode === 'replace') {
      const targetId = iconsModal.layerId;
      commitProjectChange('Replace icon symbol', prev => ({
        project: {
          ...prev,
          layers: prev.layers.map(l => (l.id === targetId ? { ...l, graphic } : l)),
        },
      }));
      return;
    }

    const id = nextId('icon');
    const defaults = createIconDefaults();
    commitProjectChange('Add icon', prev => ({
      project: {
        ...prev,
        schemaVersion: prev.schemaVersion ?? 2,
        layers: normalizeHierarchy([
          ...prev.layers,
          {
            id,
            name: formatSymbolLabel(graphic.name),
            kind: 'icon',
            visible: true,
            graphic,
          },
        ]),
        states: prev.states.map(s =>
          s.isBase ? { ...s, layers: { ...s.layers, [id]: defaults } } : s,
        ),
      },
      selection: singleLayerSelection(id),
    }));
  }

  function handleImportSvg(graphic: SvgGraphic) {
    const id = nextId('svg');
    const enhancedGraphic: SvgGraphic = {
      ...graphic,
      sourceKind: 'svg',
      paintSlots: graphic.paintSlots ?? ensureGraphicPaintSlots(graphic),
    };
    const parts = enhancedGraphic.viewBox.trim().split(/[\s,]+/).map(Number);
    const vbW = parts[2] > 0 ? parts[2] : enhancedGraphic.rawWidth ?? 68;
    const vbH = parts[3] > 0 ? parts[3] : enhancedGraphic.rawHeight ?? 68;
    const maxSide = 96;
    const scale = maxSide / Math.max(vbW, vbH, 1);
    const width = Math.max(24, Math.round(vbW * scale));
    const height = Math.max(24, Math.round(vbH * scale));
    const defaults: LayerProps = {
      ...createIconDefaults(),
      width,
      height,
      ...seedLayerPropsFromSvg(enhancedGraphic, width, height),
    };
    commitProjectChange('Import SVG', prev => ({
      project: {
        ...prev,
        schemaVersion: prev.schemaVersion ?? 2,
        layers: normalizeHierarchy([
          ...prev.layers,
          {
            id,
            name: formatSymbolLabel(enhancedGraphic.name),
            kind: 'icon',
            visible: true,
            graphic: enhancedGraphic,
          },
        ]),
        states: prev.states.map(s =>
          s.isBase ? { ...s, layers: { ...s.layers, [id]: defaults } } : s,
        ),
      },
      selection: singleLayerSelection(id),
    }));
  }

  function handleSetSvgEditMode(layerId: string, nextMode: SvgEditMode) {
    commitProjectChange('Change SVG paint mode', prev => {
      const states = prev.states.map((s, i) => {
        if (i !== stateIndexRef.current) return s;
        const prevLayer = s.layers[layerId] ?? {};
        return {
          ...s,
          layers: {
            ...s.layers,
            [layerId]: { ...prevLayer, svgEditMode: nextMode },
          },
        };
      });
      const activeState = prev.states[stateIndexRef.current];
      const layers = activeState?.isBase
        ? prev.layers.map(l =>
            l.id === layerId && l.graphic
              ? { ...l, graphic: { ...l.graphic, preserveColors: nextMode === 'preserve' } }
              : l,
          )
        : prev.layers;
      return { project: { ...prev, layers, states } };
    });
  }

  function reviewSvgConversion(id: string): SvgConversionSummary {
    const result = materializeSvg(projectRef.current, id);
    return 'blocked' in result ? result : { paths: result.paths, preserved: result.preserved, limitations: result.limitations };
  }

  function convertSvg(id: string): SvgConversionSummary {
    const result = materializeSvg(projectRef.current, id);
    if ('blocked' in result) return result;
    if (commitProjectChange('Convert SVG to editable layers', () => ({
      project: result.project,
      selection: singleLayerSelection(id),
    }))) {
      setPointEdit(null);
      setGradientTarget(null);
    }
    return { paths: result.paths, preserved: result.preserved, limitations: result.limitations };
  }

  function updateSvgSlotPaint(layerId: string, slotId: string, paint: VectorPaint) {
    commitProjectChange('Update SVG selection color', prev => ({
      project: {
        ...prev,
        states: prev.states.map((s, i) => {
          if (i !== stateIndexRef.current) return s;
          const prevLayer = s.layers[layerId] ?? {};
          const nextSlots = {
            ...(prevLayer.svgPaintOverrides ?? {}),
            [slotId]: { paint },
          };
          return {
            ...s,
            layers: {
              ...s.layers,
              [layerId]: { ...prevLayer, svgPaintOverrides: nextSlots },
            },
          };
        }),
      },
    }));
  }

  function restoreSvgSlotPaint(layerId: string, slotId: string) {
    commitProjectChange('Reset SVG selection color', prev => {
      const layer = prev.layers.find(l => l.id === layerId);
      const originalSlot = ensureGraphicPaintSlots(layer?.graphic).find(sl => sl.id === slotId);
      const baseLayer = getBaseState(prev.states).layers[layerId];
      const baseHasOverride = Boolean(baseLayer?.svgPaintOverrides?.[slotId]);
      return {
        project: {
          ...prev,
          states: prev.states.map((s, i) => {
            if (i !== stateIndexRef.current) return s;
            const prevLayer = s.layers[layerId] ?? {};
            const nextSlots = { ...(prevLayer.svgPaintOverrides ?? {}) };
            if (!s.isBase && baseHasOverride && originalSlot) {
              nextSlots[slotId] = { paint: originalSlot.paint };
            } else {
              delete nextSlots[slotId];
            }
            const nextLayer = { ...prevLayer };
            if (Object.keys(nextSlots).length === 0) {
              delete nextLayer.svgPaintOverrides;
            } else {
              nextLayer.svgPaintOverrides = nextSlots;
            }
            return { ...s, layers: { ...s.layers, [layerId]: nextLayer } };
          }),
        },
      };
    });
  }

  function handleToggleVisibility(layerId: string) {
    commitProjectChange('Toggle visibility', prev => ({
      project: {
        ...prev,
        layers: prev.layers.map(l =>
          l.id === layerId ? { ...l, visible: !l.visible } : l,
        ),
      },
    }));
  }

  function handleDeleteLayers(targetIds: string[], label = 'Delete layers') {
    if (targetIds.length === 0) return;
    commitProjectChange(label, (prev, prevSel) => {
      const removeIds = new Set(expandIdsWithDescendants(prev.layers, targetIds));
      const nextLayers = normalizeHierarchy(
        prev.layers.filter(l => !removeIds.has(l.id)),
      );
      const nextStates = prev.states.map(s => {
        const copy = { ...s.layers };
        let changed = false;
        for (const id of removeIds) {
          if (Object.hasOwn(copy, id)) {
            delete copy[id];
            changed = true;
          }
        }
        return changed ? { ...s, layers: copy } : s;
      });
      const prunedSel = pruneSelection(prevSel, nextLayers);
      return {
        project: { ...prev, schemaVersion: prev.schemaVersion ?? 2, layers: nextLayers, states: nextStates },
        selection: prunedSel,
      };
    });
    if (enteredGroupId && targetIds.includes(enteredGroupId)) {
      setEnteredGroupId(null);
    }
  }

  function handleRenameLayer(layerId: string, name: string) {
    commitProjectChange('Rename layer', prev => ({
      project: {
        ...prev,
        layers: prev.layers.map(l => (l.id === layerId ? { ...l, name } : l)),
      },
    }));
  }

  function handleMoveOrder(layerId: string, direction: -1 | 1) {
    commitProjectChange('Reorder layer', prev => ({
      project: {
        ...prev,
        layers: reorderSiblingLayers(prev.layers, layerId, direction),
      },
    }));
  }

  function handleReparentLayer(layerId: string, nextParentId?: string, insertIndex?: number) {
    commitProjectChange('Move layer in hierarchy', prev => {
      const res = reparentLayer(prev, layerId, nextParentId, insertIndex);
      if (!res.ok) {
        setHandoffNotice(res.error);
        return null;
      }
      return res.project === prev ? null : { project: res.project };
    });
  }

  function handleGroupSelection() {
    const selectedIds = getSelectedLayerIds(selectionRef.current);
    if (selectedIds.length === 0) return;
    commitProjectChange('Group selection', prev => {
      const res = groupLayers(prev, selectedIds, nextId);
      if (!res.ok) {
        setHandoffNotice(res.error);
        return null;
      }
      if (res.warning) setHandoffNotice(res.warning);
      return {
        project: res.project,
        selection: singleLayerSelection(res.groupId),
      };
    });
  }

  function handleUngroupSelection(explicitIds?: string[]) {
    const ids = explicitIds ?? getSelectedLayerIds(selectionRef.current);
    if (ids.length === 0) return;
    commitProjectChange('Ungroup selection', prev => {
      const res = ungroupLayers(prev, ids);
      if (!res.ok) {
        setHandoffNotice(res.error);
        return null;
      }
      if (res.warning) setHandoffNotice(res.warning);
      const nextSel: Selection =
        res.releasedIds.length > 0
          ? { type: 'layers', ids: res.releasedIds, anchorId: res.releasedIds[0] }
          : { type: 'none' };
      return {
        project: res.project,
        selection: nextSel,
      };
    });
    if (enteredGroupId && ids.includes(enteredGroupId)) {
      setEnteredGroupId(null);
    }
  }

  function handleAltDuplicate(targetIds: string[]): string[] {
    let createdIds: string[] = [];
    commitProjectChange('Alt-drag duplicate', prev => {
      const res = duplicateSelectionInProject(prev, targetIds, { dx: 0, dy: 0 }, nextId);
      if (res.skipped || res.duplicatedIds.length === 0) return null;
      createdIds = res.duplicatedIds;
      return {
        project: res.project,
        selection: {
          type: 'layers',
          ids: createdIds,
          anchorId: createdIds[0],
        },
      };
    });
    if (createdIds.length > 0) {
      duplicationMemoryRef.current = {
        lastDuplicatedIds: createdIds,
        displacement: DEFAULT_DUPLICATION_DISPLACEMENT,
      };
    }
    return createdIds;
  }

  function handleRecordDuplicationDisplacement(dx: number, dy: number) {
    if (!duplicationMemoryRef.current) return;
    duplicationMemoryRef.current = {
      ...duplicationMemoryRef.current,
      displacement: { dx, dy },
    };
  }

  function handleDuplicateSelection() {
    const selectedIds = getSelectedLayerIds(selectionRef.current);
    const topmost = getTopmostSelectedIds(projectRef.current.layers, selectedIds);
    if (topmost.length === 0) return;
    const mem = duplicationMemoryRef.current;
    const displacement =
      mem && sameIdSet(mem.lastDuplicatedIds, topmost)
        ? mem.displacement
        : DEFAULT_DUPLICATION_DISPLACEMENT;

    let duplicatedIds: string[] = [];
    commitProjectChange('Duplicate selection', prev => {
      const res = duplicateSelectionInProject(prev, topmost, displacement, nextId);
      if (res.skipped || res.duplicatedIds.length === 0) return null;
      duplicatedIds = res.duplicatedIds;
      return {
        project: res.project,
        selection: {
          type: 'layers',
          ids: duplicatedIds,
          anchorId: duplicatedIds[0],
        },
      };
    });
    if (duplicatedIds.length > 0) {
      duplicationMemoryRef.current = {
        lastDuplicatedIds: duplicatedIds,
        displacement,
      };
    }
  }

  function handleCopySelection() {
    const ids = getSelectedLayerIds(selectionRef.current);
    const payload = buildClipboardPayload(projectRef.current, ids, activeId);
    if (!payload) return;
    saveInternalClipboard(payload);
  }

  function handleCutSelection() {
    const ids = getSelectedLayerIds(selectionRef.current);
    const topmost = getTopmostSelectedIds(projectRef.current.layers, ids);
    const payload = buildClipboardPayload(projectRef.current, topmost, activeId);
    if (!payload) return;
    saveInternalClipboard(payload);
    handleDeleteLayers(topmost, 'Cut selection');
  }

  async function handlePasteClipboard() {
    const payload = await readCacClipboard();
    if (!payload) return;
    const currGroupId =
      enteredGroupId && getLayerMap(projectRef.current.layers).get(enteredGroupId)?.kind === 'group'
        ? enteredGroupId
        : undefined;
    let skippedCount = 0;
    commitProjectChange('Paste layers', prev => {
      const res = pasteClipboardIntoProject(prev, payload, nextId, {
        displacement: DEFAULT_DUPLICATION_DISPLACEMENT,
        targetParentId: currGroupId,
      });
      if (res.pastedIds.length === 0) return null;
      skippedCount = res.unmatchedSourceStateCount;
      return {
        project: res.project,
        selection: {
          type: 'layers',
          ids: res.pastedIds,
          anchorId: res.pastedIds[0],
        },
      };
    });
    if (skippedCount > 0) {
      setHandoffNotice(
        `Pasted layers (${skippedCount} source state${skippedCount === 1 ? '' : 's'} not present in target)`,
      );
    }
  }

  function handleUndo() {
    const undone = undoHistoryStep(historyRef.current, projectRef.current, selectionRef.current);
    if (!undone) return;
    setHistory(undone.stack);
    setProject(undone.project);
    setSelection(undone.selection);
    setStateIndex(idx => Math.min(idx, Math.max(0, undone.project.states.length - 1)));
    setEnteredGroupId(curr =>
      curr && undone.project.layers.some(l => l.id === curr && l.kind === 'group') ? curr : null,
    );
  }

  function handleRedo() {
    const redone = redoHistoryStep(historyRef.current, projectRef.current, selectionRef.current);
    if (!redone) return;
    setHistory(redone.stack);
    setProject(redone.project);
    setSelection(redone.selection);
    setStateIndex(idx => Math.min(idx, Math.max(0, redone.project.states.length - 1)));
  }

  function handleFitArtwork() {
    const rect = artboardMeasureRef.current?.();
    const size = rect ? { width: rect.width, height: rect.height } : { width: 720, height: 520 };
    const box = getWorldBoundingBox(
      layoutProjectRef.current.layers,
      layoutProjectRef.current.states,
      stateIndexRef.current,
    );
    setViewport(computeFitViewport(box, size));
  }

  function handleZoomToSelection() {
    const ids = getSelectedLayerIds(selectionRef.current);
    if (ids.length === 0) {
      handleFitArtwork();
      return;
    }
    const rect = artboardMeasureRef.current?.();
    const size = rect ? { width: rect.width, height: rect.height } : { width: 720, height: 520 };
    const box = getWorldBoundingBox(
      layoutProjectRef.current.layers,
      layoutProjectRef.current.states,
      stateIndexRef.current,
      ids,
    );
    setViewport(computeFitViewport(box, size));
  }

  function handleAddState(duplicate = false) {
    const id = nextId('state');
    const { states } = projectRef.current;
    const current = states[stateIndexRef.current] ?? states[0];
    let number = states.length + 1;
    while (!validateStateName(states, id, 'State ' + number).ok) number++;
    const variantName = 'State ' + number;
    setEdge(null);
    const nextIndex = states.length;
    commitProjectChange(duplicate ? 'Duplicate variant' : 'Add variant', prev => ({
      project: duplicateVariant(prev, current.id, id, variantName, duplicate ? () => nextId('interaction') : undefined),
    }));
    setStateIndex(nextIndex);
  }

  function handleDeleteState(stateId: string) {
    const current = projectRef.current;
    const idx = current.states.findIndex(s => s.id === stateId);
    if (idx <= 0 || current.states[idx].isBase || current.interactionGraph?.startingVariantId === stateId) return;
    setEdge(null);
    commitProjectChange('Delete variant', prev => ({ project: deleteVariant(prev, stateId) }));
    setStateIndex(i => i === idx ? 0 : i > idx ? i - 1 : i);
  }

  function handleChangeMotionEngine(engine: MotionEngine) {
    commitProjectChange('Change animation engine', prev => resolveMotionEngine(prev.motionEngine) === engine
      ? null : { project: { ...prev, motionEngine: engine } });
  }

  function handleRenameState(stateId: string, rawName: string): StateNameValidation {
    const check = validateStateName(project.states, stateId, rawName);
    if (!check.ok) return check;
    commitProjectChange('Rename variant', prev => ({ project: {
      ...prev, states: prev.states.map(s => s.id === stateId ? { ...s, name: check.name } : s),
    } }));
    return check;
  }

  function handleUpdateStateInteractions(stateId: string, interactions: StateInteraction[], historyLabel?: string) {
    commitProjectChange(historyLabel ?? 'Edit interaction', prev => ({
      project: replaceOutgoing(prev, stateId, interactions),
    }));
  }

  function loadComponentSnapshot(
    id: string,
    nextProject: ComponentProject,
    nextStateIndex: number,
    initialStatus: 'saved' | 'unsaved',
  ) {
    const safeIdx = Math.max(0, Math.min(nextStateIndex, nextProject.states.length - 1));
    activeIdRef.current = id;
    projectRef.current = nextProject;
    stateIndexRef.current = safeIdx;
    persistedRef.current = { activeId: id, project: nextProject, stateIndex: safeIdx };
    setActiveId(id);
    setSaveStatus(initialStatus);
    setSaveReceipt(0);
    setSavingSnapshot(null);
    setProject(nextProject);
    graphCamera.current = null;
    setEdge(null);
    setStateIndex(safeIdx);
    setTitleDraft(nextProject.fileName);
    setEditingTitle(false);
    setPreview(false);
    if (myFilesRef.current?.contains(document.activeElement)) {
      myFilesRef.current.querySelector<HTMLButtonElement>('.my-files-toggle')?.focus();
    }
    setMyFilesOpen(false);
    setHandoffNotice(null);
    setEnteringLayerIds([]);
    historyRef.current = createEmptyHistory();
    setHistory(historyRef.current);
    gestureSnapshotRef.current = null;
    setPointEdit(null);
    setPenContinuation(null);
    setEnteredGroupId(null);
    setInspectorTab('design');
    setActiveTool('select');
    setPendingShapeType(null);
    setSpacePanning(false);
    setViewport(INITIAL_VIEWPORT);
    duplicationMemoryRef.current = null;
    const firstRoot = getRootLayers(nextProject.layers)[0];
    setSelection(firstRoot ? singleLayerSelection(firstRoot.id) : { type: 'root' });
  }

  function prepareProjectSwitch() {
    if (editingTitle) commitFileName();
    if (activeTool === 'pen') chooseTool('select');
    if (flushPendingSave()) return true;
    reportWorkspaceProblem('Your current project is still open. Free up browser storage or check its permissions, then retry saving in My Files.');
    setMyFilesOpen(true);
    return false;
  }

  function activateProject(id: string, nextProject: ComponentProject, nextStateIndex: number, status: 'saved' | 'unsaved') {
    if (!setActiveComponentId(id)) {
      reportWorkspaceProblem('Could not switch projects. Your current project is still open.');
      setMyFilesOpen(true);
      return;
    }
    loadComponentSnapshot(id, nextProject, nextStateIndex, status);
  }

  function handleNewComponent() {
    opening.cancel();
    setEngineDialog('new');
  }

  function closeEngineDialog() {
    conversion.cancel();
    setEngineDialog(null);
  }

  function confirmProjectEngine(engine: MotionEngine) {
    if (conversion.busy) return;
    void conversion.run(() => {
      if (engineDialog === 'new') {
        if (!prepareProjectSwitch()) throw new Error('Save the current project before creating another.');
        const id = createComponentId();
        const next = migrateGraph({ ...createInitialProject(), motionEngine: engine });
        const result = persistActiveComponent(id, next, 0, { forceSave: true });
        if (result.status !== 'saved') throw new Error('Could not save the new component. Your current project is still open.');
        setSavedEntries(result.entries);
        loadComponentSnapshot(id, next, 0, 'saved');
      } else {
        handleChangeMotionEngine(engine);
        if (!flushPendingSave()) throw new Error('Engine changed locally. Retry saving in My Files.');
      }
    }, () => setEngineDialog(null), MAJOR_LOADING_MS);
  }

  function handleOpenSaved(id: string) {
    opening.cancel();
    if (id === activeIdRef.current) {
      myFilesRef.current?.querySelector<HTMLButtonElement>('.my-files-toggle')?.focus();
      setMyFilesOpen(false);
      return;
    }
    if (!prepareProjectSwitch()) return;
    setOpeningId(id);
    void opening.run(() => {
      const entry = loadSavedComponent(id);
      if (!entry) {
        setSavedEntries(loadSavedComponents());
        throw new Error('This project is unavailable in browser storage. Your current project is still open.');
      }
      return entry;
    }, entry => {
      if (flushPendingSave()) activateProject(id, entry.project, entry.stateIndex ?? 0, 'saved');
    }, MAJOR_LOADING_MS);
  }

  useEffect(() => {
    if (!myFilesOpen && opening.busy) opening.cancel();
  }, [myFilesOpen, opening.busy, opening.cancel]);

  function handleDuplicateSaved(id: string) {
    opening.cancel();
    if (!prepareProjectSwitch()) return;
    const { saved, created } = duplicateSavedComponentEntry(id);
    if (!created) return reportWorkspaceProblem('Could not duplicate the project. Check browser storage and retry.');
    setSavedEntries(saved);
    activateProject(created.id, created.project, 0, 'saved');
  }

  function handleDeleteSaved(id: string) {
    opening.cancel();
    const newId = id === activeIdRef.current ? createComponentId() : undefined;
    const remaining = deleteSavedComponentEntry(id, newId);
    if (!remaining) return reportWorkspaceProblem('Could not delete the project. Check browser storage and retry.');
    setSavedEntries(remaining);
    if (newId) loadComponentSnapshot(newId, migrateGraph(createInitialProject()), 0, 'unsaved');
  }

  function setMode(value: boolean) {
    if (value) {
      setEnteringLayerIds([]);
      setSpacePanning(false);
    }
    if (!value) setInspectorTab('design');
    setPreview(value);
  }

  function handleLayerEnterComplete(layerId: string) {
    setEnteringLayerIds(prev => (prev.includes(layerId) ? prev.filter(id => id !== layerId) : prev));
  }

  const toolCommands = {
    setToolSelect: () => chooseTool('select'),
    setToolPan: () => chooseTool('pan'),
    armShapeTool: (shapeType: ShapeType) => chooseTool('shape', shapeType),
  };
  const commandHandlersRef = useRef({
    ...toolCommands,
    undo: handleUndo,
    redo: handleRedo,
    duplicate: handleDuplicateSelection,
    copy: handleCopySelection,
    paste: handlePasteClipboard,
    cut: handleCutSelection,
    group: handleGroupSelection,
    ungroup: () => handleUngroupSelection(),
    selectAll: () => setSelection(selectAllEditableLayers(projectRef.current.layers, enteredGroupId)),
    deleteSelected: () => handleDeleteLayers(getSelectedLayerIds(selectionRef.current), 'Delete selected'),
    escape: () => {
      if (activeTool !== 'select' || pendingShapeType) {
        setActiveTool('select');
        setPendingShapeType(null);
        return;
      }
      if (enteredGroupId) {
        const parentGroup = getLayerMap(projectRef.current.layers).get(enteredGroupId);
        setEnteredGroupId(parentGroup?.parentId ?? null);
        setSelection(singleLayerSelection(enteredGroupId));
        return;
      }
      setSelection({ type: 'none' });
    },
    fitArtwork: handleFitArtwork,
    zoomToSelection: handleZoomToSelection,
    zoomIn: () => setViewport(v => zoomViewportAtCenter(v, v.zoom * 1.25)),
    zoomOut: () => setViewport(v => zoomViewportAtCenter(v, v.zoom / 1.25)),
    zoomReset: () => setViewport(INITIAL_VIEWPORT),
    nudge: (dx: number, dy: number) => {
      const currProj = projectRef.current;
      const currSel = selectionRef.current;
      const currStateIdx = stateIndexRef.current;
      const baseState = currProj.states[0];
      const currState = currProj.states[currStateIdx] ?? baseState;

      if (currSel.type === 'root') {
        const currX = currState.root.x ?? baseState.root.x ?? 0;
        const currY = currState.root.y ?? baseState.root.y ?? 0;
        commitProjectChange('Nudge root', prev => ({
          project: {
            ...prev,
            states: prev.states.map((s, i) =>
              i === currStateIdx ? { ...s, root: { ...s.root, x: currX + dx, y: currY + dy } } : s,
            ),
          },
        }));
      } else if (currSel.type === 'layers' && currSel.ids.length > 0) {
        const topmost = getTopmostSelectedIds(currProj.layers, currSel.ids);
        commitProjectChange('Nudge selection', prev => ({
          project: {
            ...prev,
            states: prev.states.map((s, i) => {
              if (i !== currStateIdx) return s;
              const nextLayerMap = { ...s.layers };
              const baseLayerMap = getBaseState(prev.states).layers;
              for (const id of topmost) {
                const resolvedX = (s.isBase ? undefined : s.layers[id]?.x) ?? baseLayerMap[id]?.x ?? 0;
                const resolvedY = (s.isBase ? undefined : s.layers[id]?.y) ?? baseLayerMap[id]?.y ?? 0;
                nextLayerMap[id] = {
                  ...(nextLayerMap[id] ?? {}),
                  x: resolvedX + dx,
                  y: resolvedY + dy,
                };
              }
              return { ...s, layers: nextLayerMap };
            }),
          },
        }));
      }
    },
  });

  commandHandlersRef.current = {
    ...commandHandlersRef.current,
    ...toolCommands,
    deleteSelected: () => {
      if (pointEdit) deleteVectorAnchors(pointEdit.anchorIds);
      else handleDeleteLayers(getSelectedLayerIds(selectionRef.current), 'Delete selected');
    },
    escape: () => {
      if (activeTool === 'pen') {
        cancelPen();
        return;
      }
      if (pointEdit) {
        setPointEdit(null);
        return;
      }
      if (gradientChannel && inspectorTab === 'design' && !preview && activeTool === 'select') {
        setGradientTarget(null);
        return;
      }
      if (activeTool !== 'select' || pendingShapeType) {
        setActiveTool('select');
        setPendingShapeType(null);
        return;
      }
      if (enteredGroupId) {
        const parentGroup = getLayerMap(projectRef.current.layers).get(enteredGroupId);
        setEnteredGroupId(parentGroup?.parentId ?? null);
        setSelection(singleLayerSelection(enteredGroupId));
        return;
      }
      setSelection({ type: 'none' });
    },
    selectAll: () => setSelection(selectAllEditableLayers(projectRef.current.layers, enteredGroupId)),
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('.variant-confirm[open]')) return;
      const modalOpen = iconsModal.open || shapeModalOpen || svgModalOpen || exportModalOpen || Boolean(engineDialog);
      if (e.key === 'Escape' && !e.defaultPrevented && myFilesOpen && activeTool !== 'pen' &&
        !modalOpen && !isOpenDropdownInDom() && !isEditableEventTarget(e.target)) {
        e.preventDefault();
        if (e.target instanceof Node && myFilesRef.current?.contains(e.target)) {
          myFilesRef.current.querySelector<HTMLButtonElement>('.my-files-toggle')?.focus();
        }
        setMyFilesOpen(false);
        return;
      }
      if (
        inspectorTab === 'design' && (e.code === 'Space' || e.key === ' ') &&
        !preview &&
        !modalOpen &&
        !isOpenDropdownInDom() &&
        !isEditableEventTarget(e.target) &&
        !(e.target instanceof HTMLElement && e.target.closest('button, a, [role="button"], [role="menuitem"], [role="option"]'))
      ) {
        e.preventDefault();
        setSpacePanning(true);
        return;
      }

      const match = matchEditorCommand(e, {
        preview,
        modalOpen,
        target: e.target,
        penActive: activeTool === 'pen',
      });
      if (!match) return;
      if (!preview && inspectorTab === 'prototype' && !['edit.undo','edit.redo'].includes(match.command)) return;
      e.preventDefault();

      const h = commandHandlersRef.current;
      const step = match.shift ? 10 : 1;
      switch (match.command) {
        case 'tool.select':
          h.setToolSelect();
          break;
        case 'tool.pan':
          h.setToolPan();
          break;
        case 'tool.pen':
          chooseTool('pen');
          break;
        case 'tool.text':
          setInspectorTab('design');
          chooseTool('text');
          break;
        case 'edit.finishPath':
          finishPen();
          if (penContinuation) setActiveTool('select');
          break;
        case 'edit.cancelPath':
          cancelPen();
          break;
        case 'tool.shape.rectangle':
          h.armShapeTool('rectangle');
          break;
        case 'tool.shape.ellipse':
          h.armShapeTool('ellipse');
          break;
        case 'tool.shape.line':
          h.armShapeTool('line-horizontal');
          break;
        case 'edit.undo':
          h.undo();
          break;
        case 'edit.redo':
          h.redo();
          break;
        case 'edit.duplicate':
          h.duplicate();
          break;
        case 'edit.copy':
          h.copy();
          break;
        case 'edit.paste':
          void h.paste();
          break;
        case 'edit.cut':
          h.cut();
          break;
        case 'edit.group':
          h.group();
          break;
        case 'edit.ungroup':
          h.ungroup();
          break;
        case 'edit.selectAll':
          h.selectAll();
          break;
        case 'edit.delete':
          h.deleteSelected();
          break;
        case 'edit.escape':
          h.escape();
          break;
        case 'view.fitArtwork':
          h.fitArtwork();
          break;
        case 'view.zoomToSelection':
          h.zoomToSelection();
          break;
        case 'view.zoomIn':
          h.zoomIn();
          break;
        case 'view.zoomOut':
          h.zoomOut();
          break;
        case 'view.zoomReset':
          h.zoomReset();
          break;
        case 'nudge.left':
          h.nudge(-step, 0);
          break;
        case 'nudge.right':
          h.nudge(step, 0);
          break;
        case 'nudge.up':
          h.nudge(0, step);
          break;
        case 'nudge.down':
          h.nudge(0, -step);
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        setSpacePanning(false);
      }
    };
    const onBlur = () => setSpacePanning(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [preview, inspectorTab, activeTool, penContinuation, pointEdit, activeId, iconsModal.open, shapeModalOpen, svgModalOpen, exportModalOpen, engineDialog, myFilesOpen]);

  const replacingLayer =
    iconsModal.open && iconsModal.mode === 'replace'
      ? project.layers.find(l => l.id === iconsModal.layerId)
      : undefined;

  const hasDraftTitleEdit = editingTitle && (titleDraft.trim() || 'Untitled') !== project.fileName;
  const matchesCurrentSnapshot = (snapshot: typeof persistedRef.current) =>
    snapshot?.activeId === activeId && snapshot.project === authoredProject && snapshot.stateIndex === stateIndex;
  const pendingSave = !matchesCurrentSnapshot(persistedRef.current);
  const effectiveSaveStatus: SaveStatus =
    saveStatus === 'error' ? 'error'
      : hasDraftTitleEdit ? 'unsaved'
        : pendingSave ? (matchesCurrentSnapshot(savingSnapshot) ? 'saving' : 'unsaved') : saveStatus;
  const layerMap = useMemo(() => getLayerMap(project.layers), [project.layers]);
  const selectedIds = getSelectedLayerIds(selection);

  return (
    <main
      ref={entrance}
      id="main"
      tabIndex={-1}
      className="editor-page is-fullscreen"
    >
      {textLayout.probes}
      {template.busy && <div className="template-loading"><MaterialLoadingIndicator contained label="Opening template" /></div>}
      <section className="workbench is-fullscreen" inert={template.busy}
        onFocusCapture={event => {
          if (opening.busy && !myFilesRef.current?.contains(event.target)) opening.cancel();
        }}
        onPointerDownCapture={event => {
          if (opening.busy && !(event.target as Element).closest('.my-file-open')) opening.cancel();
        }} aria-label="Component playground" onClickCapture={e => {
        if (myFilesOpen && !anyModalOpen && !isOpenDropdownInDom() &&
          e.target instanceof Element && e.target.closest('.workspace, .inspector')) {
          setMyFilesOpen(false);
        }
        if (activeTool === 'pen' && e.target instanceof Element &&
          !e.target.closest('.artboard, .my-files') && e.target.closest('button, input, select, summary, [role="button"]')) {
          chooseTool('select');
        }
      }}>
        <div className="workbar">
          <div className="workbar-left">
            <span className="file-icon" aria-hidden="true">
              <Icon name="file" size={18} />
            </span>
            {editingTitle ? (
              <input
                type="text"
                className="file-name-input"
                aria-label="Component file name"
                value={titleDraft}
                autoFocus
                onFocus={e => e.currentTarget.select()}
                onChange={e => setTitleDraft(e.target.value)}
                onBlur={commitFileName}
                onKeyDown={e => {
                  if (e.key !== 'Enter' && e.key !== 'Escape') return;
                  e.preventDefault();
                  e.stopPropagation();
                  restoreFileNameFocus.current = true;
                  if (e.key === 'Enter') commitFileName();
                  if (e.key === 'Escape') {
                    setTitleDraft(project.fileName);
                    setEditingTitle(false);
                  }
                }}
              />
            ) : (
              <button
                ref={fileNameButton}
                type="button"
                className="file-name-btn"
                title="Click to rename file"
                aria-label={`File name: ${project.fileName}. Click to rename`}
                onClick={() => {
                  setTitleDraft(project.fileName);
                  setEditingTitle(true);
                }}
              >
                <span>{project.fileName}</span>
              </button>
            )}
            <WorkspaceSaveStatus key={activeId} status={effectiveSaveStatus} receipt={saveReceipt} />
            <button
              type="button"
              className="tool-chip workbar-new-btn"
              aria-label="New component"
              title="Start a fresh empty drawing board"
              onClick={handleNewComponent}
            >
              <Icon name="add" size={13} />
              <span>New</span>
            </button>
          </div>

          <div className="workbar-center" aria-hidden="true" />

          <div className="workbar-actions">
            <AnimatedSegmentedControl<'design' | 'preview'>
              ariaLabel="Editor mode"
              className="mode-switch"
              value={preview ? 'preview' : 'design'}
              onChange={mode => setMode(mode === 'preview')}
              options={[
                {
                  value: 'design',
                  label: (
                    <>
                      <Icon name="design" size={16} />
                      <span>{!preview && inspectorTab === 'prototype' ? 'Prototype' : 'Design'}</span>
                    </>
                  ),
                },
                {
                  value: 'preview',
                  label: (
                    <>
                      <Icon name="play" size={16} />
                      <span>Preview</span>
                    </>
                  ),
                },
              ]}
            />

            <button
              type="button"
              className="export-code-btn"
              aria-label="Export code"
              title="Export code"
              onClick={() => {
                flushPendingSave();
                setExportModalOpen(true);
              }}
            >
              <Icon name="code" size={16} />
              <span>Export code</span>
            </button>
          </div>
        </div>

        <div className="workbody">
          <div className="left-sidebar">
            <MyFiles openingId={opening.busy ? openingId : undefined} open={myFilesOpen} activeId={activeId} entries={savedEntries} sectionRef={myFilesRef}
              onToggle={() => setMyFilesOpen(open => !open)}
              onNew={handleNewComponent} onChangeEngine={() => { opening.cancel(); setEngineDialog('change'); }}
              onDuplicate={handleDuplicateSaved} onDelete={handleDeleteSaved}
              onOpen={handleOpenSaved}
              onRetrySave={saveStatus === 'error' ? () => {
                if (flushPendingSave()) setHandoffNotice(null);
              } : undefined}
            />
            <LayerPanel
              key={`layers-${activeId}`}
              fileName={project.fileName}
              layers={project.layers}
              selection={selection}
              preview={preview}
              onSelect={setSelection}
              onToggleVisibility={handleToggleVisibility}
              onDeleteLayer={id => handleDeleteLayers([id], 'Delete layer')}
              onRenameLayer={handleRenameLayer}
              onGroupSelection={handleGroupSelection}
              onUngroupSelection={() => handleUngroupSelection()}
              onReparentLayer={handleReparentLayer}
            />
          </div>

          {!preview && inspectorTab === 'prototype' ? <PrototypeWorkspace
            key={activeId} project={project} index={stateIndex} camera={graphCamera} edge={edge}
            onSelect={(i, id) => { setStateIndex(i); setEdge(id ?? null); }}
            onMove={(id, point) => commitProjectChange('Move variant', prev => ({ project: moveVariant(prev,id,point) }))}
            onStart={id => commitProjectChange('Set starting variant', prev => ({ project: setStartingVariant(prev,id) }))}
            onConnect={(from, to) => {
              const id = nextId('interaction');
              commitProjectChange('Connect variants', prev => ({ project: addConnection(prev, {
                ...newInteraction(project.states, prev.states[from].id, id, prev.states[to].id),
                sourceVariantId: prev.states[from].id, target: { kind: 'component' },
              }) }));
              setStateIndex(from);
              setEdge(id);
            }}
            onDuplicate={() => handleAddState(true)} onDelete={handleDeleteState} onRename={handleRenameState}
            onEdit={i => { setStateIndex(i); setInspectorTab('design'); }}
            undo={handleUndo} redo={handleRedo} canUndo={!!history.past.length} canRedo={!!history.future.length}
          /> : <CanvasStage
            startId={project.interactionGraph?.startingVariantId}
            key={`canvas-${activeId}`}
            boardBackground={boardBackground}
            gradientChannel={inspectorTab === 'design' ? gradientChannel : null}
            onCommitGradient={batchPatchLayerHelper}
            layers={project.layers}
            states={project.states}
            stateIndex={stateIndex}
            previewStateIndex={previewStateIndex}
            preview={preview}
            selection={selection}
            enteredGroupId={enteredGroupId}
            viewport={viewport}
            activeTool={activeTool}
            penDraftRef={penDraftRef}
            penContinuation={penContinuation}
            nextVectorId={nextId}
            onCreateVectorPath={insertVectorPath}
            textEditLayerId={textEditLayerId}
            onBeginTextEdit={editNativeText}
            onFinishTextEdit={finishTextEdit}
            onRichTextDraft={receiveRichTextDraft}
            onRichTextHistory={forward => forward ? handleRedo() : handleUndo()}
            onFinishTextPlacement={finishTextPlacement}
            pointEdit={pointEdit}
            onStartPointEdit={id => {
              setInspectorTab('design');
              setSelection(singleLayerSelection(id));
              setPointEdit({ layerId: id, anchorIds: [] });
            }}
            onSelectVectorAnchors={ids => setPointEdit(current => current && { ...current, anchorIds: ids })}
            onDeleteVectorAnchors={deleteVectorAnchors}
            onCommitVectorGeometry={commitVectorGeometry}
            pendingShapeType={pendingShapeType}
            spacePanning={spacePanning}
            artboardMeasureRef={artboardMeasureRef}
            canvasOverlay={
              <EditorToolbar
                activeTool={spacePanning ? 'pan' : activeTool}
                activeShapeTool={pendingShapeType ?? lastShapeType}
                canUndo={history.past.length > 0}
                canRedo={history.future.length > 0}
                canGroup={selectedIds.length >= 1}
                canUngroup={selectedIds.some(id => layerMap.get(id)?.kind === 'group')}
                onSelectTool={tool => {
                  if (tool === 'select' || tool === 'pan' || tool === 'pen' || tool === 'text') {
                    if (tool === 'text') setInspectorTab('design');
                    chooseTool(tool);
                  }
                }}
                onSelectQuickShape={shapeType => chooseTool('shape', shapeType)}
                onOpenAllShapes={() => { if (activeTool === 'pen') chooseTool('select'); setShapeModalOpen(true); }}
                onOpenIcons={() => { if (activeTool === 'pen') chooseTool('select'); setIconsModal({ open: true, mode: 'add' }); }}
                onOpenSvg={() => { if (activeTool === 'pen') chooseTool('select'); setSvgModalOpen(true); }}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onGroup={handleGroupSelection}
                onUngroup={() => handleUngroupSelection()}
              />
            }
            selectedInPreview={machine.isSelected}
            motionEngine={motionEngine}
            activeTransition={machine.activeTransition}
            previewHandlers={machine.handlers}
            enteringLayerIds={enteringLayerIds}
            onLayerEnterComplete={handleLayerEnterComplete}
            onSelect={setSelection}
            onEnterGroup={setEnteredGroupId}
            onChangeViewport={setViewport}
            onFitArtwork={handleFitArtwork}
            onZoomToSelection={handleZoomToSelection}
            onSelectState={setStateIndex}
            onAddState={() => handleAddState()}
            onBeginGesture={handleBeginGesture}
            onEndGesture={handleEndGesture}
            onMoveRoot={moveRoot}
            onTransformLayer={patchLayerInteractive}
            onBatchMoveLayers={batchMoveLayersInteractive}
            onAltDuplicate={handleAltDuplicate}
            onRecordDuplicationDisplacement={handleRecordDuplicationDisplacement}
            onCreateDrawnShape={(shapeType, rect) => insertShapeLayer(shapeType, rect)}
          />}

          <PrecisionScrubContext.Provider value={{ scope: scrubScope, begin: beginPrecisionScrub }}>
          <PropertiesPanel
            key={`inspector-${activeId}`}
            boardBackground={boardBackground}
            boardBackgroundIsCustom={Boolean(project.boardBackground)}
            onBoardBackgroundChange={color => commitProjectChange('Change board background', prev =>
              prev.boardBackground === color ? null : { project: { ...prev, boardBackground: color } },
            )}
            gradientChannel={gradientChannel}
            onGradientChannel={(layerId, channel) => setGradientTarget(channel ? {
              projectId: activeId, stateId: project.states[stateIndex].id, layerId, channel,
            } : null)}
            onRenameLayer={handleRenameLayer}
            onEditNativeText={editNativeText}
            onNativeTextFontChange={setNativeTextFont}
            onNativeTextTypographyChange={setNativeTextTypography}
            nativeTextRange={rangeInspector}
            onNativeTextAnimationChange={setNativeTextAnimation}
            pointEdit={pointEdit}
            onCommitVectorGeometry={commitVectorGeometry}
            onStartPointEdit={id => {
              setActiveTool('select');
              setPointEdit({ layerId: id, anchorIds: [] });
            }}
            onDeleteVectorAnchors={deleteVectorAnchors}
            preview={preview}
            inspectorTab={inspectorTab}
            selectedEdge={edge} onSelectEdge={setEdge}
            onChangeInspectorTab={tab => {
              if (tab === 'prototype') { chooseTool('select'); setPointEdit(null); setSpacePanning(false); }
              setEdge(null);
              setInspectorTab(tab);
            }}
            motionEngine={motionEngine}
            states={project.states}
            stateIndex={stateIndex}
            layers={project.layers}
            selection={selection}
            liveState={liveState}
            pausedInPreview={machine.paused}
            onUpdateRoot={updateRoot}
            onResetRoot={resetRoot}
            onUpdateLayer={updateLayerProp}
            onPatchLayer={batchPatchLayerHelper}
            onBatchPatchLayers={batchPatchLayersCommitted}
            onLayoutAction={applyLayoutAction}
            onResetLayer={resetLayerProp}
            onMoveOrder={handleMoveOrder}
            onReparentOut={id => {
              const currLayer = layerMap.get(id);
              const grandParent = currLayer?.parentId
                ? layerMap.get(currLayer.parentId)?.parentId
                : undefined;
              handleReparentLayer(id, grandParent);
            }}
            onGroupSelection={handleGroupSelection}
            onUngroupSelection={handleUngroupSelection}
            onChangeShapeType={handleChangeShapeType}
            onOpenIconsForLayer={layerId =>
              setIconsModal({ open: true, mode: 'replace', layerId })
            }
            onSetSvgEditMode={handleSetSvgEditMode}
            onReviewSvgConversion={reviewSvgConversion}
            onConvertSvg={convertSvg}
            onUpdateSvgSlotPaint={updateSvgSlotPaint}
            onRestoreSvgSlotPaint={restoreSvgSlotPaint}
            onRenameState={handleRenameState}
            onUpdateStateInteractions={handleUpdateStateInteractions}
          />
          </PrecisionScrubContext.Provider>
        </div>

        {opening.error && <div className="template-handoff-toast" role="alert">{opening.error}
          <button className="tool-chip" onClick={opening.cancel}>Dismiss</button></div>}
        {!template.busy && handoffNotice && (
          <div className="template-handoff-toast" role="status">
            <span>{handoffNotice}</span>
            <button
              type="button"
              className="tool-chip"
              onClick={() => {
                setMyFilesOpen(true);
                myFilesRef.current?.querySelector<HTMLButtonElement>('.my-files-toggle')?.focus();
              }}
            >
              My Files ({savedEntries.length})
            </button>
            <button
              type="button"
              className="layer-mini-btn"
              aria-label="Dismiss template notice"
              title="Dismiss template notice"
              onClick={() => setHandoffNotice(null)}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        )}
      </section>

      <ShapeModal
        open={shapeModalOpen}
        lastSelectedType={lastShapeType}
        onSelect={shapeType => insertShapeLayer(shapeType)}
        onClose={() => setShapeModalOpen(false)}
      />

      <IconsModal
        open={iconsModal.open}
        mode={iconsModal.open ? iconsModal.mode : 'add'}
        currentIconName={replacingLayer?.graphic?.name}
        onSelect={handleSelectSymbol}
        onClose={() => setIconsModal({ open: false })}
      />

      <SvgImportModal
        open={svgModalOpen}
        onImport={handleImportSvg}
        onClose={() => setSvgModalOpen(false)}
      />

      {exportModalOpen && (
        <Suspense fallback={null}><ExportModal
          open
          project={project}
          onExport={format => { flushPendingSave(format); }}
          onClose={() => setExportModalOpen(false)}
        /></Suspense>
      )}
      {engineDialog && <ProjectEngineDialog project={engineDialog === 'change' ? authoredProject : undefined}
        busy={conversion.busy} error={conversion.error} onConfirm={confirmProjectEngine} onClose={closeEngineDialog} />}
    </main>
  );

  function batchPatchLayerHelper(layerId: string, patch: Partial<LayerProps>) {
    commitProjectChange('Edit layer paint', prev => ({
      project: {
        ...prev,
        states: prev.states.map((s, i) => {
          if (i !== stateIndexRef.current) return s;
          const prevLayer = s.layers[layerId] ?? {};
          return {
            ...s,
            layers: {
              ...s.layers,
              [layerId]: { ...prevLayer, ...patch },
            },
          };
        }),
      },
    }));
  }
}
