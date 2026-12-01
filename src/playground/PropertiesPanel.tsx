import React, { useEffect, useState } from 'react';
import { ColorSpectrumPicker } from '../components/ColorSpectrumPicker';
import { EditorGlyph } from './EditorIcons';
import { transitionSummary } from './motionMath';
import { PrototypePanel } from './PrototypePanel';
import {
  SHAPE_CATEGORIES,
  SHAPE_DEFINITIONS,
  getShapeDefinition,
  resolveShapeLayerProps,
  resolveShapeType,
} from './shapes';
import { resolveStateInteractions } from './useStateMachine';
import {
  clamp,
  isLayerOverridden,
  isRootOverridden,
  normalizeHex,
  resolveRootProps,
  type ComponentState,
  type LayerBase,
  type LayerProps,
  type MotionEngine,
  type RootProps,
  type Selection,
  type ShapeType,
  type StateInteraction,
} from './types';

export type InspectorTab = 'design' | 'prototype';

type PropertiesPanelProps = {
  preview: boolean;
  inspectorTab: InspectorTab;
  onChangeInspectorTab: (tab: InspectorTab) => void;
  motionEngine: MotionEngine;
  onChangeMotionEngine: (engine: MotionEngine) => void;
  states: ComponentState[];
  stateIndex: number;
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
  onResetLayer: <K extends keyof LayerProps>(layerId: string, prop: K) => void;
  onMoveOrder: (layerId: string, direction: -1 | 1) => void;
  onChangeShapeType: (layerId: string, shapeType: ShapeType) => void;
  onOpenIconsForLayer: (layerId: string) => void;
  onTogglePreserveSvgColors: (layerId: string) => void;
  onRenameState: (stateId: string, name: string) => void;
  onUpdateStateTiming: (stateId: string, patch: { entryDelayMs?: number; exitDelayMs?: number }) => void;
  onUpdateStateInteractions: (stateId: string, interactions: StateInteraction[]) => void;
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
      <EditorGlyph name="reset" size={12} />
    </button>
  );
}

