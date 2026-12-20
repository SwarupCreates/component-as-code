import { InspectorSection, InspectorReveal, InspectorItem } from '../components/InspectorSection';
import { useEffectOrder } from './useEffectOrder';
import { AnimatePresence, m } from 'motion/react';
import type { NativeTextAnimation, NativeTextFont, NativeTextTypography } from './types';
import { engineCapabilities, getMotionEngineMeta } from './engines';
import { NativeTypographyControls } from './NativeTypographyControls';
import { backdropHelp, effectNames, type LayerEffect } from './effectModel';
import type { NativeTextRangeInspector } from './nativeTextRuns';
import { resolveStateText } from './stateTypography';
import { DEFAULT_TEXT_FILL, resolveTextFill } from './nativeTextModel';
import { NumberInput, type PrecisionOptions } from '../components/PrecisionInput';
import { PrecisionSlider } from '../components/MaterialSlider';
import { MaterialSelect } from '../components/MaterialSelect';
import { TypographyPopover } from './TypographyPopover';
import { StrokeSelector } from './StrokeSelector';
import { LayoutControls } from './LayoutControls';
import type { LayoutAction, LayoutReference } from './layoutActions';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { ColorSpectrumPicker } from '../components/ColorSpectrumPicker';
import { HexField } from '../components/HexCopyButton';
import { EyedropperButton } from '../components/EyedropperButton';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/iconRegistry';
import {
  getGroupChildren,
  getLayerMap,
  getSiblingLayers,
  getTopmostSelectedIds,
} from './hierarchy';
import { triggerInfo } from './interactionMetadata';
import { transitionSummary } from './motionMath';
import { PrototypePanel } from './PrototypePanel';
import { SelectionColorsSection } from './SelectionColorsSection';
import type { SvgConversionSummary } from './materializeSvg';
import { resolveSvgAppearance } from './svgPaint';
import { artworkGradientOverlay, artworkPaintPlan } from './artworkPaint';
import { resolveStrokeTrim } from './strokeTrim';
import { addGradientStop, defaultGradient, editGradientStop, gradientStopId, type PaintChannel } from './nativePaint';
import {
  SHAPE_CATEGORIES,
  SHAPE_DEFINITIONS,
  getShapeDefinition,
  isBoxShape,
  supportsStrokeAlignment,
  resolveShapeLayerProps,
  resolveShapeType,
  shapeSupportsStrokeJoin,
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
  type SvgEditMode,
  type VectorPaint,
  type VectorGeometry,
  type VectorPathLayer,
  type BezierAnchor,
  type HandleMode,
} from './types';

export type InspectorTab = 'design' | 'prototype';

type PropertiesPanelProps = {
  boardBackground: string;
  boardBackgroundIsCustom: boolean;
  onBoardBackgroundChange: (color?: string) => void;
  pointEdit: PointEditSelection | null;
  onCommitVectorGeometry: (id: string, geometry: VectorGeometry, label: string) => void;

  onStartPointEdit: (id: string) => void;
  onDeleteVectorAnchors: (ids: string[]) => void;
  onRenameLayer: (id: string, name: string) => void;
  onEditNativeText: (id: string) => void;
  onNativeTextFontChange: (id: string, font?: NativeTextFont) => void;
  onNativeTextTypographyChange: (id: string, typography: NativeTextTypography) => void;
  nativeTextRange?: NativeTextRangeInspector;
  onNativeTextAnimationChange: (id: string, animation: NativeTextAnimation) => void;
  preview: boolean;
  inspectorTab: InspectorTab;
  onChangeInspectorTab: (tab: InspectorTab) => void;
  motionEngine: MotionEngine;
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
  onBatchPatchLayers: (layerIds: string[], patch: Partial<LayerProps> | ((props: LayerProps, index: number) => Partial<LayerProps>)) => void;
  onResetLayer: (layerId: string, prop: keyof LayerProps, ...additionalProps: (keyof LayerProps)[]) => void;
  onMoveOrder: (layerId: string, direction: -1 | 1) => void;
  onReparentOut?: (layerId: string) => void;
  onGroupSelection: () => void;
  onUngroupSelection: (groupIds?: string[]) => void;
  onChangeShapeType: (layerId: string, shapeType: ShapeType) => void;
  onOpenIconsForLayer: (layerId: string) => void;
  onSetSvgEditMode: (layerId: string, mode: SvgEditMode) => void;
  onReviewSvgConversion: (id: string) => SvgConversionSummary;
  onConvertSvg: (id: string) => SvgConversionSummary;
  onUpdateSvgSlotPaint: (layerId: string, slotId: string, paint: VectorPaint) => void;
  onRestoreSvgSlotPaint: (layerId: string, slotId: string) => void;
  selectedEdge: string | null;
  onSelectEdge: (id: string | null) => void;
  onRenameState: (stateId: string, name: string) => StateNameValidation;
  onUpdateStateInteractions: (stateId: string, interactions: StateInteraction[], historyLabel?: string) => void;
};

const precisionFields = {
  x: { label: 'X', unit: 'px', precision: { icon: 'positionX', description: 'Horizontal position', decimals: 2 } },
  y: { label: 'Y', unit: 'px', precision: { icon: 'positionY', description: 'Vertical position', decimals: 2 } },
  width: { label: 'W', unit: 'px', min: 16, max: 640, precision: { icon: 'distributeX', description: 'Width', decimals: 2 } },
  height: { label: 'H', unit: 'px', min: 16, max: 640, precision: { icon: 'distributeY', description: 'Height', decimals: 2 } },
  rotation: { label: 'Rotation', unit: '°', min: -180, max: 180, precision: { icon: 'rotateCW', description: 'Rotation in degrees', decimals: 2 } },
  scale: { label: 'Scale', unit: '×', min: 0.25, max: 2.5, step: 0.01, precision: { icon: 'fitScreen', description: 'Uniform scale multiplier', decimals: 2 } },
  opacity: { label: 'Layer opacity', unit: '%', min: 0, max: 100, precision: { icon: 'contrast', description: 'Layer opacity percentage', decimals: 2 } },
} as const satisfies Record<string, { label: string; unit: string; min?: number; max?: number; step?: number; precision: PrecisionOptions }>;

