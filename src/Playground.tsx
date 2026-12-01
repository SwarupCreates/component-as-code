import React, { useRef, useState } from 'react';
import { CanvasStage } from './playground/CanvasStage';
import { createIconDefaults, createInitialProject } from './playground/defaults';
import { EditorGlyph } from './playground/EditorIcons';
import { ExportModal } from './playground/ExportModal';
import { IconsModal } from './playground/IconsModal';
import { LayerPanel } from './playground/LayerPanel';
import { PropertiesPanel } from './playground/PropertiesPanel';
import { SvgImportModal } from './playground/SvgImportModal';
import {
  type ComponentProject,
  type LayerBase,
  type LayerProps,
  type RootProps,
  type Selection,
  type SvgGraphic,
} from './playground/types';

function formatSymbolLabel(name: string): string {
  const spaced = name.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export default function Playground() {
  const [project, setProject] = useState<ComponentProject>(createInitialProject);
  const [stateIndex, setStateIndex] = useState(0);
  const [selection, setSelection] = useState<Selection>({ type: 'layer', id: 'layer-card' });
  const [preview, setPreview] = useState(false);
  const [over, setOver] = useState(false);
  const [selectedInPreview, setSelectedInPreview] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('Untitled');
  const [iconsModal, setIconsModal] = useState<
    { open: false } | { open: true; mode: 'add' } | { open: true; mode: 'replace'; layerId: string }
  >({ open: false });
  const [svgModalOpen, setSvgModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const idCounter = useRef(1);
  function nextId(prefix: string): string {
    idCounter.current += 1;
    return `${prefix}-${Date.now().toString(36)}-${idCounter.current}`;
  }

  const hoverIndex = project.states.findIndex(s => s.name.toLowerCase() === 'hover');
  const selectedIndex = project.states.findIndex(s => s.name.toLowerCase() === 'selected');
  const previewStateIndex =
    selectedInPreview && selectedIndex !== -1
      ? selectedIndex
      : over && hoverIndex !== -1
        ? hoverIndex
        : 0;
  const liveState = project.states[previewStateIndex] ?? project.states[0];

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

  function handleAddShape() {
    const id = nextId('shape');
    const shapeCount = project.layers.filter(l => l.kind === 'shape').length + 1;
    const newLayer: LayerBase = {
      id,
      name: `Rectangle ${shapeCount}`,
      kind: 'shape',
      visible: true,
    };
    const defaults: LayerProps = {
      x: 0,
      y: 0,
      width: 112,
      height: 112,
      rotation: 0,
      scale: 1,
      fill: '#f4e3d4',
      fillOpacity: 1,
      stroke: '#963d22',
      strokeOpacity: 1,
      strokeWidth: 2,
      cornerRadius: 20,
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
    setSelection({ type: 'layer', id });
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
    const defaults = createIconDefaults();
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
      const nextStates = prev.states.filter(s => s.id !== stateId);
      setStateIndex(curr =>
        curr >= nextStates.length ? nextStates.length - 1 : curr === idx ? 0 : curr,
      );
      return { ...prev, states: nextStates };
    });
  }

  function setMode(value: boolean) {
    setPreview(value);
    setOver(false);
    setSelectedInPreview(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (preview || iconsModal.open || svgModalOpen || exportModalOpen) return;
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
          </div>

          <div className="workbar-actions">
            {!preview && (
              <>
                <button
                  type="button"
                  className="workbar-tool-btn"
                  onClick={handleAddShape}
                >
                  <EditorGlyph name="square" size={15} />
                  <span>Add shape</span>
                </button>
                <button
                  type="button"
                  className="workbar-tool-btn"
                  onClick={() => setIconsModal({ open: true, mode: 'add' })}
                >
                  <EditorGlyph name="interests" size={15} />
                  <span>Icons</span>
                </button>
                <button
                  type="button"
                  className="workbar-tool-btn"
                  onClick={() => setSvgModalOpen(true)}
                >
                  <EditorGlyph name="upload" size={15} />
                  <span>Import SVG</span>
                </button>
              </>
            )}

            <div className="mode-switch" role="group" aria-label="Editor mode">
              <button
                type="button"
                aria-pressed={!preview}
                onClick={() => setMode(false)}
              >
                <EditorGlyph name="design" size={16} />
                <span>Design</span>
              </button>
              <button
                type="button"
                aria-pressed={preview}
                onClick={() => setMode(true)}
              >
                <EditorGlyph name="play" size={16} />
                <span>Preview</span>
              </button>
            </div>

            <button
              type="button"
              className="export-code-btn"
              onClick={() => setExportModalOpen(true)}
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
            onAddShape={handleAddShape}
            onOpenIcons={() => setIconsModal({ open: true, mode: 'add' })}
            onOpenSvgImport={() => setSvgModalOpen(true)}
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
            over={over}
            selectedInPreview={selectedInPreview}
            onSelect={setSelection}
            onSelectState={setStateIndex}
            onAddState={handleAddState}
            onDeleteState={handleDeleteState}
            onMoveRoot={moveRoot}
            onTransformLayer={transformLayer}
            onPreviewPointerEnter={isTouch => {
              if (!isTouch) setOver(true);
            }}
            onPreviewPointerLeave={() => setOver(false)}
            onPreviewFocus={() => setOver(true)}
            onPreviewBlur={() => setOver(false)}
            onPreviewToggleSelected={() => setSelectedInPreview(prev => !prev)}
          />

          <PropertiesPanel
            preview={preview}
            states={project.states}
            stateIndex={stateIndex}
            layers={project.layers}
            selection={selection}
            liveStateName={liveState.name}
            onUpdateRoot={updateRoot}
            onResetRoot={resetRoot}
            onUpdateLayer={updateLayerProp}
            onResetLayer={resetLayerProp}
            onMoveOrder={handleMoveOrder}
            onOpenIconsForLayer={layerId =>
              setIconsModal({ open: true, mode: 'replace', layerId })
            }
            onTogglePreserveSvgColors={handleTogglePreserveSvgColors}
          />
        </div>
      </section>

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

      <ExportModal
        open={exportModalOpen}
        project={project}
        onClose={() => setExportModalOpen(false)}
      />
    </main>
  );
}
