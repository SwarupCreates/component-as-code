import React, { useEffect, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from './components/AnimatedSegmentedControl';
import { CanvasStage } from './playground/CanvasStage';
import { createIconDefaults, createInitialProject } from './playground/defaults';
import { EditorGlyph } from './playground/EditorIcons';
import { ExportModal } from './playground/ExportModal';
import { IconsModal } from './playground/IconsModal';
import { LayerPanel } from './playground/LayerPanel';
import { PropertiesPanel, type InspectorTab } from './playground/PropertiesPanel';
import { SavedComponentsModal } from './playground/SavedComponentsModal';
import { ShapeModal } from './playground/ShapeModal';
import { getShapeDefinition, resolveShapeType } from './playground/shapes';
import {
  createComponentId,
  deleteSavedComponentEntry,
  duplicateSavedComponentEntry,
  hasProjectProgress,
  loadInitialWorkspace,
  persistActiveComponent,
  setActiveComponentId,
  type SaveStatus,
  type SavedComponentEntry,
} from './playground/storage';
import { SvgImportModal } from './playground/SvgImportModal';
import { useStateInteractionMachine } from './playground/useStateMachine';
import {
  validateStateName,
  type ComponentProject,
  type LayerBase,
  type LayerProps,
  type MotionEngine,
  type RootProps,
  type Selection,
  type StateNameValidation,
  type ShapeType,
  type StateInteraction,
  type SvgGraphic,
} from './playground/types';

function formatSymbolLabel(name: string): string {
  const spaced = name.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export type PlaygroundHandoff = {
  id: string;
  project: ComponentProject;
  status: SaveStatus;
  previousTitle?: string;
  previousPreserved?: boolean;
};

export default function Playground({
  initialHandoff,
  onConsumeHandoff,
  onFallbackDraftChange,
}: {
  initialHandoff?: PlaygroundHandoff | null;
  onConsumeHandoff?: () => void;
  onFallbackDraftChange?: (draft: { id: string; project: ComponentProject; hasProgress: boolean } | null) => void;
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
      return `Opened ${initialHandoff.project.fileName} template · "${initialHandoff.previousTitle}" kept in Saved`;
    }
    return `Opened ${initialHandoff.project.fileName} template as a new editable project`;
  });
  const [activeId, setActiveId] = useState(initialWorkspace.activeId);
  const [savedEntries, setSavedEntries] = useState<SavedComponentEntry[]>(initialWorkspace.saved);
  const [project, setProject] = useState<ComponentProject>(initialWorkspace.project);
  const [stateIndex, setStateIndex] = useState(initialWorkspace.stateIndex);
  const [selection, setSelection] = useState<Selection>(() =>
    initialWorkspace.project.layers[0]
      ? { type: 'layer', id: initialWorkspace.project.layers[0].id }
      : { type: 'root' },
  );
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('design');
  const [preview, setPreview] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialWorkspace.project.fileName);
  const [iconsModal, setIconsModal] = useState<
    { open: false } | { open: true; mode: 'add' } | { open: true; mode: 'replace'; layerId: string }
  >({ open: false });
  const [shapeModalOpen, setShapeModalOpen] = useState(false);
  const [lastShapeType, setLastShapeType] = useState<ShapeType>('rectangle');
  const [svgModalOpen, setSvgModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(initialWorkspace.saveStatus);
  const [enteringLayerIds, setEnteringLayerIds] = useState<string[]>([]);

  const idCounter = useRef(1);
  const mountedSaveRef = useRef(false);
  const pendingSaveRef = useRef<{
    activeId: string;
    project: ComponentProject;
    stateIndex: number;
  } | null>(null);

  function nextId(prefix: string): string {
    idCounter.current += 1;
    return `${prefix}-${Date.now().toString(36)}-${idCounter.current}`;
  }

  function flushPendingSave() {
    const snap = pendingSaveRef.current;
    if (!snap) return;
    pendingSaveRef.current = null;
    const result = persistActiveComponent(snap.activeId, snap.project, snap.stateIndex);
    setSavedEntries(result.entries);
    setSaveStatus(result.status);
  }

  useEffect(() => {
    if (initialHandoff) {
      onConsumeHandoff?.();
    }
    const onUnload = () => {
      const snap = pendingSaveRef.current;
      if (!snap) return;
      pendingSaveRef.current = null;
      persistActiveComponent(snap.activeId, snap.project, snap.stateIndex);
    };
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      onUnload();
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, []);

  useEffect(() => {
    if (saveStatus === 'error') {
      onFallbackDraftChange?.({
        id: activeId,
        project,
        hasProgress: hasProjectProgress(project),
      });
    } else {
      onFallbackDraftChange?.(null);
    }
  }, [activeId, project, saveStatus, onFallbackDraftChange]);

  useEffect(() => {
    if (!mountedSaveRef.current) {
      mountedSaveRef.current = true;
      return;
    }
    pendingSaveRef.current = { activeId, project, stateIndex };
    const isTracked = savedEntries.some(entry => entry.id === activeId);
    if (!isTracked && !hasProjectProgress(project)) {
      pendingSaveRef.current = null;
      const result = persistActiveComponent(activeId, project, stateIndex);
      setSavedEntries(result.entries);
      setSaveStatus(result.status);
      return;
    }
    setSaveStatus('saving');
    const rafId = window.requestAnimationFrame(() => {
      flushPendingSave();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [activeId, project, stateIndex]);

  const motionEngine: MotionEngine = project.motionEngine ?? 'framer-motion';
  const machine = useStateInteractionMachine(project.states, {
    enabled: preview && !iconsModal.open && !svgModalOpen && !exportModalOpen && !savedModalOpen,
  });
  const previewStateIndex = machine.resolvedStateIndex;
  const liveState = machine.resolvedState;

  function commitFileName() {
    const trimmed = titleDraft.trim();
    const finalName = trimmed || 'Untitled';
    setProject(prev => ({ ...prev, fileName: finalName }));
    setTitleDraft(finalName);
    setEditingTitle(false);
  }

  function updateRoot<K extends keyof RootProps>(prop: K, value: RootProps[K]) {
    setProject(prev => {
      const states = prev.states.map((s, i) =>
        i === stateIndex ? { ...s, root: { ...s.root, [prop]: value } } : s,
      );
      return { ...prev, states };
    });
  }

  function moveRoot(patch: Partial<RootProps>) {
    setProject(prev => {
      const states = prev.states.map((s, i) =>
        i === stateIndex ? { ...s, root: { ...s.root, ...patch } } : s,
      );
      return { ...prev, states };
    });
  }

  function resetRoot<K extends keyof RootProps>(prop: K) {
    setProject(prev => {
      const states = prev.states.map((s, i) => {
        if (i !== stateIndex || s.isBase) return s;
        const nextRoot = { ...s.root };
        delete nextRoot[prop];
        return { ...s, root: nextRoot };
      });
      return { ...prev, states };
    });
  }

  function updateLayerProp<K extends keyof LayerProps>(
    layerId: string,
    prop: K,
    value: LayerProps[K],
  ) {
    setProject(prev => {
      const states = prev.states.map((s, i) => {
        if (i !== stateIndex) return s;
        const prevLayer = s.layers[layerId] ?? {};
        return {
          ...s,
          layers: {
            ...s.layers,
            [layerId]: { ...prevLayer, [prop]: value },
          },
        };
      });
      return { ...prev, states };
    });
  }

  function transformLayer(layerId: string, patch: Partial<LayerProps>) {
    setProject(prev => {
      const states = prev.states.map((s, i) => {
        if (i !== stateIndex) return s;
        const prevLayer = s.layers[layerId] ?? {};
        return {
          ...s,
          layers: {
            ...s.layers,
            [layerId]: { ...prevLayer, ...patch },
          },
        };
      });
      return { ...prev, states };
    });
  }

  function resetLayerProp<K extends keyof LayerProps>(layerId: string, prop: K) {
    setProject(prev => {
      const states = prev.states.map((s, i) => {
        if (i !== stateIndex || s.isBase) return s;
        const prevLayer = s.layers[layerId];
        if (!prevLayer) return s;
        const nextLayer = { ...prevLayer };
        delete nextLayer[prop];
        const nextLayers = { ...s.layers };
        if (Object.keys(nextLayer).length === 0) {
          delete nextLayers[layerId];
        } else {
          nextLayers[layerId] = nextLayer;
        }
        return { ...s, layers: nextLayers };
      });
      return { ...prev, states };
    });
  }

  function handleAddShape(shapeType: ShapeType) {
    const id = nextId('shape');
    const def = getShapeDefinition(shapeType);
    const sameTypeCount =
      project.layers.filter(l => l.kind === 'shape' && resolveShapeType(l) === shapeType).length + 1;
    const baseState = project.states.find(s => s.isBase) ?? project.states[0];
    const hasLayerAtOrigin = project.layers.some(l => {
      const lp = baseState?.layers[l.id];
      return lp && Math.abs(lp.x ?? 0) < 4 && Math.abs(lp.y ?? 0) < 4;
    });
    const cascade = hasLayerAtOrigin ? ((project.layers.length % 4) + 1) * 18 : 0;

    const newLayer: LayerBase = {
      id,
      name: `${def.layerBaseName} ${sameTypeCount}`,
      kind: 'shape',
      shapeType,
      visible: true,
    };
    const defaults: LayerProps = {
      ...def.defaultProps,
      x: cascade,
      y: -cascade,
    };

    setProject(prev => ({
      ...prev,
      layers: [...prev.layers, newLayer],
      states: prev.states.map(s =>
        s.isBase
          ? { ...s, layers: { ...s.layers, [id]: defaults } }
          : s,
      ),
    }));
    setLastShapeType(shapeType);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setEnteringLayerIds(prev => [...prev, id]);
    }
    setSelection({ type: 'layer', id });
  }

  function handleChangeShapeType(layerId: string, nextType: ShapeType) {
    const def = getShapeDefinition(nextType);
    setProject(prev => ({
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
    }));
  }

  function handleSelectSymbol(graphic: SvgGraphic) {
    if (!iconsModal.open) return;
    if (iconsModal.mode === 'replace') {
      const targetId = iconsModal.layerId;
      setProject(prev => ({
        ...prev,
        layers: prev.layers.map(l =>
          l.id === targetId ? { ...l, graphic } : l,
        ),
      }));
      return;
    }

    const id = nextId('icon');
    const newLayer: LayerBase = {
      id,
      name: formatSymbolLabel(graphic.name),
      kind: 'icon',
      visible: true,
      graphic,
    };
    const defaults = createIconDefaults();
    setProject(prev => ({
      ...prev,
      layers: [...prev.layers, newLayer],
      states: prev.states.map(s =>
        s.isBase
          ? { ...s, layers: { ...s.layers, [id]: defaults } }
          : s,
      ),
    }));
    setSelection({ type: 'layer', id });
  }

  function handleImportSvg(graphic: SvgGraphic) {
    const id = nextId('svg');
    const newLayer: LayerBase = {
      id,
      name: formatSymbolLabel(graphic.name),
      kind: 'icon',
      visible: true,
      graphic,
    };
    const parts = graphic.viewBox.trim().split(/[\s,]+/).map(Number);
    const vbW = parts[2] > 0 ? parts[2] : graphic.rawWidth ?? 68;
    const vbH = parts[3] > 0 ? parts[3] : graphic.rawHeight ?? 68;
    const maxSide = 96;
    const scale = maxSide / Math.max(vbW, vbH, 1);
    const defaults = {
      ...createIconDefaults(),
      width: Math.max(24, Math.round(vbW * scale)),
      height: Math.max(24, Math.round(vbH * scale)),
    };
    setProject(prev => ({
      ...prev,
      layers: [...prev.layers, newLayer],
      states: prev.states.map(s =>
        s.isBase ? { ...s, layers: { ...s.layers, [id]: defaults } } : s,
      ),
    }));
    setSelection({ type: 'layer', id });
  }

  function handleTogglePreserveSvgColors(layerId: string) {
    setProject(prev => ({
      ...prev,
      layers: prev.layers.map(l => {
        if (l.id !== layerId || !l.graphic) return l;
        return {
          ...l,
          graphic: {
            ...l.graphic,
            preserveColors: !l.graphic.preserveColors,
          },
        };
      }),
    }));
  }

  function handleToggleVisibility(layerId: string) {
    setProject(prev => ({
      ...prev,
      layers: prev.layers.map(l =>
        l.id === layerId ? { ...l, visible: !l.visible } : l,
      ),
    }));
  }

  function handleDeleteLayer(layerId: string) {
    setProject(prev => {
      const nextLayers = prev.layers.filter(l => l.id !== layerId);
      const nextStates = prev.states.map(s => {
        if (!s.layers[layerId]) return s;
        const copy = { ...s.layers };
        delete copy[layerId];
        return { ...s, layers: copy };
      });
      return { ...prev, layers: nextLayers, states: nextStates };
    });
    setSelection(prev =>
      prev.type === 'layer' && prev.id === layerId ? { type: 'root' } : prev,
    );
  }

  function handleRenameLayer(layerId: string, name: string) {
    setProject(prev => ({
      ...prev,
      layers: prev.layers.map(l => (l.id === layerId ? { ...l, name } : l)),
    }));
  }

  function handleMoveOrder(layerId: string, direction: -1 | 1) {
    setProject(prev => {
      const idx = prev.layers.findIndex(l => l.id === layerId);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= prev.layers.length) return prev;
      const nextLayers = [...prev.layers];
      const [item] = nextLayers.splice(idx, 1);
      nextLayers.splice(target, 0, item);
      return { ...prev, layers: nextLayers };
    });
  }

  function handleAddState() {
    const id = nextId('state');
    const current = project.states[stateIndex] ?? project.states[0];
    const clonedLayers: Record<string, Partial<LayerProps>> = {};
    if (!current.isBase) {
      for (const [k, v] of Object.entries(current.layers)) {
        clonedLayers[k] = { ...v };
      }
    }
    const newState = {
      id,
      name: `State ${project.states.length + 1}`,
      interactions: [],
      root: current.isBase ? {} : { ...current.root },
      layers: clonedLayers,
    };
    const nextIndex = project.states.length;
    setProject(prev => ({ ...prev, states: [...prev.states, newState] }));
    setStateIndex(nextIndex);
  }

  function handleDeleteState(stateId: string) {
    setProject(prev => {
      const idx = prev.states.findIndex(s => s.id === stateId);
      if (idx <= 0 || prev.states[idx]?.isBase) return prev;
      const nextStates = prev.states
        .filter(s => s.id !== stateId)
        .map(s =>
          s.interactions
            ? {
                ...s,
                interactions: s.interactions.filter(i => i.destinationStateId !== stateId),
              }
            : s,
        );
      setStateIndex(curr =>
        curr >= nextStates.length ? nextStates.length - 1 : curr === idx ? 0 : curr,
      );
      return { ...prev, states: nextStates };
    });
  }

  function handleChangeMotionEngine(engine: MotionEngine) {
    setProject(prev => ({ ...prev, motionEngine: engine }));
  }

  function handleRenameState(stateId: string, rawName: string): StateNameValidation {
    const check = validateStateName(project.states, stateId, rawName);
    if (!check.ok) return check;
    setProject(prev => {
      const safe = validateStateName(prev.states, stateId, check.name);
      if (!safe.ok) return prev;
      return {
        ...prev,
        states: prev.states.map(s => (s.id === stateId ? { ...s, name: safe.name } : s)),
      };
    });
    return check;
  }

  function handleUpdateStateInteractions(stateId: string, interactions: StateInteraction[]) {
    setProject(prev => ({
      ...prev,
      states: prev.states.map(s => (s.id === stateId ? { ...s, interactions } : s)),
    }));
  }

  function loadComponentSnapshot(
    id: string,
    nextProject: ComponentProject,
    nextStateIndex: number,
    initialStatus?: SaveStatus,
  ) {
    const safeIdx = Math.max(0, Math.min(nextStateIndex, nextProject.states.length - 1));
    setActiveComponentIdState(id);
    if (initialStatus) setSaveStatus(initialStatus);
    setProject(nextProject);
    setStateIndex(safeIdx);
    setTitleDraft(nextProject.fileName);
    setEditingTitle(false);
    setPreview(false);
    setEnteringLayerIds([]);
    setSelection(nextProject.layers[0] ? { type: 'layer', id: nextProject.layers[0].id } : { type: 'root' });
  }

  function handleNewComponent() {
    flushPendingSave();
    loadComponentSnapshot(createComponentId(), createInitialProject(), 0, 'unsaved');
  }

  function handleDuplicateSaved(id: string) {
    const { saved, created } = duplicateSavedComponentEntry(id);
    setSavedEntries(saved);
    if (created) {
      loadComponentSnapshot(created.id, created.project, 0);
    }
  }

  function handleDeleteSaved(id: string) {
    const remaining = deleteSavedComponentEntry(id);
    setSavedEntries(remaining);
    if (id === activeId) {
      handleNewComponent();
    }
  }

  function setActiveComponentIdState(id: string) {
    setActiveComponentId(id);
    setActiveId(id);
  }

  function setMode(value: boolean) {
    if (value) setEnteringLayerIds([]);
    setPreview(value);
  }

  function handleLayerEnterComplete(layerId: string) {
    setEnteringLayerIds(prev => (prev.includes(layerId) ? prev.filter(id => id !== layerId) : prev));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (preview || iconsModal.open || svgModalOpen || exportModalOpen || savedModalOpen) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const step = e.shiftKey ? 10 : 1;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowUp') dy = step;
    else if (e.key === 'ArrowDown') dy = -step;
    else return;

    e.preventDefault();
    const baseState = project.states[0];
    const currState = project.states[stateIndex] ?? baseState;

    if (selection.type === 'root') {
      const currX = currState.root.x ?? baseState.root.x ?? 0;
      const currY = currState.root.y ?? baseState.root.y ?? 0;
      moveRoot({ x: currX + dx, y: currY + dy });
    } else {
      const currL = {
        ...(baseState.layers[selection.id] ?? {}),
        ...(currState.isBase ? {} : currState.layers[selection.id] ?? {}),
      };
      transformLayer(selection.id, {
        x: (currL.x ?? 0) + dx,
        y: (currL.y ?? 0) + dy,
      });
    }
  }

  const replacingLayer =
    iconsModal.open && iconsModal.mode === 'replace'
      ? project.layers.find(l => l.id === iconsModal.layerId)
      : undefined;

  const hasDraftTitleEdit = editingTitle && (titleDraft.trim() || 'Untitled') !== project.fileName;
  const effectiveSaveStatus: SaveStatus =
    hasDraftTitleEdit && saveStatus !== 'error' ? 'unsaved' : saveStatus;

  const saveStatusMeta: Record<SaveStatus, { text: string; a11y: string; title: string }> = {
    saved: {
      text: 'Saved',
      a11y: `Saved components (${savedEntries.length}), saved`,
      title: 'All changes saved locally — open Saved Components',
    },
    saving: {
      text: 'Saving',
      a11y: `Saved components (${savedEntries.length}), saving`,
      title: 'Saving changes locally…',
    },
    unsaved: {
      text: 'Unsaved',
      a11y: `Saved components (${savedEntries.length}), unsaved`,
      title: 'Not yet saved locally — open Saved Components',
    },
    error: {
      text: 'Save failed',
      a11y: `Saved components (${savedEntries.length}), save failed`,
      title: 'Could not save to browser storage — open Saved Components',
    },
  };
  const currentSaveMeta = saveStatusMeta[effectiveSaveStatus];

  return (
    <main
      id="main"
      tabIndex={-1}
      className="editor-page is-fullscreen"
      onKeyDown={handleKeyDown}
    >
      <section className="workbench is-fullscreen" aria-label="Component playground">
        <div className="workbar">
          <div className="workbar-left">
            <span className="file-icon" aria-hidden="true">
              <EditorGlyph name="file" size={18} />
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
                  if (e.key === 'Enter') commitFileName();
                  if (e.key === 'Escape') {
                    setTitleDraft(project.fileName);
                    setEditingTitle(false);
                  }
                }}
              />
            ) : (
              <button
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
                <EditorGlyph name="edit" size={14} className="file-edit-hint" />
              </button>
            )}
            <button
              type="button"
              className="tool-chip workbar-new-btn"
              aria-label="New component"
              title="Start a fresh empty drawing board"
              onClick={handleNewComponent}
            >
              <EditorGlyph name="add" size={13} />
              <span>New</span>
            </button>
            <button
              type="button"
              className="tool-chip save-status-btn"
              data-save-status={effectiveSaveStatus}
              aria-label={currentSaveMeta.a11y}
              title={currentSaveMeta.title}
              onClick={() => {
                flushPendingSave();
                setSavedModalOpen(true);
              }}
            >
              {effectiveSaveStatus === 'saving' ? (
                <span className="save-spinner" aria-hidden="true" />
              ) : (
                <EditorGlyph
                  name={
                    effectiveSaveStatus === 'saved'
                      ? 'check'
                      : effectiveSaveStatus === 'error'
                        ? 'error'
                        : 'draft'
                  }
                  size={14}
                />
              )}
              <span>{currentSaveMeta.text}</span>
            </button>
          </div>

          <div className="workbar-center">
            {!preview && (
              <>
                <button
                  type="button"
                  className="workbar-tool-btn"
                  aria-label="Add shape"
                  onClick={() => setShapeModalOpen(true)}
                >
                  <EditorGlyph name="square" size={15} />
                  <span>Add shape</span>
                </button>
                <button
                  type="button"
                  className="workbar-tool-btn"
                  aria-label="Icons"
                  onClick={() => setIconsModal({ open: true, mode: 'add' })}
                >
                  <EditorGlyph name="interests" size={15} />
                  <span>Icons</span>
                </button>
                <button
                  type="button"
                  className="workbar-tool-btn"
                  aria-label="Import SVG"
                  onClick={() => setSvgModalOpen(true)}
                >
                  <EditorGlyph name="upload" size={15} />
                  <span>Import SVG</span>
                </button>
              </>
            )}
          </div>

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
                      <EditorGlyph name="design" size={16} />
                      <span>Design</span>
                    </>
                  ),
                },
                {
                  value: 'preview',
                  label: (
                    <>
                      <EditorGlyph name="play" size={16} />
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
              onClick={() => {
                flushPendingSave();
                setExportModalOpen(true);
              }}
            >
              <EditorGlyph name="code" size={16} />
              <span>Export code</span>
            </button>
          </div>
        </div>

        <div className="workbody">
          <LayerPanel
            fileName={project.fileName}
            layers={project.layers}
            selection={selection}
            preview={preview}
            onSelect={setSelection}
            onToggleVisibility={handleToggleVisibility}
            onDeleteLayer={handleDeleteLayer}
            onRenameLayer={handleRenameLayer}
          />

          <CanvasStage
            layers={project.layers}
            states={project.states}
            stateIndex={stateIndex}
            previewStateIndex={previewStateIndex}
            preview={preview}
            selection={selection}
            selectedInPreview={machine.isSelected}
            motionEngine={motionEngine}
            activeTransition={machine.activeTransition}
            previewHandlers={machine.handlers}
            enteringLayerIds={enteringLayerIds}
            onLayerEnterComplete={handleLayerEnterComplete}
            onSelect={setSelection}
            onSelectState={setStateIndex}
            onEditStatePrototype={idx => {
              setStateIndex(idx);
              setInspectorTab('prototype');
            }}
            onAddState={handleAddState}
            onRenameState={handleRenameState}
            onDeleteState={handleDeleteState}
            onMoveRoot={moveRoot}
            onTransformLayer={transformLayer}
          />

          <PropertiesPanel
            preview={preview}
            inspectorTab={inspectorTab}
            onChangeInspectorTab={setInspectorTab}
            motionEngine={motionEngine}
            onChangeMotionEngine={handleChangeMotionEngine}
            states={project.states}
            stateIndex={stateIndex}
            layers={project.layers}
            selection={selection}
            liveState={liveState}
            pausedInPreview={machine.paused}
            onUpdateRoot={updateRoot}
            onResetRoot={resetRoot}
            onUpdateLayer={updateLayerProp}
            onResetLayer={resetLayerProp}
            onMoveOrder={handleMoveOrder}
            onChangeShapeType={handleChangeShapeType}
            onOpenIconsForLayer={layerId =>
              setIconsModal({ open: true, mode: 'replace', layerId })
            }
            onTogglePreserveSvgColors={handleTogglePreserveSvgColors}
            onRenameState={handleRenameState}
            onUpdateStateInteractions={handleUpdateStateInteractions}
          />
        </div>

        {handoffNotice && (
          <div className="template-handoff-toast" role="status">
            <span>{handoffNotice}</span>
            <button
              type="button"
              className="tool-chip"
              onClick={() => {
                flushPendingSave();
                setSavedModalOpen(true);
              }}
            >
              Saved ({savedEntries.length})
            </button>
            <button
              type="button"
              className="layer-mini-btn"
              aria-label="Dismiss template notice"
              onClick={() => setHandoffNotice(null)}
            >
              <EditorGlyph name="close" size={14} />
            </button>
          </div>
        )}
      </section>

      <ShapeModal
        open={shapeModalOpen}
        lastSelectedType={lastShapeType}
        onSelect={handleAddShape}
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

      <SavedComponentsModal
        open={savedModalOpen}
        activeId={activeId}
        entries={savedEntries}
        onSelectEntry={entry =>
          loadComponentSnapshot(entry.id, entry.project, entry.stateIndex ?? 0)
        }
        onNewComponent={handleNewComponent}
        onDuplicateEntry={handleDuplicateSaved}
        onDeleteEntry={handleDeleteSaved}
        onClose={() => setSavedModalOpen(false)}
      />

      {exportModalOpen && <ExportModal
        open
        project={project}
        onChangeMotionEngine={handleChangeMotionEngine}
        onExport={format => {
          pendingSaveRef.current = null;
          const result = persistActiveComponent(activeId, project, stateIndex, {
            forceSave: true,
            exportedFormat: format,
          });
          setSavedEntries(result.entries);
          setSaveStatus(result.status);
        }}
        onClose={() => setExportModalOpen(false)}
      />}
    </main>
  );
}