function NativePaintField({ controls, channel, paint, seed, onChange, active, onActivate, onDeactivate, pickerOpen, onPickerOpenChange }: {
  controls?: React.ReactNode;
  channel: PaintChannel;
  paint: VectorPaint;
  seed: string;
  onChange: (paint: VectorPaint) => void;
  active: boolean;
  onActivate?: () => void;
  onDeactivate: () => void;
  pickerOpen: boolean;
  onPickerOpenChange: (open: boolean) => void;
}) {
  const title = channel === 'fill' ? 'Fill' : 'Stroke';
  const definition = paint.kind === 'gradient' ? paint.definition : undefined;
  const opacity = paint.kind === 'none' ? 1 : paint.opacity;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [draftColor, setDraftColor] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsId = useId();
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const paintGroup = useRef<HTMLDivElement>(null);
  const dismissSettings = useCallback((restoreFocus: boolean) => {
    setSettingsOpen(false);
    if (restoreFocus) settingsTrigger.current?.focus();
  }, []);
  const swatch = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: string; x: number; pointer: number } | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const laneEnds: number[] = [];
  const stops = (definition?.stops ?? []).map((stop, index) => {
    const id = gradientStopId(stop, index);
    return { ...stop, id, index, lane: 0, offset: drag.current?.id === id ? dragOffset ?? stop.offset : stop.offset };
  });
  const ordered = [...stops].sort((a, b) => a.offset - b.offset);
  for (const stop of ordered) {
    const lane = laneEnds.findIndex(end => stop.offset - end >= 0.15);
    stop.lane = lane < 0 ? laneEnds.length : lane;
    laneEnds[stop.lane] = stop.offset;
  }
  const selected = stops.find(stop => stop.id === selectedId) ?? stops[0];
  const color = selected?.color ?? (paint.kind === 'solid' ? paint.color : seed);
  const stopLabel = (stop: typeof selected) => title + ' stop ' + (stop.index + 1);
  const trackPaint = 'linear-gradient(90deg, ' + ordered.map(stop =>
    normalizeHex(stop.color) + Math.round(stop.opacity * 255).toString(16).padStart(2, '0') + ' ' + stop.offset * 100 + '%',
  ).join(', ') + ')';

  const patch = (next: NativeGradient, alpha = opacity) => onChange({ kind: 'gradient', gradientId: channel, opacity: alpha, definition: next });
  const editStop = (id: string, change: Partial<NativeGradient['stops'][number]>) => {
    if (definition) patch(editGradientStop(definition, id, change));
  };
  const offsetAt = (x: number) => {
    const rect = track.current?.getBoundingClientRect();
    return rect?.width ? clamp((x - rect.left) / rect.width, 0, 1) : 0.5;
  };
  const select = (id: string) => {
    setSelectedId(id);
    if (id !== selected?.id) {
      setDraftColor(null);
    }
  };
  const remove = (id: string) => {
    if (!definition || stops.length <= 2) return;
    const remaining = stops.filter(stop => stop.id !== id);
    const index = stops.findIndex(stop => stop.id === id);
    const next = selected?.id === id ? remaining[Math.min(index, remaining.length - 1)] : selected;
    if (next) select(next.id);
    patch({ ...definition, stops: remaining.map(({ id, offset, color, opacity }) => ({ id, offset, color, opacity })) });
    requestAnimationFrame(() => {
      if (next) track.current?.parentElement?.querySelector<HTMLButtonElement>(`[data-stop-index="${remaining.indexOf(next)}"]`)?.focus();
    });
  };
  const cancelDrag = () => {
    drag.current = null;
    setDragOffset(null);
  };
  const add = (offset: number) => {
    if (!definition || stops.length >= 16) return;
    const id = crypto.randomUUID();
    patch(addGradientStop(definition, offset, id));
    select(id);
  };
  useEffect(() => {
    const escapeDrag = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !drag.current) return;
      event.preventDefault();
      event.stopPropagation();
      drag.current = null;
      setDragOffset(null);
    };
    window.addEventListener('keydown', escapeDrag, true);
    return () => window.removeEventListener('keydown', escapeDrag, true);
  }, []);
  const changeMode = (mode: 'solid' | NativeGradient['kind']) => {
    if (mode === 'solid') {
      setSettingsOpen(false);
      if (paint.kind !== 'solid') onChange({ kind: 'solid', color: normalizeHex(color), opacity });
      if (active) onDeactivate();
    } else {
      if (definition?.kind !== mode) patch({ ...(definition ?? defaultGradient(mode, color)), kind: mode });
      onActivate?.();
    }
  };
  const setColor = (next: string) => {
    setDraftColor(null);
    if (next === color && paint.kind !== 'none') return;
    if (selected) editStop(selected.id, { color: next });
    else onChange({ kind: 'solid', color: next, opacity });
  };
  const modeControls = <div className="paint-modes" role="group" aria-label={title + ' paint mode'}>
    {(['solid', 'linear', 'radial'] as const).map(mode => {
      const label = mode === 'solid' ? 'Solid' : mode === 'linear' ? 'Linear gradient' : 'Radial gradient';
      return <button key={mode} type="button" className="layer-mini-btn paint-mode"
        aria-label={title + ' ' + label.toLowerCase()} title={label}
        aria-pressed={(definition?.kind ?? paint.kind) === mode} onClick={() => changeMode(mode)}>
        <span aria-hidden="true" className={'paint-mode-sample is-' + mode} />
      </button>;
    })}
    {definition && selected && <div className="paint-mode-actions">
      <EyedropperButton label={stopLabel(selected)} onPick={setColor} compact />
      <button ref={settingsTrigger} type="button" className="layer-mini-btn paint-mode"
        aria-label={title + ' gradient settings'} title={title + ' gradient settings'}
        aria-haspopup="dialog" aria-expanded={settingsOpen} aria-controls={settingsOpen ? settingsId : undefined}
        onClick={() => setSettingsOpen(open => !open)}>
        <Icon name="design" size={16} />
      </button>
    </div>}
  </div>;
  const gradientControls = definition && selected && <>
    <div className="gradient-stops" role="group" aria-label={title + ' gradient stops'}
      style={{ '--stop-lanes': laneEnds.length } as React.CSSProperties}
      onKeyDown={event => {
        if (event.key !== 'Delete' && event.key !== 'Backspace' && event.key !== 'Escape') return;
        if (event.key === 'Escape' && !drag.current) return;
        event.stopPropagation();
        event.preventDefault();
        if (event.key === 'Escape') cancelDrag();
        else if (!drag.current) {
          const stop = stops[Number((event.target as HTMLElement).dataset.stopIndex)];
          remove(stop?.id ?? selected.id);
        }
      }}>
      <div className="gradient-stop-strip" ref={track} aria-label={title + ' stop track'}
        style={{ '--paint-strip': trackPaint } as React.CSSProperties}
        onClick={event => add(offsetAt(event.clientX))} />
      {stops.map(stop => <span key={stop.id} className="gradient-stop-marker"
        style={{ left: stop.offset * 100 + '%', '--stop-lane': stop.lane } as React.CSSProperties}>
        <button type="button" className="gradient-stop-handle" data-stop-index={stop.index}
          aria-label={stopLabel(stop)} title={stopLabel(stop)} aria-pressed={stop.id === selected.id}
          style={{ '--stop-color': normalizeHex(stop.color) } as React.CSSProperties}
          onClick={() => select(stop.id)}
          onFocus={() => select(stop.id)}
          onPointerDown={event => {
            if (event.button !== 0 || drag.current) return;
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: stop.id, x: event.clientX, pointer: event.pointerId };
          }}
          onPointerMove={event => {
            if (drag.current?.pointer === event.pointerId &&
              (dragOffset !== null || Math.abs(drag.current.x - event.clientX) > 2)) setDragOffset(offsetAt(event.clientX));
          }}
          onPointerUp={event => {
            if (drag.current?.pointer !== event.pointerId) return;
            const moved = Math.abs(drag.current.x - event.clientX) > 2;
            cancelDrag();
            if (moved) {
              const offset = offsetAt(event.clientX);
              if (offset !== definition.stops[stop.index].offset) editStop(stop.id, { offset });
            }
          }}
          onLostPointerCapture={cancelDrag} onPointerCancel={cancelDrag} />
      </span>)}
    </div>
    <div className="gradient-stops-heading">
      <span>Stops</span>
      <button type="button" className="layer-mini-btn" title="Add stop" aria-label={`Add ${title} stop`}
        disabled={stops.length >= 16} onClick={() => {
          // Split the widest gap so the new stop stays easy to grab.
          const offsets = [0, ...ordered.map(stop => stop.offset), 1];
          let start = 0;
          let end = 0;
          for (let i = 1; i < offsets.length; i++) {
            if (offsets[i] - offsets[i - 1] > end - start) {
              start = offsets[i - 1];
              end = offsets[i];
            }
          }
          add((start + end) / 2);
        }}><Icon name="add" size={16} /></button>
    </div>
    <AnimatePresence initial={false}>{stops.map(stop => <InspectorItem key={stop.id}><div className={'gradient-stop-row' + (stop.id === selected.id ? ' is-selected' : '')}
        onFocus={() => select(stop.id)} onClick={event => {
          if (event.target === event.currentTarget) select(stop.id);
        }}>
        <PaintPercent label={stopLabel(stop) + ' position'} value={stop.offset}
          onChange={offset => editStop(stop.id, { offset })} />
        <button type="button" className="swatch-picker swatch-picker-btn" aria-label={stopLabel(stop) + ' color'}
          title={'Select ' + stopLabel(stop)} aria-pressed={stop.id === selected.id}
          style={{ backgroundColor: stop.color }} onClick={() => select(stop.id)} />
        <PaintHex label={stopLabel(stop)} color={stop.color} onChange={color => editStop(stop.id, { color })} />
        <PaintPercent label={stopLabel(stop) + ' opacity'} value={stop.opacity}
          onChange={opacity => editStop(stop.id, { opacity })} />
        <button type="button" className="layer-mini-btn gradient-row-remove" aria-label={'Remove ' + stopLabel(stop)}
          title={'Remove ' + stopLabel(stop)} disabled={stops.length <= 2}
          onClick={event => { event.stopPropagation(); remove(stop.id); }}>
          <Icon name="close" size={16} />
        </button>
      </div></InspectorItem>)}</AnimatePresence>
  </>;
  const geometryControls = definition && <>
    <h5 className="gradient-settings-title">{title} gradient settings</h5>
    {onActivate && <button type="button" className="tool-chip" aria-pressed={active}
      onClick={active ? onDeactivate : onActivate}>Edit {channel} gradient on canvas</button>}
    <div className="precision-grid">
      {(definition.kind === 'linear' ? ['x1', 'y1', 'x2', 'y2'] as const : ['cx', 'cy', 'r'] as const).map(key =>
        <NumberInput key={key} min={0} max={100} unit="%" label={title + ' gradient ' + key}
          displayLabel={key === 'r' ? 'Radius' : key.toUpperCase()} showLabel liveTyping
          precision={{ icon: key === 'r' ? 'contrast' : key.startsWith('y') || key === 'cy' ? 'positionY' : 'positionX',
            description: key === 'r' ? 'Gradient radius' : 'Gradient ' + key.toUpperCase(), decimals: 0 }}
          value={definition[key] * 100} onChange={next => patch({ ...definition, [key]: next / 100 })} />)}
    </div>
  </>;
  const isNone = paint.kind === 'none';
  const togglePicker = (open: boolean) => {
    setDraftColor(null);
    setSettingsOpen(false);
    onPickerOpenChange(open);
  };
  const gradientSwatch = definition?.kind === 'radial'
    ? trackPaint.replace('linear-gradient(90deg,', 'radial-gradient(circle,')
    : definition ? trackPaint : undefined;
  return <div ref={paintGroup} className="prop-group unified-paint" onKeyDown={event => {
    if (pickerOpen && event.key === 'Escape' && !event.defaultPrevented) {
      event.stopPropagation();
      togglePicker(false);
      swatch.current?.focus();
    }
  }}>
    <InspectorSection title={title} onCollapse={() => togglePicker(false)} actions={<>
        <button type="button" className={'none-paint-btn' + (isNone ? ' is-active' : '')}
          aria-label={`Set ${title} to none`} aria-pressed={isNone}
          onClick={() => isNone ? changeMode('solid') : onChange({ kind: 'none' })}>None</button>
      </>}>
    <div className="color-hex-row paint-summary">
      <button ref={swatch} type="button" className={'swatch-picker swatch-picker-btn' + (isNone ? ' is-none' : '')}
        aria-label={title + ' color'} aria-expanded={pickerOpen} title={`Edit ${channel} paint`}
        style={isNone ? undefined : { backgroundColor: color, backgroundImage: gradientSwatch }}
        onClick={() => togglePicker(!pickerOpen)} />
      {definition || isNone
        ? <span className="paint-summary-type">{isNone ? 'None' : definition?.kind === 'linear' ? 'Linear' : 'Radial'}</span>
        : <>
          <PaintHex label={title} color={color} onChange={setColor} />
          <EyedropperButton label={title} onPick={setColor} compact />
        </>}
      {!isNone && <PaintPercent label={title + (definition ? ' gradient opacity' : ' opacity')} value={opacity}
        onChange={alpha => definition ? patch(definition, alpha) : onChange({ kind: 'solid', color, opacity: alpha })} />}
    </div>
    <InspectorReveal open={pickerOpen}><div className="prop-spectrum-popover">
      {modeControls}
      <ColorSpectrumPicker label={selected ? stopLabel(selected) : title} value={draftColor ?? color}
        showHexInput={false} showEyedropper={false}
        onChange={(value, { isDragging }) => isDragging ? setDraftColor(value) : setColor(value)} />
      <InspectorReveal open={!!gradientControls}>{gradientControls}</InspectorReveal>
      <TypographyPopover id={settingsId} onDismiss={dismissSettings}
        content={settingsOpen && definition && settingsTrigger.current ? {
          label: title + ' gradient settings', anchor: settingsTrigger.current,
          sideBoundary: paintGroup.current ?? undefined, children: geometryControls,
        } : null} />
    </div></InspectorReveal>
    {controls}
    </InspectorSection>
  </div>;
}

