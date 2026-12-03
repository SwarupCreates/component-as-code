import { LayoutControls } from './LayoutControls';
import type { LayoutAction, LayoutReference } from './layoutActions';
import React, { useEffect, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { ColorSpectrumPicker } from '../components/ColorSpectrumPicker';
import { EyedropperButton } from '../components/EyedropperButton';
import { Icon } from '../components/Icon';
import {
  getGroupChildren,
  getLayerMap,
  getSiblingLayers,
  getTopmostSelectedIds,
} from './hierarchy';
import { transitionSummary } from './motionMath';
import { PrototypePanel } from './PrototypePanel';
import { SelectionColorsSection } from './SelectionColorsSection';
import { resolveSvgAppearance } from './svgPaint';
import { resolveStrokeTrim } from './strokeTrim';
import { addGradientStop, defaultGradient, editGradientStop, gradientStopId, type PaintChannel } from './nativePaint';
import {
  SHAPE_CATEGORIES,
  SHAPE_DEFINITIONS,
  getShapeDefinition,
  isBoxShape,
  resolveShapeLayerProps,
  resolveShapeType,
} from './shapes';
import { resolveStateInteractions } from './useStateMachine';
import { isValidSubpath, moveBezierHandle, pathTopology, setHandleMode } from './vectorPath';
import type { PointEditSelection } from './useVectorPointEditor';
import {
  clamp,
  isLayerOverridden,
  isRootOverridden,
  normalizeHex,
  resolveLayerFillPaint,
  resolveLayerProps,
  resolveLayerStrokePaint,
  resolveRootProps,
  type ComponentState,
  type LayerBase,
  type LayerProps,
  type MotionEngine,
  type NativeGradient,
  type RootProps,
  type Selection,
  type ShapeType,
  type StateInteraction,
  type StateNameValidation,
  type StrokeLinecap,
  type StrokePattern,
  type StrokeLinejoin,
  type SvgEditMode,
  type VectorPaint,
  type VectorGeometry,
  type VectorPathLayer,
  type BezierAnchor,
  type HandleMode,
} from './types';

export type InspectorTab = 'design' | 'prototype';

type PropertiesPanelProps = {
  pointEdit: PointEditSelection | null;
  onCommitVectorGeometry: (id: string, geometry: VectorGeometry, label: string) => void;
  onSetVectorGeometryScope: (id: string, stateSpecific: boolean) => void;
  onStartPointEdit: (id: string) => void;
  onDeleteVectorAnchors: (ids: string[]) => void;
  onRenameLayer: (id: string, name: string) => void;
  preview: boolean;
  inspectorTab: InspectorTab;
  onChangeInspectorTab: (tab: InspectorTab) => void;
  motionEngine: MotionEngine;
  onChangeMotionEngine: (engine: MotionEngine) => void;
  states: ComponentState[];
  stateIndex: number;
  gradientChannel: PaintChannel | null;
  onGradientChannel: (layerId: string, channel: PaintChannel | null) => void;
  layers: LayerBase[];
  selection: Selection;
  liveState: ComponentState;
  pausedInPreview: boolean;
  onUpdateRoot: <K extends keyof RootProps>(prop: K, value: RootProps[K]) => void;
  onResetRoot: <K extends keyof RootProps>(prop: K) => void;
  onUpdateLayer: <K extends keyof LayerProps>(
    layerId: string,
    prop: K,
    value: LayerProps[K],
  ) => void;
  onPatchLayer: (layerId: string, patch: Partial<LayerProps>) => void;
  onLayoutAction: (action: LayoutAction, reference: LayoutReference, label: string) => boolean;
  onBatchPatchLayers: (layerIds: string[], patch: Partial<LayerProps>) => void;
  onResetLayer: <K extends keyof LayerProps>(layerId: string, prop: K) => void;
  onMoveOrder: (layerId: string, direction: -1 | 1) => void;
  onReparentOut?: (layerId: string) => void;
  onGroupSelection: () => void;
  onUngroupSelection: (groupIds?: string[]) => void;
  onChangeShapeType: (layerId: string, shapeType: ShapeType) => void;
  onOpenIconsForLayer: (layerId: string) => void;
  onSetSvgEditMode: (layerId: string, mode: SvgEditMode) => void;
  onUpdateSvgSlotPaint: (layerId: string, slotId: string, paint: VectorPaint) => void;
  onResetSvgSlotPaint: (layerId: string, slotId: string) => void;
  onResetAllSvgSlotPaints: (layerId: string) => void;
  onRenameState: (stateId: string, name: string) => StateNameValidation;
  onUpdateStateInteractions: (stateId: string, interactions: StateInteraction[], historyLabel?: string) => void;
};

function OverrideTag({
  overridden,
  label,
  onReset,
}: {
  overridden: boolean;
  label: string;
  onReset: () => void;
}) {
  if (!overridden) return null;
  return (
    <button
      type="button"
      className="override-reset"
      title={`Reset ${label} to Default`}
      aria-label={`Reset ${label} to Default`}
      onClick={onReset}
    >
      <span className="override-dot" aria-hidden="true" />
      <span>Edited</span>
      <Icon name="reset" size={12} />
    </button>
  );
}

function NumberInput({
  label,
  value,
  mixed = false,
  min,
  max,
  step = 1,
  unit,
  overridden = false,
  onReset,
  onChange,
}: {
  label: string;
  value: number;
  mixed?: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  overridden?: boolean;
  onReset?: () => void;
  onChange: (value: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(mixed ? '' : String(value));

  useEffect(() => {
    if (!focused) setDraft(mixed ? '' : String(value));
  }, [value, mixed, focused]);

  return (
    <label className={'prop-num-field' + (overridden ? ' is-overridden' : '')}>
      <span className="prop-num-label">
        <span>{label}</span>
        {overridden && onReset && (
          <button
            type="button"
            className="prop-mini-reset"
            title={`Reset ${label} to Default`}
            aria-label={`Reset ${label} to Default`}
            onClick={e => {
              e.preventDefault();
              onReset();
            }}
          >
            <Icon name="reset" size={11} />
          </button>
        )}
      </span>
      <span className="prop-num-wrap">
        <input
          type="number"
          aria-label={label}
          placeholder={mixed ? 'Mixed' : undefined}
          value={focused ? draft : mixed ? '' : Number.isFinite(value) ? value : 0}
          min={min}
          max={max}
          step={step}
          onFocus={e => {
            setFocused(true);
            setDraft(mixed ? '' : String(value));
            e.currentTarget.select();
          }}
          onChange={e => {
            const raw = e.target.value;
            setDraft(raw);
            if (raw.trim() === '' || raw === '-') return;
            const next = Number(raw);
            if (!Number.isFinite(next)) return;
            const bounded =
              min !== undefined && max !== undefined ? clamp(next, min, max) : next;
            onChange(bounded);
          }}
          onBlur={() => {
            setFocused(false);
            const next = Number(draft);
            if (draft.trim() !== '' && Number.isFinite(next)) {
              const bounded =
                min !== undefined && max !== undefined ? clamp(next, min, max) : next;
              onChange(bounded);
              setDraft(String(bounded));
            } else {
              setDraft(String(value));
            }
          }}
        />
        {unit && <span className="prop-unit">{unit}</span>}
      </span>
    </label>
  );
}

function SliderField({
  label,
  value,
  display,
  min,
  max,
  step,
  disabled = false,
  overridden = false,
  onReset,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  overridden?: boolean;
  onReset?: () => void;
  onChange: (value: number) => void;
}) {
  return (
    <div className={'prop-slider-field' + (disabled ? ' is-disabled' : '')}>
      <div className="prop-slider-head">
        <span>{label}</span>
        <div className="prop-slider-meta">
          {onReset && (
            <OverrideTag overridden={overridden} label={label} onReset={onReset} />
          )}
          <output>{display}</output>
        </div>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function NativeGradientEditor({ channel, paint, seed, onChange, onReset, active, onActivate, onDeactivate }: {
  channel: PaintChannel;
  paint: VectorPaint;
  seed: string;
  onChange: (paint: VectorPaint) => void;
  onReset?: () => void;
  active: boolean;
  onActivate: () => void;
  onDeactivate: () => void;
}) {
  const title = channel === 'fill' ? 'Fill' : 'Stroke';
  const definition = paint.kind === 'gradient' ? paint.definition : undefined;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const activeDrag = useRef<{ id: string; start: number; pointerId: number } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const patch = (next: NativeGradient, opacity = paint.kind === 'none' ? 1 : paint.opacity) =>
    onChange({ kind: 'gradient', gradientId: channel, opacity, definition: next });
  const editStop = (id: string, change: Partial<NativeGradient['stops'][number]>) => {
    if (definition) patch(editGradientStop(definition, id, change));
  };
  const addStop = (offset: number) => {
    if (!definition || definition.stops.length >= 16) return;
    const id = crypto.randomUUID();
    patch(addGradientStop(definition, offset, id));
    setSelectedId(id);
    onActivate();
  };
  const stopOffset = (event: React.PointerEvent | React.MouseEvent) => {
    const rect = strip.current?.getBoundingClientRect();
    return rect?.width ? clamp((event.clientX - rect.left) / rect.width, 0, 1) : 0.5;
  };
  const stops = definition?.stops.map((stop, index) => {
    const id = gradientStopId(stop, index);
    return { ...stop, id, index, offset: activeDrag.current?.id === id ? dragOffset ?? stop.offset : stop.offset };
  }) ?? [];
  const selected = stops.find(stop => stop.id === selectedId) ?? stops[0];
  const swatch = [...stops].sort((a, b) => a.offset - b.offset)
    .map(stop => normalizeHex(stop.color) + Math.round(clamp(stop.opacity, 0, 1) * 255).toString(16).padStart(2, '0') + ' ' + stop.offset * 100 + '%')
    .join(', ');
  return <div className="prop-group">
    <label className="proto-row">
      <span className="proto-row-label">{title} paint</span>
      <select className="proto-select" aria-label={title + ' paint type'} value={definition?.kind ?? paint.kind}
        onChange={e => {
          const value = e.target.value;
          if (value === 'none') onChange({ kind: 'none' });
          else if (value === 'solid') onChange({ kind: 'solid', color: normalizeHex(seed), opacity: paint.kind === 'none' ? 1 : paint.opacity });
          else if (value === 'linear' || value === 'radial') {
            patch({ ...(definition ?? defaultGradient(value, seed)), kind: value });
            onActivate();
          }
        }}>
        <option value="none">None</option><option value="solid">Solid</option>
        <option value="linear">Linear gradient</option><option value="radial">Radial gradient</option>
      </select>
    </label>
    {onReset && <OverrideTag overridden label={title + ' paint'} onReset={onReset} />}
    {definition && <>
      <button type="button" className="tool-chip" aria-pressed={active}
        onClick={active ? onDeactivate : onActivate}>Edit {channel} gradient on canvas</button>
      <div className="gradient-stop-strip" ref={strip} role="group" aria-label={title + ' gradient stops'}
        style={{ backgroundImage: 'linear-gradient(90deg, ' + swatch + ')' }}
        onClick={e => { if (e.target === e.currentTarget) addStop(stopOffset(e)); }}>
        {stops.map(stop => <button type="button" key={stop.id} className="gradient-stop-handle"
          aria-label={title + ' stop ' + (stop.index + 1)} aria-pressed={stop.id === selected?.id}
          style={{ left: stop.offset * 100 + '%', backgroundColor: normalizeHex(stop.color) }}
          onClick={() => { setSelectedId(stop.id); onActivate(); }}
          onPointerDown={e => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            activeDrag.current = { id: stop.id, start: e.clientX, pointerId: e.pointerId };
          }}
          onPointerMove={e => {
            if (activeDrag.current?.pointerId === e.pointerId && Math.abs(e.clientX - activeDrag.current.start) > 2) {
              setDragOffset(stopOffset(e));
            }
          }}
          onPointerUp={e => {
            if (activeDrag.current?.pointerId !== e.pointerId) return;
            if (dragOffset !== null || Math.abs(e.clientX - activeDrag.current.start) > 2) editStop(stop.id, { offset: stopOffset(e) });
            activeDrag.current = null;
            setDragOffset(null);
          }}
          onLostPointerCapture={() => { activeDrag.current = null; setDragOffset(null); }} />)}
      </div>
      <div className="prop-grid-2">
        {(definition.kind === 'linear' ? ['x1', 'y1', 'x2', 'y2'] as const : ['cx', 'cy', 'r'] as const).map(key =>
          <label className="proto-inline-field" key={key}>
            <span className="proto-inline-label">{key === 'r' ? 'Radius' : key.toUpperCase()} %</span>
            <input type="number" min={0} max={100} aria-label={title + ' gradient ' + key}
              value={Math.round(definition[key] * 100)}
              onChange={e => {
                const value = e.currentTarget.valueAsNumber;
                if (Number.isFinite(value)) patch({ ...definition, [key]: clamp(value / 100, 0, 1) });
              }} />
          </label>,
        )}
      </div>
      <SliderField label={title + ' gradient opacity'} min={0} max={100} step={1}
        value={Math.round((paint.kind === 'gradient' ? paint.opacity : 1) * 100)}
        display={Math.round((paint.kind === 'gradient' ? paint.opacity : 1) * 100) + '%'}
        onChange={value => patch(definition, value / 100)} />
      {selected && <fieldset className="proto-timing-fields" key={selected.id}>
        <legend>{title} stop {selected.index + 1}</legend>
        <ColorOpacityField title={title + ' stop ' + (selected.index + 1)} color={selected.color} opacity={selected.opacity} nativeColorInput
          onColorChange={color => editStop(selected.id, { color })}
          onOpacityChange={opacity => editStop(selected.id, { opacity })} />
        <label className="proto-inline-field">
          <span className="proto-inline-label">Position %</span>
          <input type="number" min={0} max={100} aria-label={title + ' stop ' + (selected.index + 1) + ' position'}
            value={Math.round(selected.offset * 100)}
            onChange={e => {
              const value = e.currentTarget.valueAsNumber;
              if (Number.isFinite(value)) editStop(selected.id, { offset: clamp(value / 100, 0, 1) });
            }} />
        </label>
        <button type="button" className="tool-chip" disabled={stops.length <= 2}
          onClick={() => {
            const nextStops = stops.filter(stop => stop.id !== selected.id);
            setSelectedId(nextStops[Math.max(0, selected.index - 1)].id);
            patch({ ...definition, stops: nextStops.map(({ id, offset, color, opacity }) => ({ id, offset, color, opacity })) });
          }}>Remove {channel} stop {selected.index + 1}</button>
      </fieldset>}
      <button type="button" className="tool-chip" disabled={stops.length >= 16} onClick={() => addStop(0.5)}>Add {channel} stop</button>
    </>}
  </div>;
}

function ColorOpacityField({
  title,
  color,
  opacity,
  isNone = false,
  allowNone = false,
  nativeColorInput = false,
  colorOverridden = false,
  opacityOverridden = false,
  onColorChange,
  onOpacityChange,
  onToggleNone,
  onResetColor,
  onResetOpacity,
}: {
  title: string;
  color: string;
  opacity: number;
  isNone?: boolean;
  allowNone?: boolean;
  nativeColorInput?: boolean;
  colorOverridden?: boolean;
  opacityOverridden?: boolean;
  onColorChange: (hex: string) => void;
  onOpacityChange: (alpha: number) => void;
  onToggleNone?: (makeNone: boolean) => void;
  onResetColor?: () => void;
  onResetOpacity?: () => void;
}) {
  const safeHex = normalizeHex(color);
  const [hexFocused, setHexFocused] = useState(false);
  const [hexDraft, setHexDraft] = useState(isNone ? 'none' : safeHex);
  const [spectrumOpen, setSpectrumOpen] = useState(false);
  useEffect(() => {
    if (!hexFocused) {
      setHexDraft(isNone ? 'none' : safeHex);
    }
  }, [isNone, safeHex, hexFocused]);

  const pct = isNone ? 0 : Math.round(opacity * 100);
  const displayedHex = hexFocused ? hexDraft : isNone ? 'none' : safeHex;

  return (
    <div className="prop-group">
      <div className="prop-group-head">
        <h5>{title}</h5>
        <div className="prop-group-head-actions">
          {allowNone && onToggleNone && (
            <button
              type="button"
              className={'none-paint-btn' + (isNone ? ' is-active' : '')}
              aria-label={`Set ${title} to none`}
              aria-pressed={isNone}
              title={isNone ? `Enable ${title.toLowerCase()} color` : `Set ${title.toLowerCase()} to none`}
              onClick={() => onToggleNone(!isNone)}
            >
              None
            </button>
          )}
          {onResetColor && <OverrideTag
            overridden={colorOverridden}
            label={`${title} color`}
            onReset={onResetColor}
          />}
        </div>
      </div>

      <div className="color-hex-row">
        <button
          type="button"
          className={
            'swatch-picker swatch-picker-btn' +
            (isNone ? ' is-none' : '') +
            (spectrumOpen ? ' is-open' : '')
          }
          title={`Open ${title.toLowerCase()} color spectrum`}
          aria-label={nativeColorInput ? `Open ${title.toLowerCase()} color spectrum` : `${title} color`}
          aria-expanded={spectrumOpen}
          style={isNone ? undefined : { backgroundColor: safeHex }}
          onClick={() => setSpectrumOpen(open => !open)}
        />
        <input
          type="text"
          className={'hex-input' + (isNone ? ' is-none-text' : '')}
          aria-label={`${title} hex value`}
          value={displayedHex}
          maxLength={7}
          onFocus={e => {
            setHexFocused(true);
            setHexDraft(isNone ? 'none' : safeHex);
            e.currentTarget.select();
          }}
          onChange={e => {
            const v = e.target.value;
            setHexDraft(v);
            if (allowNone && onToggleNone && v.trim().toLowerCase() === 'none') {
              onToggleNone(true);
              return;
            }
            if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
              const formatted = v.trim().startsWith('#') ? v.trim() : '#' + v.trim();
              onColorChange(formatted.toLowerCase());
            }
          }}
          onBlur={() => {
            setHexFocused(false);
            setHexDraft(isNone ? 'none' : safeHex);
          }}
        />
        {nativeColorInput && <input type="color" className="gradient-native-color"
          aria-label={title + ' color'} value={safeHex} onChange={event => onColorChange(event.target.value)} />}
        <EyedropperButton
          label={title}
          compact
          onPick={nextHex => onColorChange(nextHex)}
        />
        <span className="opacity-pill">{isNone ? 'None' : `${pct}%`}</span>
      </div>

      {spectrumOpen && (
        <div className="prop-spectrum-popover">
          <ColorSpectrumPicker
            label={title}
            value={safeHex}
            showHexInput={false}
            showEyedropper={false}
            onChange={nextHex => onColorChange(nextHex)}
          />
        </div>
      )}

      <SliderField
        label={`${title} opacity`}
        value={pct}
        display={isNone ? 'None' : `${pct}%`}
        min={0}
        max={100}
        step={1}
        disabled={isNone}
        overridden={opacityOverridden}
        onReset={onResetOpacity}
        onChange={nextPct => onOpacityChange(clamp(nextPct / 100, 0, 1))}
      />
    </div>
  );
}

function VectorInspector({ layer, editing, onCommit, onEdit, onDelete, onRename }: {
  layer: VectorPathLayer;
  editing: PointEditSelection | null;
  onCommit: PropertiesPanelProps['onCommitVectorGeometry'];
  onEdit: () => void;
  onDelete: PropertiesPanelProps['onDeleteVectorAnchors'];
  onRename: PropertiesPanelProps['onRenameLayer'];
}) {
  const ids = editing?.anchorIds ?? [];
  const points = layer.geometry.subpaths.flatMap(path => path.anchors.flatMap((anchor, index) =>
    ids.includes(anchor.id) ? [{ path, anchor, index }] : []));
  const active = points.length === 1 ? points[0] : undefined;
  const { geometry } = layer;
  const update = (anchor: BezierAnchor, label: string) => onCommit(layer.id, {
    ...geometry,
    subpaths: geometry.subpaths.map(path => path.id === active?.path.id ? {
      ...path, anchors: path.anchors.map(a => a.id === anchor.id ? anchor : a),
    } : path),
  }, label);
  const canDelete = points.length > 0 && geometry.subpaths.every(path =>
    isValidSubpath({ ...path, anchors: path.anchors.filter(anchor => !ids.includes(anchor.id)) }));
  return <section className="prop-group" aria-label="Vector path">
    <h5>Vector path</h5>
    <label className="proto-inline-field">
      <span className="proto-inline-label">Name</span>
      <input key={layer.name} aria-label="Vector layer name" defaultValue={layer.name}
        onBlur={e => {
          const value = e.currentTarget.value.trim();
          if (value && value !== layer.name) onRename(layer.id, value);
          else e.currentTarget.value = layer.name;
        }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    </label>
    {geometry.subpaths.some(path => path.closed) && <label className="proto-inline-field">
      <span className="proto-inline-label">Fill rule</span>
      <select aria-label="Fill rule" value={geometry.fillRule}
        onChange={e => onCommit(layer.id, { ...geometry, fillRule: e.target.value as VectorGeometry['fillRule'] }, 'Change fill rule')}>
        <option value="nonzero">Nonzero</option><option value="evenodd">Even–odd</option>
      </select>
    </label>}
    {!geometry.subpaths.some(path => path.closed) && <p className="coord-hint">Fill is None on open paths.</p>}
    {!editing ? <button className="tool-chip" type="button" onClick={onEdit}>
      <Icon name="edit" size="compact" />Edit points
    </button> : <>
      <p className="coord-hint">Shift-click to select multiple points. Click a segment to insert. Alt-click an anchor to delete or Alt-drag a handle to make it independent. Escape exits.</p>
      {geometry.subpaths.some(path => !path.closed) && <p className="coord-hint">Select one endpoint and press P to continue drawing.</p>}
      <button className="tool-chip" type="button" disabled={!canDelete} onClick={() => onDelete(ids)}>
        <Icon name="delete" size="compact" />Delete selected anchors
      </button>
      {active && <>
        <div className="prop-grid-2">
          <NumberInput label="Anchor X" value={active.anchor.x} onChange={x => update({ ...active.anchor, x }, 'Set anchor X')} />
          <NumberInput label="Anchor Y" value={active.anchor.y} onChange={y => update({ ...active.anchor, y }, 'Set anchor Y')} />
        </div>
        <label className="proto-inline-field">
          <span className="proto-inline-label">Handle mode</span>
          <select aria-label="Handle mode" value={active.anchor.handleMode}
            onChange={e => update(setHandleMode(active.path, active.index, e.target.value as HandleMode), 'Change handle mode')}>
            <option value="corner">Corner</option><option value="smooth">Smooth</option>
            <option value="mirrored">Mirrored</option><option value="independent">Independent</option>
          </select>
        </label>
        {active.anchor.handleMode !== 'corner' && (['inHandle', 'outHandle'] as const).map(side => {
          const handle = active.anchor[side] ?? { dx: 0, dy: 0 };
          const label = side === 'inHandle' ? 'Incoming' : 'Outgoing';
          return <div className="prop-grid-2" key={side}>
            <NumberInput label={label + ' handle X'} value={handle.dx} onChange={dx => update(moveBezierHandle(active.anchor, side, { ...handle, dx }), 'Set handle X')} />
            <NumberInput label={label + ' handle Y'} value={handle.dy} onChange={dy => update(moveBezierHandle(active.anchor, side, { ...handle, dy }), 'Set handle Y')} />
          </div>;
        })}
      </>}
    </>}
  </section>;
}

export function PropertiesPanel({
  pointEdit,
  onCommitVectorGeometry,
  onSetVectorGeometryScope,
  onStartPointEdit,
  onDeleteVectorAnchors,
  onRenameLayer,
  preview,
  inspectorTab,
  onChangeInspectorTab,
  motionEngine,
  onChangeMotionEngine,
  states,
  stateIndex,
  gradientChannel,
  onGradientChannel,
  layers,
  selection,
  liveState,
  pausedInPreview,
  onUpdateRoot,
  onResetRoot,
  onUpdateLayer,
  onPatchLayer,
  onBatchPatchLayers,
  onLayoutAction,
  onResetLayer,
  onMoveOrder,
  onReparentOut,
  onGroupSelection,
  onUngroupSelection,
  onChangeShapeType,
  onOpenIconsForLayer,
  onSetSvgEditMode,
  onUpdateSvgSlotPaint,
  onResetSvgSlotPaint,
  onResetAllSvgSlotPaints,
  onRenameState,
  onUpdateStateInteractions,
}: PropertiesPanelProps) {
  const currentState = states[stateIndex] ?? states[0];

  if (preview) {
    const activeRules = resolveStateInteractions(liveState, states).filter(r => r.trigger !== 'none');
    return (
      <aside className="inspector" aria-label="Properties">
        <div className="panel-head">
          <h3>Interaction Preview</h3>
          <span className="state-pill">{liveState.name}</span>
        </div>
        <div className="inspector-body">
          <div className="inspector-title-row">
            <h4>{liveState.name}</h4>
            <span className="layer-badge">
              {motionEngine === 'framer-motion'
                ? 'Framer Motion'
                : motionEngine === 'animejs'
                  ? 'Anime.js'
                  : 'CSS'}
            </span>
          </div>
          {pausedInPreview && (
            <p className="coord-hint">Playback paused via Play / Pause trigger.</p>
          )}
          <div className="prop-group">
            <h5>Active Triggers from {liveState.name}</h5>
            {activeRules.length === 0 ? (
              <p className="coord-hint">
                No outgoing triggers from {liveState.name}. Switch to Design → Prototype to connect interactions.
              </p>
            ) : (
              <ul className="preview-rules-list">
                {activeRules.map(rule => (
                  <li key={rule.id} className="preview-rule-chip">
                    {transitionSummary(rule, states)}
                    {rule.trigger === 'after-delay' ? ` (${rule.delayMs ?? 800}ms)` : ''}
                    {rule.trigger === 'key-gamepad' && rule.key ? ` [${rule.key}]` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="inspector-note">
            Switch to <strong>Design</strong> → <strong>Prototype</strong> to edit triggers, interaction delays, curves, and spring physics.
          </p>
        </div>
      </aside>
    );
  }

  const inspectorHead = (
    <div className="panel-head inspector-tab-head">
      <AnimatedSegmentedControl<InspectorTab>
        role="tablist"
        ariaLabel="Inspector mode"
        value={inspectorTab}
        onChange={onChangeInspectorTab}
        options={[
          { value: 'design', label: 'Design' },
          { value: 'prototype', label: 'Prototype' },
        ]}
      />
      <span className="state-pill">
        {currentState.isBase ? `Base · ${currentState.name}` : currentState.name}
      </span>
    </div>
  );

  if (inspectorTab === 'prototype') {
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        <PrototypePanel
          selectedLayer={selection.type === 'layers' && selection.ids.length === 1
            ? layers.find(layer => layer.id === selection.ids[0])
            : undefined}
          states={states}
          stateIndex={stateIndex}
          motionEngine={motionEngine}
          onChangeMotionEngine={onChangeMotionEngine}
          onRenameState={onRenameState}
          onUpdateStateInteractions={onUpdateStateInteractions}
        />
      </aside>
    );
  }

  if (selection.type === 'root') {
    const root = resolveRootProps(states, stateIndex);
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}

        <div className="inspector-body">
          <div className="inspector-title-row">
            <h4>Component Root</h4>
            {(root.x !== 0 || root.y !== 0) && (
              <button
                type="button"
                className="tool-chip"
                onClick={() => {
                  onUpdateRoot('x', 0);
                  onUpdateRoot('y', 0);
                }}
              >
                <Icon name="center" size={13} />
                Center
              </button>
            )}
          </div>

          <div className="prop-group">
            <h5>Cartesian Position</h5>
            <div className="prop-grid-2">
              <NumberInput
                label="X"
                value={root.x}
                unit="px"
                overridden={isRootOverridden(currentState, 'x')}
                onReset={() => onResetRoot('x')}
                onChange={v => onUpdateRoot('x', v)}
              />
              <NumberInput
                label="Y"
                value={root.y}
                unit="px"
                overridden={isRootOverridden(currentState, 'y')}
                onReset={() => onResetRoot('y')}
                onChange={v => onUpdateRoot('y', v)}
              />
            </div>
            <p className="coord-hint">Origin (0, 0) is canvas center; +Y moves up.</p>
          </div>

          <div className="prop-group">
            <h5>Transform</h5>
            <SliderField
              label="Rotation"
              value={root.rotation}
              display={`${root.rotation}°`}
              min={-180}
              max={180}
              step={1}
              overridden={isRootOverridden(currentState, 'rotation')}
              onReset={() => onResetRoot('rotation')}
              onChange={v => onUpdateRoot('rotation', v)}
            />
            <SliderField
              label="Scale"
              value={root.scale}
              display={`${root.scale.toFixed(2)}×`}
              min={0.25}
              max={2.5}
              step={0.01}
              overridden={isRootOverridden(currentState, 'scale')}
              onReset={() => onResetRoot('scale')}
              onChange={v => onUpdateRoot('scale', v)}
            />
          </div>
        </div>
      </aside>
    );
  }

  if (selection.type === 'none') {
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        <p className="inspector-note">
          Nothing selected. Click a layer on the canvas or in Layers, or select Root.
        </p>
      </aside>
    );
  }

  const layerMap = getLayerMap(layers);
  const selectedIds = selection.ids.filter(id => layerMap.has(id));
  if (selectedIds.length === 0) {
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        <p className="inspector-note">Select a layer or Component root to inspect properties.</p>
      </aside>
    );
  }

  const layoutControls = <LayoutControls key={JSON.stringify(selectedIds)} layers={layers}
    selection={selectedIds} onAction={onLayoutAction} />;

  // Multi-selection shared/mixed property inspector
  if (selectedIds.length > 1) {
    const topmostIds = getTopmostSelectedIds(layers, selectedIds);
    const activeIds = topmostIds.length > 0 ? topmostIds : selectedIds;
    const activePropsList = activeIds.map(id => resolveLayerProps(states, stateIndex, id));
    const sharedNum = (pick: (p: LayerProps) => number) => {
      const vals = activePropsList.map(pick);
      const first = vals[0];
      const allEqual = vals.every(v => Math.abs(v - first) < 1e-3);
      return { value: first, mixed: !allEqual };
    };
    const sharedX = sharedNum(p => p.x);
    const sharedY = sharedNum(p => p.y);
    const sharedRot = sharedNum(p => p.rotation);
    const sharedScale = sharedNum(p => p.scale);
    const sharedOp = sharedNum(p => clamp(p.opacity ?? 1, 0, 1));
    const hasSelectedGroup = selectedIds.some(id => layerMap.get(id)?.kind === 'group');
    const paintableIds = selectedIds.filter(id => {
      const l = layerMap.get(id);
      if (!l || l.kind === 'group') return false;
      if (l.kind === 'shape') return getShapeDefinition(resolveShapeType(l)).editable.fill;
      if (l.kind === 'path') return l.geometry.subpaths.some(path => path.closed);
      const app = resolveSvgAppearance(l, states, stateIndex);
      return !app.isImportedSvg || app.mode === 'override';
    });
    const sharedFillStates = paintableIds.map(id => {
      const p = resolveLayerProps(states, stateIndex, id);
      const fp = resolveLayerFillPaint(p);
      return fp.kind === 'solid' ? fp.color.toLowerCase() : fp.kind;
    });
    const hasPaintable = paintableIds.length > 0;
    const isMixedFill =
      hasPaintable && new Set(sharedFillStates).size > 1;
    const firstPaintableProps = hasPaintable
      ? resolveLayerProps(states, stateIndex, paintableIds[0])
      : null;
    const firstPaintableFill = firstPaintableProps
      ? resolveLayerFillPaint(firstPaintableProps)
      : { kind: 'none' as const };
    const isMixedOpacityPct = Math.round(sharedOp.value * 100);

    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        <div className="inspector-body">
          <div className="inspector-title-row">
            <div>
              <h4>{selectedIds.length} layers selected</h4>
              <span className="layer-type-caption">
                {topmostIds.length < selectedIds.length
                  ? `Multi-selection · ${topmostIds.length} topmost`
                  : 'Multi-selection'}
              </span>
            </div>
            <div className="order-actions">
              <button
                type="button"
                className="tool-chip"
                onClick={onGroupSelection}
                title="Group selection (Ctrl+G)"
              >
                <Icon name="group" size={13} />
                <span>Group</span>
              </button>
              {hasSelectedGroup && (
                <button
                  type="button"
                  className="tool-chip"
                  onClick={() => onUngroupSelection(selectedIds)}
                  title="Ungroup selected groups (Ctrl+Shift+G)"
                >
                  <Icon name="ungroup" size={13} />
                </button>
              )}
            </div>
          </div>

          {layoutControls}
          <div className="prop-group">
            <h5>Shared Position</h5>
            <div className="prop-grid-2">
              <NumberInput
                label="X"
                value={sharedX.value}
                mixed={sharedX.mixed}
                unit="px"
                onChange={v => onBatchPatchLayers(activeIds, { x: v })}
              />
              <NumberInput
                label="Y"
                value={sharedY.value}
                mixed={sharedY.mixed}
                unit="px"
                onChange={v => onBatchPatchLayers(activeIds, { y: v })}
              />
            </div>
          </div>

          <div className="prop-group">
            <div className="prop-group-head">
              <h5>Shared Transform</h5>
              {(sharedRot.mixed || sharedScale.mixed || sharedOp.mixed) && (
                <span className="mixed-badge">Mixed values</span>
              )}
            </div>
            <SliderField
              label="Rotation"
              value={sharedRot.value}
              display={sharedRot.mixed ? 'Mixed' : `${sharedRot.value}°`}
              min={-180}
              max={180}
              step={1}
              onChange={v => onBatchPatchLayers(activeIds, { rotation: v })}
            />
            <SliderField
              label="Scale"
              value={sharedScale.value}
              display={sharedScale.mixed ? 'Mixed' : `${sharedScale.value.toFixed(2)}×`}
              min={0.25}
              max={2.5}
              step={0.01}
              onChange={v => onBatchPatchLayers(activeIds, { scale: v })}
            />
            <SliderField
              label="Layer opacity"
              value={isMixedOpacityPct}
              display={sharedOp.mixed ? 'Mixed' : `${isMixedOpacityPct}%`}
              min={0}
              max={100}
              step={1}
              onChange={v => onBatchPatchLayers(activeIds, { opacity: clamp(v / 100, 0, 1) })}
            />
          </div>

          {hasPaintable && firstPaintableProps && (
            <div className="prop-group">
              <div className="prop-group-head">
                <h5>Shared Fill</h5>
                {isMixedFill && <span className="mixed-badge">Mixed</span>}
              </div>
              <ColorOpacityField
                title="Fill color"
                color={
                  isMixedFill
                    ? '#888888'
                    : firstPaintableFill.kind === 'solid'
                      ? firstPaintableFill.color
                      : firstPaintableProps.fill
                }
                opacity={firstPaintableProps.fillOpacity}
                isNone={!isMixedFill && firstPaintableFill.kind === 'none'}
                allowNone
                colorOverridden={false}
                opacityOverridden={false}
                onColorChange={v =>
                  onBatchPatchLayers(paintableIds, {
                    fill: v,
                    fillPaint: { kind: 'solid', color: v, opacity: 1 },
                    fillOpacity: 1,
                  })
                }
                onOpacityChange={v =>
                  onBatchPatchLayers(paintableIds, {
                    fillOpacity: v,
                    fillPaint: {
                      kind: 'solid',
                      color:
                        firstPaintableFill.kind === 'solid'
                          ? firstPaintableFill.color
                          : firstPaintableProps.fill,
                      opacity: v,
                    },
                  })
                }
                onToggleNone={makeNone =>
                  onBatchPatchLayers(paintableIds, {
                    fillPaint: makeNone
                      ? { kind: 'none' }
                      : { kind: 'solid', color: normalizeHex(firstPaintableProps.fill, '#fffaf1'), opacity: 1 },
                  })
                }
                onResetColor={() => {}}
                onResetOpacity={() => {}}
              />
            </div>
          )}

          {paintableIds.length < selectedIds.length && (
            <p className="coord-hint">
              {selectedIds.length - paintableIds.length} selected group/preserved SVG item(s) keep their individual paints.
            </p>
          )}
        </div>
      </aside>
    );
  }

  const layer = layerMap.get(selectedIds[0]);
  if (!layer) {
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        <p className="inspector-note">Select a layer or Component root to inspect properties.</p>
      </aside>
    );
  }

  const isGroup = layer.kind === 'group';
  const siblings = getSiblingLayers(layers, layer.parentId);
  const siblingIdx = siblings.findIndex(l => l.id === layer.id);
  const groupChildCount = isGroup ? getGroupChildren(layers, layer.id).length : 0;
  const shapeDef = getShapeDefinition(resolveShapeType(layer));
  const props = resolveShapeLayerProps(states, stateIndex, layer);
  const rootProps = resolveRootProps(states, stateIndex);
  const maxCornerRadius = Math.max(40, Math.round(Math.min(props.width, props.height) / 2));
  const svgAppearance = layer.kind === 'icon' ? resolveSvgAppearance(layer, states, stateIndex) : null;
  const isImportedSvg = Boolean(svgAppearance?.isImportedSvg);
  const showUniformPaintControls =
    !isGroup &&
    (layer.kind === 'shape' || !svgAppearance || !isImportedSvg || svgAppearance.mode === 'override');
  const layerOpacityPct = Math.round(clamp(props.opacity ?? 1, 0, 1) * 100);
  const isFillNone = showUniformPaintControls && svgAppearance
    ? svgAppearance.fillPaint.kind === 'none'
    : (layer.kind === 'shape' || layer.kind === 'path') && props.fillPaint?.kind === 'none';
  const isStrokeNone = showUniformPaintControls && svgAppearance
    ? svgAppearance.strokePaint.kind === 'none'
    : (layer.kind === 'shape' || layer.kind === 'path') && props.strokePaint?.kind === 'none';

  return (
    <aside className="inspector" aria-label="Properties">
      {inspectorHead}

      <div className="inspector-body">
        <div className="inspector-title-row">
          <div>
            <h4>{layer.name}</h4>
            <span className="layer-type-caption">
              {isGroup
                ? `Group · ${groupChildCount} ${groupChildCount === 1 ? 'item' : 'items'}`
                : layer.kind === 'shape'
                  ? `Vector shape · ${shapeDef.name}`
                  : layer.kind === 'path' ? 'Native vector path' : isImportedSvg
                    ? `Imported SVG · ${layer.graphic?.name ?? 'SVG'}`
                    : `Symbol · ${layer.graphic?.name ?? 'icon'}`}
            </span>
          </div>
          <div className="order-actions">
            {isGroup && (
              <button
                type="button"
                className="tool-chip"
                title="Ungroup (Ctrl+Shift+G)"
                aria-label="Ungroup"
                onClick={() => onUngroupSelection([layer.id])}
              >
                <Icon name="ungroup" size={13} />
                <span>Ungroup</span>
              </button>
            )}
            {layer.parentId && onReparentOut && (
              <button
                type="button"
                className="layer-mini-btn"
                title="Move out of parent group"
                aria-label="Move out of parent group"
                onClick={() => onReparentOut(layer.id)}
              >
                <Icon name="arrowBack" size={14} />
              </button>
            )}
            <button
              type="button"
              className="layer-mini-btn"
              disabled={siblingIdx <= 0}
              title="Send backward"
              aria-label="Send layer backward"
              onClick={() => onMoveOrder(layer.id, -1)}
            >
              <Icon name="arrowDown" size={14} />
            </button>
            <button
              type="button"
              className="layer-mini-btn"
              disabled={siblingIdx >= siblings.length - 1}
              title="Bring forward"
              aria-label="Bring layer forward"
              onClick={() => onMoveOrder(layer.id, 1)}
            >
              <Icon name="arrowUp" size={14} />
            </button>
          </div>
        </div>

        {layer.kind === 'shape' && (
          <div className="prop-group">
            <label className="shape-type-field">
              <span className="shape-type-label">Shape</span>
              <select
                className="shape-type-select"
                aria-label="Shape type"
                value={shapeDef.type}
                onChange={e => onChangeShapeType(layer.id, e.target.value as ShapeType)}
              >
                {SHAPE_CATEGORIES.filter(cat => cat.id !== 'all').map(cat => (
                  <optgroup key={cat.id} label={cat.label}>
                    {SHAPE_DEFINITIONS.filter(d => d.category === cat.id).map(d => (
                      <option key={d.type} value={d.type}>
                        {d.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
        )}

        {layoutControls}

        {layer.kind === 'icon' && !isImportedSvg && (
          <div className="prop-group">
            <button
              type="button"
              className="browse-icons-btn"
              onClick={() => onOpenIconsForLayer(layer.id)}
            >
              <Icon name="interests" size={16} />
              <span>Change Material Symbol</span>
            </button>
          </div>
        )}

        {layer.kind === 'icon' && isImportedSvg && svgAppearance && (
          <div className="prop-group">
            <div className="prop-group-head">
              <h5>SVG Paint Mode</h5>
              <OverrideTag
                overridden={isLayerOverridden(currentState, layer.id, 'svgEditMode')}
                label="SVG paint mode"
                onReset={() => onResetLayer(layer.id, 'svgEditMode')}
              />
            </div>
            <label className="svg-preserve-toggle">
              <input
                type="checkbox"
                checked={svgAppearance.mode === 'preserve'}
                onChange={() =>
                  onSetSvgEditMode(
                    layer.id,
                    svgAppearance.mode === 'preserve' ? 'override' : 'preserve',
                  )
                }
              />
              <span>Preserve original SVG colors</span>
            </label>
            <p className="coord-hint">
              {svgAppearance.mode === 'preserve'
                ? 'Selection Colors active below; original gradients & stroke attributes preserved.'
                : 'Uniform Fill & Stroke overrides active for this state; original SVG paints kept non-destructively.'}
            </p>
          </div>
        )}

        <div className="prop-group">
          <div className="prop-group-head">
            <h5>Cartesian Position &amp; Size</h5>
            {(props.x !== 0 || props.y !== 0) && (
              <button
                type="button"
                className="text-mini-btn"
                onClick={() => {
                  onUpdateLayer(layer.id, 'x', 0);
                  onUpdateLayer(layer.id, 'y', 0);
                }}
              >
                Center (0, 0)
              </button>
            )}
          </div>
          <div className="prop-grid-2">
            <NumberInput
              label="X"
              value={props.x}
              unit="px"
              overridden={isLayerOverridden(currentState, layer.id, 'x')}
              onReset={() => onResetLayer(layer.id, 'x')}
              onChange={v => onUpdateLayer(layer.id, 'x', v)}
            />
            <NumberInput
              label="Y"
              value={props.y}
              unit="px"
              overridden={isLayerOverridden(currentState, layer.id, 'y')}
              onReset={() => onResetLayer(layer.id, 'y')}
              onChange={v => onUpdateLayer(layer.id, 'y', v)}
            />
            <NumberInput
              label="W"
              value={props.width}
              min={16}
              max={640}
              unit="px"
              overridden={isLayerOverridden(currentState, layer.id, 'width')}
              onReset={() => onResetLayer(layer.id, 'width')}
              onChange={v => onUpdateLayer(layer.id, 'width', v)}
            />
            <NumberInput
              label="H"
              value={props.height}
              min={16}
              max={640}
              unit="px"
              overridden={isLayerOverridden(currentState, layer.id, 'height')}
              onReset={() => onResetLayer(layer.id, 'height')}
              onChange={v => onUpdateLayer(layer.id, 'height', v)}
            />
          </div>
          {(rootProps.x !== 0 || rootProps.y !== 0) && (
            <div className="prop-group-head">
              <p className="coord-hint">
                Root offset: ({rootProps.x}, {rootProps.y})
              </p>
              <button
                type="button"
                className="text-mini-btn"
                onClick={() => {
                  onUpdateRoot('x', 0);
                  onUpdateRoot('y', 0);
                }}
              >
                Center Root
              </button>
            </div>
          )}
        </div>

        <div className="prop-group">
          <h5>Transform</h5>
          <SliderField
            label="Rotation"
            value={props.rotation}
            display={`${props.rotation}°`}
            min={-180}
            max={180}
            step={1}
            overridden={isLayerOverridden(currentState, layer.id, 'rotation')}
            onReset={() => onResetLayer(layer.id, 'rotation')}
            onChange={v => onUpdateLayer(layer.id, 'rotation', v)}
          />
          <SliderField
            label="Scale"
            value={props.scale}
            display={`${props.scale.toFixed(2)}×`}
            min={0.25}
            max={2.5}
            step={0.01}
            overridden={isLayerOverridden(currentState, layer.id, 'scale')}
            onReset={() => onResetLayer(layer.id, 'scale')}
            onChange={v => onUpdateLayer(layer.id, 'scale', v)}
          />
          <SliderField
            label="Layer opacity"
            value={layerOpacityPct}
            display={`${layerOpacityPct}%`}
            min={0}
            max={100}
            step={1}
            overridden={isLayerOverridden(currentState, layer.id, 'opacity')}
            onReset={() => onResetLayer(layer.id, 'opacity')}
            onChange={v => onUpdateLayer(layer.id, 'opacity', clamp(v / 100, 0, 1))}
          />
          {layer.kind === 'shape' && shapeDef.editable.cornerRadius && (
            <SliderField
              label="Corner radius"
              value={props.cornerRadius}
              display={`${props.cornerRadius}px`}
              min={0}
              max={maxCornerRadius}
              step={1}
              overridden={isLayerOverridden(currentState, layer.id, 'cornerRadius')}
              onReset={() => onResetLayer(layer.id, 'cornerRadius')}
              onChange={v => onUpdateLayer(layer.id, 'cornerRadius', v)}
            />
          )}
        </div>

        {layer.kind === 'shape' &&
          (shapeDef.editable.polygonSides ||
            shapeDef.editable.starPoints ||
            shapeDef.editable.innerRadius ||
            shapeDef.editable.ringThickness ||
            shapeDef.editable.skew ||
            shapeDef.editable.arcAngles ||
            shapeDef.editable.endpoints ||
            shapeDef.editable.curveControl) && (
            <div className="prop-group">
              <h5>Geometry</h5>
              {shapeDef.editable.polygonSides && (
                <SliderField
                  label="Sides"
                  value={props.sides ?? shapeDef.defaultProps.sides ?? 5}
                  display={`${Math.round(props.sides ?? shapeDef.defaultProps.sides ?? 5)}`}
                  min={3}
                  max={12}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'sides')}
                  onReset={() => onResetLayer(layer.id, 'sides')}
                  onChange={v => onUpdateLayer(layer.id, 'sides', v)}
                />
              )}
              {shapeDef.editable.starPoints && (
                <SliderField
                  label="Star points"
                  value={props.points ?? shapeDef.defaultProps.points ?? 5}
                  display={`${Math.round(props.points ?? shapeDef.defaultProps.points ?? 5)}`}
                  min={3}
                  max={12}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'points')}
                  onReset={() => onResetLayer(layer.id, 'points')}
                  onChange={v => onUpdateLayer(layer.id, 'points', v)}
                />
              )}
              {shapeDef.editable.innerRadius && (
                <SliderField
                  label="Inner radius"
                  value={props.innerRadius ?? shapeDef.defaultProps.innerRadius ?? 42}
                  display={`${Math.round(props.innerRadius ?? shapeDef.defaultProps.innerRadius ?? 42)}%`}
                  min={15}
                  max={85}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'innerRadius')}
                  onReset={() => onResetLayer(layer.id, 'innerRadius')}
                  onChange={v => onUpdateLayer(layer.id, 'innerRadius', v)}
                />
              )}
              {shapeDef.editable.ringThickness && (
                <SliderField
                  label={shapeDef.type === 'cross' ? 'Arm thickness' : 'Ring thickness'}
                  value={props.ringThickness ?? shapeDef.defaultProps.ringThickness ?? 34}
                  display={`${Math.round(props.ringThickness ?? shapeDef.defaultProps.ringThickness ?? 34)}%`}
                  min={16}
                  max={shapeDef.type === 'cross' ? 65 : 82}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'ringThickness')}
                  onReset={() => onResetLayer(layer.id, 'ringThickness')}
                  onChange={v => onUpdateLayer(layer.id, 'ringThickness', v)}
                />
              )}
              {shapeDef.editable.skew && (
                <SliderField
                  label={shapeDef.type === 'trapezoid' ? 'Top inset' : 'Slant'}
                  value={props.skew ?? shapeDef.defaultProps.skew ?? 22}
                  display={`${Math.round(props.skew ?? shapeDef.defaultProps.skew ?? 22)}%`}
                  min={0}
                  max={42}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'skew')}
                  onReset={() => onResetLayer(layer.id, 'skew')}
                  onChange={v => onUpdateLayer(layer.id, 'skew', v)}
                />
              )}
              {shapeDef.editable.arcAngles && (
                <>
                  <SliderField
                    label="Arc start"
                    value={props.arcStart ?? shapeDef.defaultProps.arcStart ?? -140}
                    display={`${Math.round(props.arcStart ?? shapeDef.defaultProps.arcStart ?? -140)}°`}
                    min={-180}
                    max={180}
                    step={5}
                    overridden={isLayerOverridden(currentState, layer.id, 'arcStart')}
                    onReset={() => onResetLayer(layer.id, 'arcStart')}
                    onChange={v => onUpdateLayer(layer.id, 'arcStart', v)}
                  />
                  <SliderField
                    label="Arc angle"
                    value={props.arcSweep ?? shapeDef.defaultProps.arcSweep ?? 220}
                    display={`${Math.round(props.arcSweep ?? shapeDef.defaultProps.arcSweep ?? 220)}°`}
                    min={15}
                    max={350}
                    step={5}
                    overridden={isLayerOverridden(currentState, layer.id, 'arcSweep')}
                    onReset={() => onResetLayer(layer.id, 'arcSweep')}
                    onChange={v => onUpdateLayer(layer.id, 'arcSweep', v)}
                  />
                </>
              )}
              {shapeDef.editable.endpoints && (
                <div className="prop-grid-2">
                  <NumberInput
                    label="X1"
                    value={props.lineX1 ?? shapeDef.defaultProps.lineX1 ?? 5}
                    min={0}
                    max={100}
                    unit="%"
                    overridden={isLayerOverridden(currentState, layer.id, 'lineX1')}
                    onReset={() => onResetLayer(layer.id, 'lineX1')}
                    onChange={v => onUpdateLayer(layer.id, 'lineX1', clamp(v, 0, 100))}
                  />
                  <NumberInput
                    label="Y1"
                    value={props.lineY1 ?? shapeDef.defaultProps.lineY1 ?? 50}
                    min={0}
                    max={100}
                    unit="%"
                    overridden={isLayerOverridden(currentState, layer.id, 'lineY1')}
                    onReset={() => onResetLayer(layer.id, 'lineY1')}
                    onChange={v => onUpdateLayer(layer.id, 'lineY1', clamp(v, 0, 100))}
                  />
                  <NumberInput
                    label="X2"
                    value={props.lineX2 ?? shapeDef.defaultProps.lineX2 ?? 95}
                    min={0}
                    max={100}
                    unit="%"
                    overridden={isLayerOverridden(currentState, layer.id, 'lineX2')}
                    onReset={() => onResetLayer(layer.id, 'lineX2')}
                    onChange={v => onUpdateLayer(layer.id, 'lineX2', clamp(v, 0, 100))}
                  />
                  <NumberInput
                    label="Y2"
                    value={props.lineY2 ?? shapeDef.defaultProps.lineY2 ?? 50}
                    min={0}
                    max={100}
                    unit="%"
                    overridden={isLayerOverridden(currentState, layer.id, 'lineY2')}
                    onReset={() => onResetLayer(layer.id, 'lineY2')}
                    onChange={v => onUpdateLayer(layer.id, 'lineY2', clamp(v, 0, 100))}
                  />
                </div>
              )}
              {shapeDef.editable.curveControl && (
                <div className="prop-grid-2">
                  <NumberInput
                    label="Curve X"
                    value={props.curveCx ?? shapeDef.defaultProps.curveCx ?? 50}
                    min={0}
                    max={100}
                    unit="%"
                    overridden={isLayerOverridden(currentState, layer.id, 'curveCx')}
                    onReset={() => onResetLayer(layer.id, 'curveCx')}
                    onChange={v => onUpdateLayer(layer.id, 'curveCx', clamp(v, 0, 100))}
                  />
                  <NumberInput
                    label="Curve Y"
                    value={props.curveCy ?? shapeDef.defaultProps.curveCy ?? 10}
                    min={0}
                    max={100}
                    unit="%"
                    overridden={isLayerOverridden(currentState, layer.id, 'curveCy')}
                    onReset={() => onResetLayer(layer.id, 'curveCy')}
                    onChange={v => onUpdateLayer(layer.id, 'curveCy', clamp(v, 0, 100))}
                  />
                </div>
              )}
            </div>
          )}

        {isImportedSvg && svgAppearance?.mode === 'preserve' && (
          <SelectionColorsSection
            slots={svgAppearance.slots}
            slotOverrides={svgAppearance.slotOverrides}
            onUpdateSlot={(slotId, paint) => onUpdateSvgSlotPaint(layer.id, slotId, paint)}
            onResetSlot={slotId => onResetSvgSlotPaint(layer.id, slotId)}
            onResetAll={() => onResetAllSvgSlotPaints(layer.id)}
          />
        )}

        {layer.kind === 'path' && <div className="prop-group">
          <label className="proto-row">
            <span className="proto-row-label">Geometry</span>
            <select className="proto-select" aria-label="Path geometry scope"
              value={props.pathGeometry ? 'state' : 'shared'}
              onChange={e => onSetVectorGeometryScope(layer.id, e.target.value === 'state')}>
              <option value="shared">Shared across states</option>
              <option value="state">This state only</option>
            </select>
          </label>
          {(() => {
            const shape = pathTopology(props.pathGeometry ?? layer.geometry);
            const mismatches = states.filter(state => state.id !== currentState.id &&
              pathTopology(state.layers[layer.id]?.pathGeometry ?? layer.geometry) !== shape);
            return mismatches.length > 0
              ? <p className="coord-hint" role="status">Geometry switches instantly for {mismatches.map(state => state.name).join(', ')} because contours or anchor order differ.</p>
              : motionEngine === 'css' && states.some(state => state.layers[layer.id]?.pathGeometry)
                ? <p className="coord-hint">CSS switches path geometry instantly. Framer Motion and Anime.js can morph matching anchors.</p>
                : null;
          })()}
        </div>}
        {layer.kind === 'path' && <VectorInspector layer={props.pathGeometry ? { ...layer, geometry: props.pathGeometry } : layer}
          editing={pointEdit?.layerId === layer.id ? pointEdit : null} onCommit={onCommitVectorGeometry}
          onEdit={() => onStartPointEdit(layer.id)} onDelete={onDeleteVectorAnchors} onRename={onRenameLayer} />}

        {(layer.kind === 'path' ? (props.pathGeometry ?? layer.geometry).subpaths.some(path => path.closed)
          : layer.kind === 'shape' && shapeDef.editable.fill) &&
          <NativeGradientEditor key={currentState.id + layer.id + 'fill'} channel="fill" paint={resolveLayerFillPaint(props)} seed={props.fill}
            active={gradientChannel === 'fill'} onActivate={() => onGradientChannel(layer.id, 'fill')} onDeactivate={() => onGradientChannel(layer.id, null)}
            onReset={isLayerOverridden(currentState, layer.id, 'fillPaint') ? () => onResetLayer(layer.id, 'fillPaint') : undefined}
            onChange={fillPaint => onPatchLayer(layer.id, { fillPaint })} />}
        {showUniformPaintControls && (layer.kind === 'path' ? (props.pathGeometry ?? layer.geometry).subpaths.some(path => path.closed) && props.fillPaint?.kind !== 'gradient' : layer.kind !== 'shape' || shapeDef.editable.fill && props.fillPaint?.kind !== 'gradient') && (
          <ColorOpacityField
            title="Fill"
            color={props.fill}
            opacity={props.fillOpacity}
            isNone={isFillNone}
            allowNone
            colorOverridden={
              isLayerOverridden(currentState, layer.id, 'fill') ||
              isLayerOverridden(currentState, layer.id, 'fillPaint')
            }
            opacityOverridden={
              isLayerOverridden(currentState, layer.id, 'fillOpacity') ||
              isLayerOverridden(currentState, layer.id, 'fillPaint')
            }
            onColorChange={v =>
              onPatchLayer(layer.id, {
                fill: v,
                fillPaint: { kind: 'solid', color: v, opacity: props.fillOpacity },
              })
            }
            onOpacityChange={v =>
              onPatchLayer(layer.id, {
                fillOpacity: v,
                fillPaint: { kind: 'solid', color: props.fill, opacity: v },
              })
            }
            onToggleNone={makeNone =>
              onPatchLayer(layer.id, {
                fillPaint: makeNone
                  ? { kind: 'none' }
                  : { kind: 'solid', color: normalizeHex(props.fill, '#fffaf1'), opacity: props.fillOpacity || 1 },
              })
            }
            onResetColor={() => {
              onResetLayer(layer.id, 'fill');
              onResetLayer(layer.id, 'fillPaint');
            }}
            onResetOpacity={() => {
              onResetLayer(layer.id, 'fillOpacity');
              onResetLayer(layer.id, 'fillPaint');
            }}
          />
        )}

        {layer.kind === 'path' && (() => {
          const trim = resolveStrokeTrim(props);
          return (
            <div className="prop-group stroke-thickness-group">
              <h4>Stroke trim</h4>
              {([
                ['strokeTrimStart', 'Stroke start', trim.start, 0],
                ['strokeTrimEnd', 'Stroke end', trim.end, 0],
                ['strokeTrimOffset', 'Stroke offset', trim.offset, -100],
              ] as const).map(([key, label, value, min]) => (
                <SliderField key={key} label={label} value={value * 100} display={Math.round(value * 100) + '%'}
                  min={min} max={100} step={1}
                  overridden={isLayerOverridden(currentState, layer.id, key)}
                  onChange={next => onUpdateLayer(layer.id, key, next / 100)}
                  onReset={() => onResetLayer(layer.id, key)} />
              ))}
              <label className="proto-row">
                <span className="proto-row-label">Direction</span>
                <select className="proto-select" aria-label="Stroke direction" value={trim.direction}
                  onChange={e => onUpdateLayer(layer.id, 'strokeTrimDirection', e.target.value === 'reverse' ? 'reverse' : 'forward')}>
                  <option value="forward">Forward</option>
                  <option value="reverse">Reverse</option>
                </select>
              </label>
            </div>
          );
        })()}

        {showUniformPaintControls && (
          <>
            {(layer.kind === 'path' || layer.kind === 'shape') &&
              <NativeGradientEditor key={currentState.id + layer.id + 'stroke'} channel="stroke" paint={resolveLayerStrokePaint(props)} seed={props.stroke}
                active={gradientChannel === 'stroke'} onActivate={() => onGradientChannel(layer.id, 'stroke')} onDeactivate={() => onGradientChannel(layer.id, null)}
                onReset={isLayerOverridden(currentState, layer.id, 'strokePaint') ? () => onResetLayer(layer.id, 'strokePaint') : undefined}
                onChange={strokePaint => onPatchLayer(layer.id, { strokePaint, ...(strokePaint.kind !== 'none' && !props.strokeWidth ? { strokeWidth: 2 } : {}) })} />}
            {props.strokePaint?.kind !== 'gradient' && <ColorOpacityField
              title="Stroke"
              color={props.stroke}
              opacity={props.strokeOpacity}
              isNone={isStrokeNone}
              allowNone
              colorOverridden={
                isLayerOverridden(currentState, layer.id, 'stroke') ||
                isLayerOverridden(currentState, layer.id, 'strokePaint')
              }
              opacityOverridden={
                isLayerOverridden(currentState, layer.id, 'strokeOpacity') ||
                isLayerOverridden(currentState, layer.id, 'strokePaint')
              }
              onColorChange={v =>
                onPatchLayer(layer.id, {
                  stroke: v,
                  strokePaint: { kind: 'solid', color: v, opacity: props.strokeOpacity },
                })
              }
              onOpacityChange={v =>
                onPatchLayer(layer.id, {
                  strokeOpacity: v,
                  strokePaint: { kind: 'solid', color: props.stroke, opacity: v },
                })
              }
              onToggleNone={makeNone =>
                onPatchLayer(
                  layer.id,
                  makeNone
                    ? { strokePaint: { kind: 'none' }, strokeWidth: 0 }
                    : {
                        strokePaint: {
                          kind: 'solid',
                          color: normalizeHex(props.stroke, '#22231e'),
                          opacity: props.strokeOpacity || 1,
                        },
                        strokeWidth: props.strokeWidth > 0 ? props.strokeWidth : 2,
                      },
                )
              }
              onResetColor={() => {
                onResetLayer(layer.id, 'stroke');
                onResetLayer(layer.id, 'strokePaint');
              }}
              onResetOpacity={() => {
                onResetLayer(layer.id, 'strokeOpacity');
                onResetLayer(layer.id, 'strokePaint');
              }}
            />}

            <div className="prop-group stroke-thickness-group">
              <SliderField
                label="Stroke thickness"
                value={props.strokeWidth}
                display={`${props.strokeWidth}px`}
                min={layer.kind === 'shape' && shapeDef.isOpenPath ? 1 : 0}
                max={24}
                step={0.5}
                overridden={isLayerOverridden(currentState, layer.id, 'strokeWidth')}
                onReset={() => onResetLayer(layer.id, 'strokeWidth')}
                onChange={v => {
                  if (v > 0 && isStrokeNone) {
                    onPatchLayer(layer.id, {
                      strokeWidth: v,
                      strokePaint: {
                        kind: 'solid',
                        color: normalizeHex(props.stroke, '#22231e'),
                        opacity: props.strokeOpacity || 1,
                      },
                    });
                  } else {
                    onUpdateLayer(layer.id, 'strokeWidth', v);
                  }
                }}
              />
              {(layer.kind === 'path' || layer.kind === 'shape') && props.strokeWidth > 0 && <>
                <label className="proto-row">
                  <span className="proto-row-label">Stroke style</span>
                  <select className="proto-select" aria-label="Stroke style" value={props.strokePattern ?? 'solid'}
                    onChange={e => onUpdateLayer(layer.id, 'strokePattern', e.target.value as StrokePattern)}>
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                </label>
                {isLayerOverridden(currentState, layer.id, 'strokePattern') &&
                  <OverrideTag overridden label="Stroke style" onReset={() => onResetLayer(layer.id, 'strokePattern')} />}
                {(props.strokePattern === 'dashed' || props.strokePattern === 'dotted') && <div className="prop-grid-2 stroke-style-grid">
                  {([
                    ...(props.strokePattern === 'dashed' ? [['strokeDashLength', 'Dash length', 8] as const] : []),
                    ['strokeGapLength', 'Gap length', props.strokePattern === 'dotted' ? Math.max(2, props.strokeWidth * 2) : 5] as const,
                    ['strokeDashOffset', 'Dash offset', 0] as const,
                  ]).map(([key, label, fallback]) => <label key={key} className="proto-inline-field">
                    <span className="proto-inline-label">{label} (px)</span>
                    <input type="number" aria-label={label} min={key === 'strokeDashOffset' ? -512 : 0.5}
                      max={512} step={0.5} value={props[key] ?? fallback}
                      onChange={e => {
                        const value = e.currentTarget.valueAsNumber;
                        if (Number.isFinite(value)) onUpdateLayer(layer.id, key, clamp(value, key === 'strokeDashOffset' ? -512 : 0.5, 512));
                      }} />
                    {isLayerOverridden(currentState, layer.id, key) &&
                      <OverrideTag overridden label={label} onReset={() => onResetLayer(layer.id, key)} />}
                  </label>)}
                </div>}
              </>}
              {(isImportedSvg || layer.kind === 'icon' || layer.kind === 'path' || !isBoxShape(shapeDef.type) || props.strokePattern && props.strokePattern !== 'solid') && props.strokeWidth > 0 && (
                <div className="prop-grid-2 stroke-style-grid">
                  <label className="proto-inline-field">
                    <span className="proto-inline-label">Cap</span>
                    <select
                      aria-label="Stroke cap"
                      disabled={props.strokePattern === 'dotted'}
                      value={props.strokePattern === 'dotted' ? 'round' : props.strokeLinecap ?? (isImportedSvg ? 'butt' : 'round')}
                      onChange={e => onUpdateLayer(layer.id, 'strokeLinecap', e.target.value as StrokeLinecap)}
                    >
                      <option value="butt">Butt</option>
                      <option value="round">Round</option>
                      <option value="square">Square</option>
                    </select>
                  </label>
                  <label className="proto-inline-field">
                    <span className="proto-inline-label">Join</span>
                    <select
                      aria-label="Stroke join"
                      value={props.strokeLinejoin ?? (isImportedSvg ? 'miter' : 'round')}
                      onChange={e => onUpdateLayer(layer.id, 'strokeLinejoin', e.target.value as StrokeLinejoin)}
                    >
                      <option value="miter">Miter</option>
                      <option value="round">Round</option>
                      <option value="bevel">Bevel</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