function NumberInput({
  label,
  value,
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
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  overridden?: boolean;
  onReset?: () => void;
  onChange: (value: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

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
            <EditorGlyph name="reset" size={11} />
          </button>
        )}
      </span>
      <span className="prop-num-wrap">
        <input
          type="number"
          aria-label={label}
          value={focused ? draft : Number.isFinite(value) ? value : 0}
          min={min}
          max={max}
          step={step}
          onFocus={e => {
            setFocused(true);
            setDraft(String(value));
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
  overridden?: boolean;
  onReset?: () => void;
  onChange: (value: number) => void;
}) {
  return (
    <div className="prop-slider-field">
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
        value={value}
        onChange={e => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function ColorOpacityField({
  title,
  color,
  opacity,
  colorOverridden,
  opacityOverridden,
  onColorChange,
  onOpacityChange,
  onResetColor,
  onResetOpacity,
}: {
  title: string;
  color: string;
  opacity: number;
  colorOverridden: boolean;
  opacityOverridden: boolean;
  onColorChange: (hex: string) => void;
  onOpacityChange: (alpha: number) => void;
  onResetColor: () => void;
  onResetOpacity: () => void;
}) {
  const [hexDraft, setHexDraft] = useState(color);
  const [spectrumOpen, setSpectrumOpen] = useState(false);
  useEffect(() => {
    setHexDraft(color);
  }, [color]);

  const pct = Math.round(opacity * 100);
  const safeHex = normalizeHex(color);

  return (
    <div className="prop-group">
      <div className="prop-group-head">
        <h5>{title}</h5>
        <OverrideTag
          overridden={colorOverridden}
          label={`${title} color`}
          onReset={onResetColor}
        />
      </div>

      <div className="color-hex-row">
        <button
          type="button"
          className={'swatch-picker swatch-picker-btn' + (spectrumOpen ? ' is-open' : '')}
          title={`Open ${title.toLowerCase()} color spectrum`}
          aria-label={`${title} color`}
          aria-expanded={spectrumOpen}
          style={{ backgroundColor: safeHex }}
          onClick={() => setSpectrumOpen(open => !open)}
        />
        <input
          type="text"
          className="hex-input"
          aria-label={`${title} hex value`}
          value={hexDraft}
          maxLength={7}
          onChange={e => {
            const v = e.target.value;
            setHexDraft(v);
            if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
              const formatted = v.trim().startsWith('#') ? v.trim() : '#' + v.trim();
              onColorChange(formatted.toLowerCase());
            }
          }}
          onBlur={() => setHexDraft(color)}
        />
        <span className="opacity-pill">{pct}%</span>
      </div>

      {spectrumOpen && (
        <div className="prop-spectrum-popover">
          <ColorSpectrumPicker
            label={title}
            value={safeHex}
            showHexInput={false}
            onChange={nextHex => onColorChange(nextHex)}
          />
        </div>
      )}

      <SliderField
        label={`${title} opacity`}
        value={pct}
        display={`${pct}%`}
        min={0}
        max={100}
        step={1}
        overridden={opacityOverridden}
        onReset={onResetOpacity}
        onChange={nextPct => onOpacityChange(clamp(nextPct / 100, 0, 1))}
      />
    </div>
  );
}

export function PropertiesPanel({
  preview,
  inspectorTab,
  onChangeInspectorTab,
  motionEngine,
  onChangeMotionEngine,
  states,
  stateIndex,
  layers,
  selection,
  liveState,
  pausedInPreview,
  onUpdateRoot,
  onResetRoot,
  onUpdateLayer,
  onResetLayer,
  onMoveOrder,
  onChangeShapeType,
  onOpenIconsForLayer,
  onTogglePreserveSvgColors,
  onRenameState,
  onUpdateStateTiming,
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
          {((liveState.entryDelayMs ?? 0) > 0 || (liveState.exitDelayMs ?? 0) > 0) && (
            <p className="coord-hint">
              Entry delay: {liveState.entryDelayMs ?? 0}ms · Exit delay: {liveState.exitDelayMs ?? 0}ms
            </p>
          )}
          <p className="inspector-note">
            Switch to <strong>Design</strong> → <strong>Prototype</strong> to edit triggers, entry/exit delays, curves, and spring physics.
          </p>
        </div>
      </aside>
    );
  }

  const inspectorHead = (
    <div className="panel-head inspector-tab-head">
      <div className="segmented-pills" role="tablist" aria-label="Inspector mode">
        <button
          type="button"
          role="tab"
          aria-selected={inspectorTab === 'design'}
          aria-pressed={inspectorTab === 'design'}
          onClick={() => onChangeInspectorTab('design')}
        >
          Design
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inspectorTab === 'prototype'}
          aria-pressed={inspectorTab === 'prototype'}
          onClick={() => onChangeInspectorTab('prototype')}
        >
          Prototype
        </button>
      </div>
      <span className="state-pill">
        {currentState.isBase ? 'Base · Default' : currentState.name}
      </span>
    </div>
  );

  if (inspectorTab === 'prototype') {
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        <PrototypePanel
          states={states}
          stateIndex={stateIndex}
          motionEngine={motionEngine}
          onChangeMotionEngine={onChangeMotionEngine}
          onRenameState={onRenameState}
          onUpdateStateTiming={onUpdateStateTiming}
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
                <EditorGlyph name="center" size={13} />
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

  const layer = layers.find(l => l.id === selection.id);
  if (!layer) {
    return (
      <aside className="inspector" aria-label="Properties">
        {inspectorHead}
        <p className="inspector-note">Select a layer or Component root to inspect properties.</p>
      </aside>
    );
  }

  const shapeDef = getShapeDefinition(resolveShapeType(layer));
  const props = resolveShapeLayerProps(states, stateIndex, layer);
  const rootProps = resolveRootProps(states, stateIndex);
  const layerIdx = layers.findIndex(l => l.id === layer.id);
  const maxCornerRadius = Math.max(40, Math.round(Math.min(props.width, props.height) / 2));

  return (
    <aside className="inspector" aria-label="Properties">
      {inspectorHead}

      <div className="inspector-body">
        <div className="inspector-title-row">
          <div>
            <h4>{layer.name}</h4>
            <span className="layer-type-caption">
              {layer.kind === 'shape'
                ? `Vector shape · ${shapeDef.name}`
                : `Symbol · ${layer.graphic?.name ?? 'icon'}`}
            </span>
          </div>
          <div className="order-actions">
            <button
              type="button"
              className="layer-mini-btn"
              disabled={layerIdx <= 0}
              title="Send backward"
              aria-label="Send layer backward"
              onClick={() => onMoveOrder(layer.id, -1)}
            >
              <EditorGlyph name="arrowDown" size={14} />
            </button>
            <button
              type="button"
              className="layer-mini-btn"
              disabled={layerIdx >= layers.length - 1}
              title="Bring forward"
              aria-label="Bring layer forward"
              onClick={() => onMoveOrder(layer.id, 1)}
            >
              <EditorGlyph name="arrowUp" size={14} />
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

        {layer.kind === 'icon' && (
          <div className="prop-group">
            <button
              type="button"
              className="browse-icons-btn"
              onClick={() => onOpenIconsForLayer(layer.id)}
            >
              <EditorGlyph name="interests" size={16} />
              <span>Change Material Symbol</span>
            </button>
            {layer.graphic?.nodes?.length ? (
              <label className="svg-preserve-toggle">
                <input
                  type="checkbox"
                  checked={Boolean(layer.graphic.preserveColors)}
                  onChange={() => onTogglePreserveSvgColors(layer.id)}
                />
                <span>Preserve original SVG colors</span>
              </label>
            ) : null}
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

        {(layer.kind !== 'shape' || shapeDef.editable.fill) && (
          <ColorOpacityField
            title="Fill"
            color={props.fill}
            opacity={props.fillOpacity}
            colorOverridden={isLayerOverridden(currentState, layer.id, 'fill')}
            opacityOverridden={isLayerOverridden(currentState, layer.id, 'fillOpacity')}
            onColorChange={v => onUpdateLayer(layer.id, 'fill', v)}
            onOpacityChange={v => onUpdateLayer(layer.id, 'fillOpacity', v)}
            onResetColor={() => onResetLayer(layer.id, 'fill')}
            onResetOpacity={() => onResetLayer(layer.id, 'fillOpacity')}
          />
        )}

        <ColorOpacityField
          title="Stroke"
          color={props.stroke}
          opacity={props.strokeOpacity}
          colorOverridden={isLayerOverridden(currentState, layer.id, 'stroke')}
          opacityOverridden={isLayerOverridden(currentState, layer.id, 'strokeOpacity')}
          onColorChange={v => onUpdateLayer(layer.id, 'stroke', v)}
          onOpacityChange={v => onUpdateLayer(layer.id, 'strokeOpacity', v)}
          onResetColor={() => onResetLayer(layer.id, 'stroke')}
          onResetOpacity={() => onResetLayer(layer.id, 'strokeOpacity')}
        />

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
            onChange={v => onUpdateLayer(layer.id, 'strokeWidth', v)}
          />
        </div>
      </div>
    </aside>
  );
}