function PaintPercent({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <NumberInput density="compact" label={label} value={value * 100} min={0} max={100} unit="%"
    precision={{ icon: 'contrast', description: label, decimals: 0 }}
    liveTyping onChange={next => onChange(next / 100)} />;
}

function PaintHex({ label, color, onChange }: { label: string; color: string; onChange: (color: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <HexField label={label} value={color}><input type="text" className="hex-input" aria-label={label + ' hex value'} spellCheck={false}
    value={draft ?? normalizeHex(color)} maxLength={7}
    onFocus={event => event.currentTarget.select()} onBlur={() => setDraft(null)}
    onChange={event => {
      const value = event.currentTarget.value;
      setDraft(value);
      const trimmed = value.trim();
      if (/^#?[0-9a-f]{6}$/i.test(trimmed)) onChange(normalizeHex(trimmed.startsWith('#') ? trimmed : '#' + trimmed));
    }} /></HexField>;
}

const effectIcons = { 'drop-shadow':'layers', 'inner-shadow':'contrast', 'layer-blur':'draft', 'background-blur':'grid_view' } as const;
const effectOptions = (Object.keys(effectNames) as LayerEffect['type'][]).map(value=>({
  value, label:effectNames[value], icon:<Icon name={effectIcons[value]} size={16}/>,
  description:value==='background-blur'?backdropHelp:undefined,
}));
const effectId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');

function EffectsSection({ ids, states, stateIndex, apply }: {
  ids: string[];
  states: ComponentState[];
  stateIndex: number;
  apply: PropertiesPanelProps['onBatchPatchLayers'];
}) {
  const [open, setOpen] = useState<string[]>([]);
  const order=useEffectOrder();
  const stacks = ids.map(id => resolveLayerProps(states, stateIndex, id).effects ?? []);
  const count = Math.max(...stacks.map(stack => stack.length));
  function add(type: LayerEffect['type']) {
    const newEffects = ids.map((): LayerEffect => ({
      id: effectId(),
      type, visible: true, x: 0, y: 4, blur: 8, spread: 0,
      color: '#000000', opacity: .2,
    }));
    apply(ids, (props, index) => ({ effects: [...(props.effects ?? []), newEffects[index]] }));
    setOpen(current=>[...current,newEffects[0].id]);
  }
  return <section className="prop-group layer-effects" aria-label="Effects">
    <InspectorSection title="Effects" actions={expand=><MaterialSelect<string> label="Add effect" value="" placeholder="Add effect"
      className="effect-add" triggerIcon={<Icon name="add" size={18}/>} options={effectOptions}
      onChange={type=>{add(type as LayerEffect['type']);expand();}}/>}>
    <AnimatePresence initial={false}>{Array.from({ length: count }, (_, i) => {
      // Align at the appended end so a multi-add stays editable even on unequal stacks.
      const slot = (stack: LayerEffect[]) => stack.length - count + i;
      const row = stacks.map(stack => stack[slot(stack)]);
      const effect = row.find(Boolean)!;
      // Partial rows edit only layers that own the slot. Leave other variants inheriting.
      const update = (change: (stack: LayerEffect[]) => LayerEffect[]) =>
        apply(ids.filter((_,index) => row[index]), props => ({ effects: change(props.effects ?? []) }));
      const mixed = (key: keyof LayerEffect) => row.some(item => item?.[key] !== effect[key]);
      const patch = (value: Partial<LayerEffect>) => update(stack =>
        stack.map((item, index) => slot(stack) === index ? { ...item, ...value } : item));
      const move = (by:number) => update(stack => {
        const next = stack.slice();
        const at = slot(stack);
        next.splice(at+by,0,...next.splice(at,1));
        return next;
      });
      const shadow = row.every(item=>!item || item.type.endsWith('-shadow'));
      const expanded = open.includes(effect.id);
      const min = Math.max(...stacks.map(stack=>count-stack.length));
      const label = mixed('type') ? row.some(item=>!item) ? 'Partial' : 'Mixed' : effectNames[effect.type];
      const hide = effect.visible && !row.some(item => item && !item.visible);
      const toggle = (hide ? 'Hide ' : 'Show ') + (shadow ? 'shadow' : 'effect');
      return <InspectorItem key={effect.id}><m.div className="effect-row" {...order.position(i)}>
        <div className="effect-head">
          <button type="button" className="layer-mini-btn effect-grip" aria-label={'Reorder '+label}
            title="Drag to reorder or use Up and Down" aria-keyshortcuts="ArrowUp ArrowDown"
            disabled={i<min || count-min<2}
            onPointerDown={e=>order.start(e,i,min,move)}
            onKeyDown={e=>{
              if(e.key!=='ArrowUp' && e.key!=='ArrowDown')return;
              e.preventDefault();e.stopPropagation();
              const by=e.key==='ArrowUp'?-1:1;
              if(i+by>=min && i+by<count)move(by);
            }}><Icon name="drag" size={16}/></button>
          <MaterialSelect<string> label="Effect type" className="effect-type" value={mixed('type')?'':effect.type}
            placeholder={label} triggerIcon={<Icon name={effectIcons[effect.type]} size={17}/>}
            options={effectOptions}
            onChange={type=>patch({ type:type as LayerEffect['type'] })}/>
          <button type="button" className="effect-name" title={effect.type==='background-blur'?backdropHelp:label}
            aria-label={label+' settings'} aria-expanded={expanded} aria-controls={effect.id + "-settings"}
            onClick={()=>setOpen(current=>expanded?current.filter(id=>id!==effect.id):[...current,effect.id])}>
            {label}
          </button>
          <button type="button" className="layer-mini-btn" title={toggle} aria-label={toggle}
            aria-pressed={mixed('visible') ? 'mixed' : effect.visible} onClick={() => patch({ visible: !hide })}>
            <Icon name={hide ? 'eye' : 'eyeOff'} size={16}/>
          </button>
          <button type="button" className="layer-mini-btn" title="Remove effect" aria-label={shadow ? 'Remove shadow' : 'Remove effect'}
            onClick={() => update(stack => stack.filter((_, index) => index !== slot(stack)))}>
            <Icon name="delete" size={16}/>
          </button>
        </div>
        <InspectorReveal open={expanded} id={effect.id + "-settings"}>
          <PrecisionSlider label="Blur" unit="px" min={0} max={128} step={1}
            precision={{icon:'contrast',description:'Blur',decimals:2}} value={effect.blur}
            mixed={mixed('blur')} onChange={blur=>patch({blur})}/>
          <InspectorReveal open={shadow}>
          <div className="precision-grid">
            {(['x','y'] as const).map(key => <NumberInput key={key} {...precisionFields[key]}
              label={'Shadow ' + key.toUpperCase()} min={-512} max={512} step={1}
              mixed={mixed(key)} value={effect[key]} onChange={v => patch({ [key]: v })} />)}
          </div>
          <PrecisionSlider label="Spread" unit="px" min={-64} max={64} step={1}
            precision={{icon:'fitScreen',description:'Spread',decimals:2}} value={effect.spread}
            mixed={mixed('spread')} onChange={spread=>patch({spread})}/>
          <ColorOpacityField title="Shadow" color={effect.color} opacity={effect.opacity} inline sliderOpacity
            mixedColor={mixed('color')} mixedOpacity={mixed('opacity')} showOpacitySummary={false}
            onColorChange={color => patch({ color })} onOpacityChange={opacity => patch({ opacity })}/>
          </InspectorReveal>
        </InspectorReveal>
      </m.div></InspectorItem>;
    })}</AnimatePresence>
    </InspectorSection>
  </section>;
}

function ColorOpacityField({
  controls,
  title,
  color,
  opacity,
  isNone = false,
  allowNone = false,
  opacityOverridden = false,
  onColorChange,
  onOpacityChange,
  onToggleNone,
  onRestoreColor,
  onResetOpacity,
  showOpacitySummary = true,
  mixedColor = false,
  inline = false,
  sliderOpacity = false,
  mixedOpacity = false,
}: {
  controls?: React.ReactNode;
  title: string;
  color: string;
  opacity: number;
  isNone?: boolean;
  allowNone?: boolean;
  opacityOverridden?: boolean;
  onColorChange: (hex: string) => void;
  onOpacityChange: (alpha: number) => void;
  onToggleNone?: (makeNone: boolean) => void;
  onRestoreColor?: () => void;
  onResetOpacity?: () => void;
  showOpacitySummary?: boolean;
  mixedColor?: boolean;
  inline?: boolean;
  sliderOpacity?: boolean;
  mixedOpacity?: boolean;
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

  const pct = isNone ? 0 : sliderOpacity ? Number((opacity * 100).toFixed(2)) : Math.round(opacity * 100);
  const displayedHex = hexFocused ? hexDraft : isNone ? 'none' : mixedColor ? '' : safeHex;
  const OpacityInput = sliderOpacity ? PrecisionSlider : NumberInput;
  const opacityControl = <OpacityInput
    label={`${title} opacity`}
    value={pct}
    mixed={mixedOpacity}
    placeholder={mixedOpacity ? 'Mixed' : undefined}
    unit="%"
    precision={{ icon: 'contrast', description: title + ' opacity', decimals: sliderOpacity ? 2 : 0 }}
    showLabel labelPosition="inline" liveTyping
    min={0}
    max={100}
    step={1}
    disabled={isNone}
    overridden={opacityOverridden}
    onReset={onResetOpacity}
    onChange={nextPct => onOpacityChange(clamp(nextPct / 100, 0, 1))}
  />;

  const fields = <>
      <div className="color-hex-row">
        <button
          type="button"
          className={
            'swatch-picker swatch-picker-btn' +
            (isNone ? ' is-none' : '') +
            (spectrumOpen ? ' is-open' : '')
          }
          title={`Open ${title.toLowerCase()} color spectrum`}
          aria-label={`${title} color`}
          aria-expanded={spectrumOpen}
          style={isNone ? undefined : { backgroundColor: safeHex }}
          onClick={() => setSpectrumOpen(!spectrumOpen)}
        />
        <HexField label={title} value={isNone || mixedColor ? undefined : safeHex}>
          <input
            type="text"
            className={'hex-input' + (isNone ? ' is-none-text' : '')}
            aria-label={`${title} hex value`}
            placeholder={mixedColor ? 'Mixed' : undefined}
            value={displayedHex}
            maxLength={7}
            title={onRestoreColor ? 'Clear and press Enter to restore the default color' : undefined}
            onFocus={e => {
              setHexFocused(true);
              setHexDraft(isNone ? 'none' : mixedColor ? '' : safeHex);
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
            onKeyDown={event => {
              if (onRestoreColor && event.key === 'Enter' && !hexDraft.trim()) {
                event.preventDefault();
                onRestoreColor();
                event.currentTarget.blur();
              }
            }}
          />
        </HexField>
        <EyedropperButton
          label={title}
          compact
          onPick={nextHex => onColorChange(nextHex)}
        />
        {showOpacitySummary && <span className="opacity-pill">{isNone ? 'None' : `${pct}%`}</span>}
      </div>

      <InspectorReveal open={spectrumOpen}>
        <div className="prop-spectrum-popover">
          <ColorSpectrumPicker
            label={title}
            value={safeHex}
            showHexInput={false}
            showEyedropper={false}
            onChange={onColorChange}
          />
        </div>
      </InspectorReveal>

      {opacityControl}
      {controls}
  </>;
  if (inline) return fields;
  return (
    <div className="prop-group">
      <InspectorSection title={title} actions={<>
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
        </>}>

        {fields}
      </InspectorSection>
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
      <MaterialSelect
        label="Fill rule"
        value={geometry.fillRule}
        onChange={next => onCommit(layer.id, { ...geometry, fillRule: next as VectorGeometry['fillRule'] }, 'Change fill rule')}
        options={[{ value: "nonzero", label: "Nonzero" }, { value: "evenodd", label: "Even–odd" }]}
      />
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
        <div className="precision-grid">
          <NumberInput label="Anchor X" value={active.anchor.x} onChange={x => update({ ...active.anchor, x }, 'Set anchor X')} />
          <NumberInput label="Anchor Y" value={active.anchor.y} onChange={y => update({ ...active.anchor, y }, 'Set anchor Y')} />
        </div>
        <label className="proto-inline-field">
          <span className="proto-inline-label">Handle mode</span>
          <MaterialSelect
            label="Handle mode"
            value={active.anchor.handleMode}
            onChange={next => update(setHandleMode(active.path, active.index, next as HandleMode), 'Change handle mode')}
            options={[{ value: "corner", label: "Corner" }, { value: "smooth", label: "Smooth" }, { value: "mirrored", label: "Mirrored" }, { value: "independent", label: "Independent" }]}
          />
        </label>
        {active.anchor.handleMode !== 'corner' && (['inHandle', 'outHandle'] as const).map(side => {
          const handle = active.anchor[side] ?? { dx: 0, dy: 0 };
          const label = side === 'inHandle' ? 'Incoming' : 'Outgoing';
          return <div className="precision-grid" key={side}>
            <NumberInput label={label + ' handle X'} value={handle.dx} onChange={dx => update(moveBezierHandle(active.anchor, side, { ...handle, dx }), 'Set handle X')} />
            <NumberInput label={label + ' handle Y'} value={handle.dy} onChange={dy => update(moveBezierHandle(active.anchor, side, { ...handle, dy }), 'Set handle Y')} />
          </div>;
        })}
      </>}
    </>}
  </section>;
}

function SvgConversionAction({ review, convert }: { review: () => SvgConversionSummary; convert: () => SvgConversionSummary }) {
  const [report, setReport] = useState<SvgConversionSummary>();
  const trigger = useRef<HTMLButtonElement>(null);
  const dismiss = () => { setReport(undefined); trigger.current?.focus(); };
  return (
    <section className="prop-group svg-conversion" onKeyDown={event => {
      if (event.key === 'Escape' && report) {
        event.stopPropagation();
        dismiss();
      }
    }}>
      <button ref={trigger} type="button" className="tool-chip" onClick={() => report ? dismiss() : setReport(review())}
        aria-expanded={report !== undefined}>
        <Icon name="ungroup" size={15} />
        Convert to editable layers
      </button>
      <InspectorReveal open={!!report}>{report && <>
        <div className="svg-conversion-summary" role="status">
          {'blocked' in report ? report.blocked : <>
            <p>{report.paths} editable {report.paths === 1 ? 'path' : 'paths'} · {report.preserved} preserved SVG {report.preserved === 1 ? 'layer' : 'layers'}</p>
            {report.limitations.length > 0 && <p>Preserved SVG keeps its original geometry. {report.limitations.join(', ')}.</p>}
          </>}
        </div>
        <div className="svg-conversion-actions">
          {'blocked' in report || <button type="button" className="tool-chip" onClick={() => setReport(convert())}>Convert SVG</button>}
          <button type="button" className="tool-chip" onClick={dismiss}>
            {'blocked' in report ? 'Close' : 'Cancel'}
          </button>
        </div>
      </>}</InspectorReveal>
    </section>
  );
}

export function PropertiesPanel({
  boardBackground,
  boardBackgroundIsCustom,
  onBoardBackgroundChange,
  pointEdit,
  onCommitVectorGeometry,
  onStartPointEdit,
  onDeleteVectorAnchors,
  onRenameLayer,
  onEditNativeText,
  onNativeTextFontChange,
  onNativeTextTypographyChange,
  nativeTextRange,
  onNativeTextAnimationChange,
  preview,
  inspectorTab,
  onChangeInspectorTab,
  motionEngine,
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
  onReviewSvgConversion,
  onConvertSvg,
  onUpdateSvgSlotPaint,
  onRestoreSvgSlotPaint,
  selectedEdge, onSelectEdge,
  onRenameState,
  onUpdateStateInteractions,
}: PropertiesPanelProps) {
  const currentState = states[stateIndex] ?? states[0];
  const [openPaintPicker, setOpenPaintPicker] = useState<string | null>(null);
  const paintPicker = (layerId: string, channel: PaintChannel) => {
    const key = JSON.stringify([currentState.id, layerId, channel]);
    return {
      pickerOpen: openPaintPicker === key,
      onPickerOpenChange: (open: boolean) => setOpenPaintPicker(current => open ? key : current === key ? null : current),
    };
  };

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
              {getMotionEngineMeta(motionEngine).label}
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
                  <li key={rule.id} className="preview-rule-chip" title={triggerInfo(rule).description}>
                    <Icon name={triggerInfo(rule).icon} size={14}/>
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
      {inspectorTab === 'design' && <span className="state-pill">
        {currentState.isBase ? `Base · ${currentState.name}` : currentState.name}
      </span>}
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
          onNativeTextAnimationChange={onNativeTextAnimationChange}
          selectedEdge={selectedEdge} onSelectEdge={onSelectEdge}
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
            <InspectorSection title="Cartesian Position">
            <div className="precision-grid" key={currentState.id}>
              <NumberInput
                {...precisionFields.x}
                value={root.x}
                overridden={isRootOverridden(currentState, 'x')}
                onReset={currentState.isBase ? undefined : () => onResetRoot('x')}
                onChange={v => onUpdateRoot('x', v)}
              />
              <NumberInput
                {...precisionFields.y}
                value={root.y}
                overridden={isRootOverridden(currentState, 'y')}
                onReset={currentState.isBase ? undefined : () => onResetRoot('y')}
                onChange={v => onUpdateRoot('y', v)}
              />
            </div>
            <p className="coord-hint">Origin (0, 0) is canvas center; +Y moves up.</p>
            </InspectorSection>
          </div>

          <div className="prop-group">
            <InspectorSection title="Transform">
            <div className="precision-grid" key={currentState.id}>
              <NumberInput
                {...precisionFields.rotation}
                value={root.rotation}
                overridden={isRootOverridden(currentState, 'rotation')}
                onReset={currentState.isBase ? undefined : () => onResetRoot('rotation')}
                onChange={v => onUpdateRoot('rotation', v)}
              />
              <NumberInput
                {...precisionFields.scale}
                value={root.scale}
                overridden={isRootOverridden(currentState, 'scale')}
                onReset={currentState.isBase ? undefined : () => onResetRoot('scale')}
                onChange={v => onUpdateRoot('scale', v)}
              />
            </div>
            </InspectorSection>
          </div>
        </div>
      </aside>
    );
  }

  if (selection.type === 'none') {
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        {inspectorTab === 'design' && (
          <div className="inspector-body">
            <section className="board-background-control" aria-label="Board background">
              <h3>Board background</h3>
              <ColorSpectrumPicker
                label="Board background"
                value={boardBackground}
                onChange={(color, { isDragging }) => {
                  if (!isDragging && color !== boardBackground) onBoardBackgroundChange(color);
                }}
              />
              <button type="button" className="tool-chip" disabled={!boardBackgroundIsCustom}
                onClick={() => onBoardBackgroundChange()}>
                Reset to default background
              </button>
            </section>
          </div>
        )}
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

  // Multi-selection shared/mixed property inspector
  const effects = <EffectsSection key={JSON.stringify([currentState.id,selectedIds])} ids={selectedIds}
    states={states} stateIndex={stateIndex} apply={onBatchPatchLayers}/>;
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
    const alignments = activePropsList.map(props => props.strokeAlignment ?? 'center');
    const canAlign = activeIds.every((id, index) => {
      const item = layers.find(candidate => candidate.id === id);
      return item && supportsStrokeAlignment(item, activePropsList[index]);
    });
    const sharedScope = JSON.stringify([currentState.id, ...activeIds]);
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

          <LayoutControls key={sharedScope} layers={layers} selection={selectedIds} onAction={onLayoutAction}
            position={<div className="precision-grid">
              <NumberInput
                {...precisionFields.x}
                value={sharedX.value}
                mixed={sharedX.mixed}
                onChange={v => onBatchPatchLayers(activeIds, { x: v })}
              />
              <NumberInput
                {...precisionFields.y}
                value={sharedY.value}
                mixed={sharedY.mixed}
                onChange={v => onBatchPatchLayers(activeIds, { y: v })}
              />
            </div>}
            rotation={
              <NumberInput
                {...precisionFields.rotation}
                value={sharedRot.value}
                mixed={sharedRot.mixed}
                onChange={v => onBatchPatchLayers(activeIds, { rotation: v })}
              />
            } />
          <div className="prop-group dimensions-controls">
            <InspectorSection title="Appearance" actions={(sharedRot.mixed || sharedScale.mixed || sharedOp.mixed) && <span className="mixed-badge">Mixed values</span>}>
            <div className="precision-grid">
              <NumberInput
                {...precisionFields.scale}
                value={sharedScale.value}
                mixed={sharedScale.mixed}
                onChange={v => onBatchPatchLayers(activeIds, { scale: v })}
              />
            </div>
            <PrecisionSlider
              {...precisionFields.opacity}
              value={sharedOp.value * 100}
              mixed={sharedOp.mixed}
              onChange={v => onBatchPatchLayers(activeIds, { opacity: clamp(v / 100, 0, 1) })}
            />
            </InspectorSection>
          </div>

          {hasPaintable && firstPaintableProps && (
            <div className="prop-group">
              <InspectorSection title="Shared Fill" actions={isMixedFill && <span className="mixed-badge">Mixed</span>}>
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
              />
              </InspectorSection>
            </div>
          )}

          {canAlign && <InspectorSection title="Stroke">
            <StrokeSelector kind="alignment" value={alignments.every(a => a === alignments[0]) ? alignments[0] : ''}
              onChange={value => value && onBatchPatchLayers(activeIds, { strokeAlignment: value })} />
          </InspectorSection>}
          {effects}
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
  const stateText = layer.kind === 'text' ? resolveStateText(layer, states, stateIndex) : undefined;
  const textSizing = stateText?.typography?.sizing;
  const intrinsicWidth = textSizing === 'auto-width';
  const intrinsicHeight = intrinsicWidth || textSizing === 'auto-height';
  const siblings = getSiblingLayers(layers, layer.parentId);
  const siblingIdx = siblings.findIndex(l => l.id === layer.id);
  const groupChildCount = isGroup ? getGroupChildren(layers, layer.id).length : 0;
  const shapeDef = getShapeDefinition(resolveShapeType(layer));
  const props = resolveShapeLayerProps(states, stateIndex, layer);
  const textFill = layer.kind === 'text' ? resolveTextFill(props) : undefined;
  const rootProps = resolveRootProps(states, stateIndex);
  const cornerSliderMax = Math.max(0, Math.min(props.width, props.height) / 2);
  const svgAppearance = layer.kind === 'icon' ? resolveSvgAppearance(layer, states, stateIndex) : null;
  const isImportedSvg = Boolean(svgAppearance?.isImportedSvg);
  const importedPaint = isImportedSvg && layer.graphic?.nodes?.length && svgAppearance?.mode === 'override';
  const importedOverlay = importedPaint && artworkGradientOverlay(layer, states, stateIndex);
  const showUniformPaintControls =
    !isGroup &&
    (layer.kind === 'shape' || !svgAppearance || !isImportedSvg || svgAppearance.mode === 'override');
  const layerScope = JSON.stringify([currentState.id, layer.id]);
  const layerOpacityPct = clamp(props.opacity ?? 1, 0, 1) * 100;
  const isFillNone = showUniformPaintControls && svgAppearance
    ? svgAppearance.fillPaint.kind === 'none'
    : (layer.kind === 'shape' || layer.kind === 'path') && props.fillPaint?.kind === 'none';
  const isStrokeNone = showUniformPaintControls && svgAppearance
    ? svgAppearance.strokePaint.kind === 'none'
    : (layer.kind === 'shape' || layer.kind === 'path' || layer.kind === 'text') && props.strokePaint?.kind === 'none';

  const strokeControls = showUniformPaintControls && (
    <div className="prop-group">
      {supportsStrokeAlignment(layer, props) && <StrokeSelector kind="alignment" value={props.strokeAlignment ?? 'center'}
        onChange={value => value && onUpdateLayer(layer.id, 'strokeAlignment', value)} />}
      <PrecisionSlider
        label="Stroke thickness"
        value={props.strokeWidth}
        unit="px" precision={{ icon: 'strokeThickness', description: 'Stroke thickness', decimals: 2 }} liveTyping
        min={layer.kind === 'shape' && shapeDef.isOpenPath ? 1 : 0}
        sliderMax={24}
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
      <InspectorReveal open={(layer.kind === 'path' || layer.kind === 'shape') && props.strokeWidth > 0}>
        <StrokeSelector kind="style" value={props.strokePattern ?? 'solid'}
          onChange={value => onUpdateLayer(layer.id, 'strokePattern', value)} />
        <InspectorReveal open={props.strokePattern === 'dashed' || props.strokePattern === 'dotted'}><div className="precision-grid stroke-style-grid">
          {([
            ...(props.strokePattern === 'dashed' ? [['strokeDashLength', 'Dash length', 8] as const] : []),
            ['strokeGapLength', 'Gap length', props.strokePattern === 'dotted' ? Math.max(2, props.strokeWidth * 2) : 5] as const,
            ['strokeDashOffset', 'Dash offset', 0] as const,
          ]).map(([key, label, fallback]) => <NumberInput key={key} label={label} unit="px"
            min={key === 'strokeDashOffset' ? -512 : 0.5} max={512} step={0.5} value={props[key] ?? fallback}
            precision={{ icon: 'distributeX', description: label, decimals: 2 }} showLabel liveTyping
            overridden={isLayerOverridden(currentState, layer.id, key)}
            onReset={() => onResetLayer(layer.id, key)} onChange={value => onUpdateLayer(layer.id, key, value)} />)}
        </div></InspectorReveal>
      </InspectorReveal>
      <InspectorReveal open={props.strokeWidth > 0}>
        {(isImportedSvg || layer.kind === 'icon' ||
          layer.kind === 'path' && (props.pathGeometry ?? layer.geometry)?.subpaths.some(contour => !contour.closed) ||
          layer.kind === 'shape' && shapeDef.isOpenPath) &&
          <StrokeSelector kind="cap" disabled={props.strokePattern === 'dotted'}
            value={props.strokePattern === 'dotted' ? 'round' : props.strokeLinecap ?? (isImportedSvg ? 'butt' : 'round')}
            onChange={value => onUpdateLayer(layer.id, 'strokeLinecap', value)} />}
        {(isImportedSvg || layer.kind === 'icon' ||
          layer.kind === 'path' && (props.pathGeometry ?? layer.geometry)?.subpaths.some(contour => contour.anchors.length > 2) ||
          layer.kind === 'shape' && shapeSupportsStrokeJoin(shapeDef.type, props)) &&
          <>
            <StrokeSelector kind="join" value={props.strokeLinejoin ?? (isImportedSvg || layer.kind === 'shape' && isBoxShape(shapeDef.type) ? 'miter' : 'round')}
              onChange={value => onUpdateLayer(layer.id, 'strokeLinejoin', value)} />
          </>}
      </InspectorReveal>
    </div>
  );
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
                  : layer.kind === 'path' ? 'Native vector path' : layer.kind === 'text' ? 'Text layer' : isImportedSvg
                    ? layer.graphic?.preservedReason ? 'Preserved SVG' : `Imported SVG · ${layer.graphic?.name ?? 'SVG'}`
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
              <MaterialSelect
                className="shape-type-select"
                label="Shape type"
                value={shapeDef.type}
                onChange={next => onChangeShapeType(layer.id, next as ShapeType)}
                options={SHAPE_CATEGORIES.flatMap(category => SHAPE_DEFINITIONS
                  .filter(shape => shape.category === category.id)
                  .map(shape => ({ value: shape.type, label: shape.name, group: category.label })))}
              />
            </label>
          </div>
        )}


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

        <LayoutControls key={layerScope} layers={layers} selection={selectedIds} onAction={onLayoutAction}
          center={(props.x !== 0 || props.y !== 0) && (
              <button
                type="button"
                className="layer-mini-btn"
                aria-label="Center (0, 0)"
                title="Center (0, 0)"
                onClick={() => {
                  onUpdateLayer(layer.id, 'x', 0);
                  onUpdateLayer(layer.id, 'y', 0);
                }}
              >
                <Icon name="center" size={18} />
              </button>
            )}
          position={<>
            <div className="precision-grid">
            <NumberInput
              {...precisionFields.x}
              value={props.x}
              overridden={isLayerOverridden(currentState, layer.id, 'x')}
              onReset={currentState.isBase ? undefined : () => onResetLayer(layer.id, 'x')}
              onChange={v => onUpdateLayer(layer.id, 'x', v)}
            />
            <NumberInput
              {...precisionFields.y}
              value={props.y}
              overridden={isLayerOverridden(currentState, layer.id, 'y')}
              onReset={currentState.isBase ? undefined : () => onResetLayer(layer.id, 'y')}
              onChange={v => onUpdateLayer(layer.id, 'y', v)}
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
          </>}
          rotation={
            <NumberInput
              {...precisionFields.rotation}
              value={props.rotation}
              overridden={isLayerOverridden(currentState, layer.id, 'rotation')}
              onReset={currentState.isBase ? undefined : () => onResetLayer(layer.id, 'rotation')}
              onChange={v => onUpdateLayer(layer.id, 'rotation', v)}
            />
          } />

        <div className="prop-group dimensions-controls">
          <InspectorSection title="Dimensions &amp; appearance">
          <div className="precision-grid" key={layerScope}>
            <NumberInput
              {...precisionFields.width}
              value={props.width}
              readOnly={intrinsicWidth}
              overridden={!intrinsicWidth && isLayerOverridden(currentState, layer.id, 'width')}
              onReset={currentState.isBase || intrinsicWidth ? undefined : () => onResetLayer(layer.id, 'width')}
              onChange={v => onUpdateLayer(layer.id, 'width', v)}
            />
            <NumberInput
              {...precisionFields.height}
              value={props.height}
              readOnly={intrinsicHeight}
              overridden={!intrinsicHeight && isLayerOverridden(currentState, layer.id, 'height')}
              onReset={currentState.isBase || intrinsicHeight ? undefined : () => onResetLayer(layer.id, 'height')}
              onChange={v => onUpdateLayer(layer.id, 'height', v)}
            />
            <NumberInput
              {...precisionFields.scale}
              value={props.scale}
              overridden={isLayerOverridden(currentState, layer.id, 'scale')}
              onReset={currentState.isBase ? undefined : () => onResetLayer(layer.id, 'scale')}
              onChange={v => onUpdateLayer(layer.id, 'scale', v)}
            />
          </div>
          <PrecisionSlider key={layerScope + 'opacity'}
            {...precisionFields.opacity}
            value={layerOpacityPct}
            overridden={isLayerOverridden(currentState, layer.id, 'opacity')}
            onReset={currentState.isBase ? undefined : () => onResetLayer(layer.id, 'opacity')}
            onChange={v => onUpdateLayer(layer.id, 'opacity', clamp(v / 100, 0, 1))}
          />
          {layer.kind === 'shape' && shapeDef.editable.cornerRadius && (
            <PrecisionSlider
              label="Corner radius"
              value={props.cornerRadius}
              unit="px" precision={{ icon: 'square', description: 'Corner radius', decimals: 2 }} liveTyping
              min={0}
              max={Math.max(40, Math.round(cornerSliderMax))}
              sliderMax={cornerSliderMax}
              step={1}
              overridden={isLayerOverridden(currentState, layer.id, 'cornerRadius')}
              onReset={() => onResetLayer(layer.id, 'cornerRadius')}
              onChange={v => onUpdateLayer(layer.id, 'cornerRadius', v)}
            />
          )}
          </InspectorSection>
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
              <InspectorSection title="Shape settings">
              {shapeDef.editable.polygonSides && (
                <NumberInput
                  label="Sides"
                  value={props.sides ?? shapeDef.defaultProps.sides ?? 5}
                  precision={{ icon: 'square', description: 'Sides', decimals: 0 }} showLabel labelPosition="inline" liveTyping
                  min={3}
                  max={12}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'sides')}
                  onReset={() => onResetLayer(layer.id, 'sides')}
                  onChange={v => onUpdateLayer(layer.id, 'sides', v)}
                />
              )}
              {shapeDef.editable.starPoints && (
                <NumberInput
                  label="Star points"
                  value={props.points ?? shapeDef.defaultProps.points ?? 5}
                  precision={{ icon: 'interests', description: 'Star points', decimals: 0 }} showLabel labelPosition="inline" liveTyping
                  min={3}
                  max={12}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'points')}
                  onReset={() => onResetLayer(layer.id, 'points')}
                  onChange={v => onUpdateLayer(layer.id, 'points', v)}
                />
              )}
              {shapeDef.editable.innerRadius && (
                <NumberInput
                  label="Inner radius"
                  value={props.innerRadius ?? shapeDef.defaultProps.innerRadius ?? 42}
                  unit="%" precision={{ icon: 'interests', description: 'Inner radius', decimals: 0 }} showLabel labelPosition="inline" liveTyping
                  min={15}
                  max={85}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'innerRadius')}
                  onReset={() => onResetLayer(layer.id, 'innerRadius')}
                  onChange={v => onUpdateLayer(layer.id, 'innerRadius', v)}
                />
              )}
              {shapeDef.editable.ringThickness && (
                <NumberInput
                  label={shapeDef.type === 'cross' ? 'Arm thickness' : 'Ring thickness'}
                  value={props.ringThickness ?? shapeDef.defaultProps.ringThickness ?? 34}
                  unit="%" precision={{ icon: 'interests', description: shapeDef.type === 'cross' ? 'Arm thickness' : 'Ring thickness', decimals: 0 }} showLabel labelPosition="inline" liveTyping
                  min={16}
                  max={shapeDef.type === 'cross' ? 65 : 82}
                  step={1}
                  overridden={isLayerOverridden(currentState, layer.id, 'ringThickness')}
                  onReset={() => onResetLayer(layer.id, 'ringThickness')}
                  onChange={v => onUpdateLayer(layer.id, 'ringThickness', v)}
                />
              )}
              {shapeDef.editable.skew && (
                <NumberInput
                  label={shapeDef.type === 'trapezoid' ? 'Top inset' : 'Slant'}
                  value={props.skew ?? shapeDef.defaultProps.skew ?? 22}
                  unit="%" precision={{ icon: 'interests', description: shapeDef.type === 'trapezoid' ? 'Top inset' : 'Slant', decimals: 0 }} showLabel labelPosition="inline" liveTyping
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
                  <NumberInput
                    label="Arc start"
                    value={props.arcStart ?? shapeDef.defaultProps.arcStart ?? -140}
                    unit="°" precision={{ icon: 'interests', description: 'Arc start', decimals: 0 }} showLabel labelPosition="inline" liveTyping
                    min={-180}
                    max={180}
                    step={5}
                    overridden={isLayerOverridden(currentState, layer.id, 'arcStart')}
                    onReset={() => onResetLayer(layer.id, 'arcStart')}
                    onChange={v => onUpdateLayer(layer.id, 'arcStart', v)}
                  />
                  <NumberInput
                    label="Arc angle"
                    value={props.arcSweep ?? shapeDef.defaultProps.arcSweep ?? 220}
                    unit="°" precision={{ icon: 'interests', description: 'Arc angle', decimals: 0 }} showLabel labelPosition="inline" liveTyping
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
                <div className="precision-grid">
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
                <div className="precision-grid">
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
              </InspectorSection>
            </div>
          )}

        {isImportedSvg && (layer.graphic?.preservedReason
          ? <p className="inspector-note">{layer.graphic.preservedReason}. Internal geometry stays in SVG.</p>
          : <SvgConversionAction key={layer.id} review={() => onReviewSvgConversion(layer.id)} convert={() => onConvertSvg(layer.id)} />)}

        {isImportedSvg && svgAppearance?.mode === 'preserve' && (
          <SelectionColorsSection
            slots={svgAppearance.slots}
            slotOverrides={svgAppearance.slotOverrides}
            onUpdateSlot={(slotId, paint) => onUpdateSvgSlotPaint(layer.id, slotId, paint)}
            onRestoreSlot={slotId => onRestoreSvgSlotPaint(layer.id, slotId)}
          />
        )}

        {layer.kind === 'text' && <div className="prop-group typography-group" key={layer.id}>
          <NativeTypographyControls value={stateText?.typography} font={stateText?.font} onEdit={() => onEditNativeText(layer.id)} range={nativeTextRange}
            inherited={layer.typography} overrides={currentState.isBase ? undefined : currentState.layers[layer.id]?.textTypography ?? {}}
            onChange={value => onNativeTextTypographyChange(layer.id, value)}
            onFontChange={font => onNativeTextFontChange(layer.id, font)} />

        </div>}

        {layer.kind === 'path' && (() => {
            const shape = pathTopology(props.pathGeometry ?? layer.geometry);
            const mismatches = states.filter(state => state.id !== currentState.id &&
              pathTopology(state.layers[layer.id]?.pathGeometry ?? layer.geometry) !== shape);
            return mismatches.length > 0
              ? <p className="coord-hint" role="status">Geometry switches instantly for {mismatches.map(state => state.name).join(', ')} because contours or anchor order differ.</p>
              : engineCapabilities(motionEngine).vectorMorph.preview === 'fallback' && states.some(state => state.layers[layer.id]?.pathGeometry)
                ? <p className="coord-hint">CSS switches path geometry instantly. Framer Motion and Anime.js can morph matching anchors.</p>
                : null;
        })()}
        {layer.kind === 'path' && <VectorInspector layer={props.pathGeometry ? { ...layer, geometry: props.pathGeometry } : layer}
          editing={pointEdit?.layerId === layer.id ? pointEdit : null} onCommit={onCommitVectorGeometry}
          onEdit={() => onStartPointEdit(layer.id)} onDelete={onDeleteVectorAnchors} onRename={onRenameLayer} />}

        {(importedPaint || (layer.kind === 'path' ? (props.pathGeometry ?? layer.geometry).subpaths.some(path => path.closed)
          : layer.kind === 'shape' && shapeDef.editable.fill)) &&
          <NativePaintField {...paintPicker(layer.id, 'fill')} key={currentState.id + layer.id + 'fill'} channel="fill" paint={resolveLayerFillPaint(props)} seed={props.fill}
            active={gradientChannel === 'fill'} onActivate={importedPaint && !importedOverlay ? undefined : () => onGradientChannel(layer.id, 'fill')} onDeactivate={() => onGradientChannel(layer.id, null)}
            onChange={fillPaint => onPatchLayer(layer.id, { fillPaint, ...(fillPaint.kind === 'solid' ? { fill: fillPaint.color, fillOpacity: fillPaint.opacity } : {}) })} />}
        {importedPaint && layer.graphic && artworkPaintPlan(layer.graphic).limited && <p className="coord-hint">Gradient overrides retain original paint wherever this SVG needs shared references, a stylesheet or unsupported content.</p>}
        {textFill && <ColorOpacityField key={layerScope + '-text-fill'} title="Fill"
          color={nativeTextRange?.style.fill ?? textFill.color} opacity={nativeTextRange?.style.fillOpacity ?? textFill.opacity} showOpacitySummary={false}
          mixedColor={nativeTextRange?.mixed.fill} mixedOpacity={nativeTextRange?.mixed.fillOpacity}
          opacityOverridden={nativeTextRange ? nativeTextRange.overridden.fillOpacity : isLayerOverridden(currentState, layer.id, 'textFillOpacity')}
          onColorChange={color => nativeTextRange ? nativeTextRange.onChange({ fill: color }) : onUpdateLayer(layer.id, 'textFill', color)}
          onOpacityChange={opacity => nativeTextRange ? nativeTextRange.onChange({ fillOpacity: opacity }) : onUpdateLayer(layer.id, 'textFillOpacity', opacity)}
          onRestoreColor={() => nativeTextRange ? nativeTextRange.onChange({ fill: undefined }) : currentState.isBase ? onUpdateLayer(layer.id, 'textFill', DEFAULT_TEXT_FILL)
            : onResetLayer(layer.id, 'textFill')}
          onResetOpacity={() => nativeTextRange ? nativeTextRange.onChange({ fillOpacity: undefined }) : currentState.isBase ? onUpdateLayer(layer.id, 'textFillOpacity', 1)
            : onResetLayer(layer.id, 'textFillOpacity')} />}
        {showUniformPaintControls && layer.kind === 'icon' && !importedPaint && (
          <ColorOpacityField
            title="Fill"
            color={props.fill}
            opacity={props.fillOpacity}
            isNone={isFillNone}
            allowNone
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
            onResetOpacity={() => {
              onResetLayer(layer.id, 'fillOpacity');
              onResetLayer(layer.id, 'fillPaint');
            }}
          />
        )}

        {layer.kind === 'path' && (() => {
          const trim = resolveStrokeTrim(props);
          return (
            <div className="prop-group">
              <InspectorSection title="Stroke trim">
              {([
                ['strokeTrimStart', 'Stroke start', trim.start, 0, 'alignLeft'],
                ['strokeTrimEnd', 'Stroke end', trim.end, 0, 'alignRight'],
                ['strokeTrimOffset', 'Stroke offset', trim.offset, -100, 'distributeX'],
              ] as const).map(([key, label, value, min, icon]) => (
                <PrecisionSlider key={key} label={label} value={value * 100} unit="%" precision={{ icon, description: label, decimals: 2 }} liveTyping
                  min={min} max={100} step={1}
                  overridden={isLayerOverridden(currentState, layer.id, key)}
                  onChange={next => onUpdateLayer(layer.id, key, next / 100)}
                  onReset={() => onResetLayer(layer.id, key)} />
              ))}
              <div className="proto-row stroke-trim-direction">
                <span className="proto-row-label">Direction</span>
                <AnimatedSegmentedControl<'forward' | 'reverse'>
                  ariaLabel="Stroke direction"
                  value={trim.direction === 'reverse' ? 'reverse' : 'forward'}
                  tone="primary-container"
                  arrowNavigation
                  onChange={next => onUpdateLayer(layer.id, 'strokeTrimDirection', next)}
                  options={[
                    { value: 'forward', ariaLabel: 'Forward', title: 'Forward', label: <Icon name="arrowBack" className="stroke-direction-forward" size={16} /> },
                    { value: 'reverse', ariaLabel: 'Reverse', title: 'Reverse', label: <Icon name="arrowBack" size={16} /> },
                  ]}
                />
              </div>
              </InspectorSection>
            </div>
          );
        })()}

        {showUniformPaintControls && (
          <>
            {(layer.kind === 'path' || layer.kind === 'shape' || importedPaint) &&
              <NativePaintField controls={strokeControls} {...paintPicker(layer.id, 'stroke')} key={currentState.id + layer.id + 'stroke'} channel="stroke" paint={resolveLayerStrokePaint(props)} seed={props.stroke}
                active={gradientChannel === 'stroke'} onActivate={importedPaint && !importedOverlay ? undefined : () => onGradientChannel(layer.id, 'stroke')} onDeactivate={() => onGradientChannel(layer.id, null)}
                onChange={strokePaint => onPatchLayer(layer.id, {
                  strokePaint,
                  ...(strokePaint.kind === 'solid' ? { stroke: strokePaint.color, strokeOpacity: strokePaint.opacity } : {}),
                  ...(strokePaint.kind !== 'none' && (!importedPaint || isStrokeNone) && !props.strokeWidth ? { strokeWidth: 2 } : {}),
                })} />}
            {(layer.kind === 'text' || layer.kind === 'icon') && !importedPaint && <ColorOpacityField
              title="Stroke" controls={strokeControls}
              color={props.stroke}
              opacity={props.strokeOpacity}
              isNone={isStrokeNone}
              allowNone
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
              onResetOpacity={() => {
                onResetLayer(layer.id, 'strokeOpacity');
                onResetLayer(layer.id, 'strokePaint');
              }}
            />}


          </>
        )}
        {effects}
      </div>
    </aside>
  );
}
