import { InspectorDetails, InspectorReveal, DisclosureIcon } from '../components/InspectorSection';
import { newInteraction } from './interactionGraph';
import { actions, triggers, triggerInfo } from './interactionMetadata';
import { NativeTextAnimationControls } from './NativeTextAnimationControls';
import { MaterialSelect } from '../components/MaterialSelect';
import { NumberInput } from '../components/PrecisionInput';
import React, { useEffect, useRef, useState } from 'react';
import { CurveEditor } from './CurveEditor';
import { Icon } from '../components/Icon';
import { resolveTimingOverride } from './layerTiming';
import {
  ANIMATION_OPTIONS,
  BEZIER_EASING_OPTIONS,
  BEZIER_PRESETS,
  DIRECTION_OPTIONS,
  estimateSpringDurationMs,
  isDirectionalAnimation,
  isSpringEasing,
  SPRING_EASING_OPTIONS,
  SPRING_PRESETS,
  transitionSummary,
} from './motionMath';
import {
  type ComponentState,
  type DragAxis,
  type EasingPreset,
  type InteractionAction,
  type InteractionTrigger,
  type LayerBase,
  type LayerTimingOverride,
  type MotionEngine,
  type NativeTextAnimation,
  type StateInteraction,
  type StateNameValidation,
  type TransitionAnimation,
  type TransitionConfig,
  type TransitionDirection,
  type TimingOverride,
} from './types';

const easingOptions = [
  ...BEZIER_EASING_OPTIONS.map(option => ({ ...option, group: 'Cubic Curves' })),
  ...SPRING_EASING_OPTIONS.map(option => ({ ...option, group: 'Physics Springs' })),
];
const gamepadAliases = [' (A / Cross)', ' (B / Circle)', ' (X)', ' (Y)'];
const gamepadOptions = [
  { value: '', label: 'None' },
  ...Array.from({ length: 16 }, (_, index) => ({
    value: String(index),
    label: 'Button ' + index + (gamepadAliases[index] ?? ''),
  })),
];

const timingInput = {
  unit: 'ms', min: 0, step: 25, showLabel: true, labelPosition: 'inline', liveTyping: true,
  precision: { icon: 'progress', description: 'Time in milliseconds', decimals: 2 },
} as const;

const actionOptions = Object.entries(actions).map(([value, info]) => ({
  value, label: info.label, description: info.description, icon: <Icon name={info.icon} size={16} />,
}));

function triggerOptions(rule: StateInteraction) {
  return Object.keys(triggers).map(value => {
    const info = triggerInfo({ ...rule, trigger: value as InteractionTrigger });
    return { value, label: info.label, description: info.description, icon: <Icon name={info.icon} size={16} /> };
  });
}

function KeyGamepadCapture({
  keyBinding,
  gamepadButton,
  onChange,
}: {
  keyBinding?: string;
  gamepadButton?: number;
  onChange: (patch: { key?: string; gamepadButton?: number }) => void;
}) {
  const [listening, setListening] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!listening) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setListening(false);
        return;
      }
      const label = e.key === ' ' ? 'Space' : e.key;
      onChangeRef.current({ key: label });
      setListening(false);
    };
    window.addEventListener('keydown', onKeyDown, true);

    let raf = 0;
    const poll = () => {
      const pads = navigator.getGamepads?.() ?? [];
      for (const pad of pads) {
        if (!pad) continue;
        const idx = pad.buttons.findIndex(b => b.pressed);
        if (idx !== -1) {
          onChangeRef.current({ gamepadButton: idx });
          setListening(false);
          return;
        }
      }
      raf = window.requestAnimationFrame(poll);
    };
    if (typeof navigator.getGamepads === 'function') {
      raf = window.requestAnimationFrame(poll);
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [listening]);

  return (
    <div className="key-capture-stack">
      <div className="proto-row">
        <span className="proto-row-label">Key / Pad</span>
        <button
          type="button"
          className={'key-capture-btn' + (listening ? ' is-listening' : '')}
          aria-label="Capture key or gamepad button"
          onClick={e => {
            e.currentTarget.focus();
            setListening(prev => !prev);
          }}
          onBlur={() => setListening(false)}
        >
          {listening
            ? 'Press key or button…'
            : keyBinding
              ? `Key: ${keyBinding}`
              : typeof gamepadButton === 'number'
                ? `Gamepad B${gamepadButton}`
                : 'Click to bind'}
        </button>
      </div>
      <div className="proto-row">
        <span className="proto-row-label">Gamepad</span>
        <MaterialSelect
          label="Gamepad button binding"
          value={typeof gamepadButton === 'number' ? String(gamepadButton) : ''}
          onChange={next =>
            onChange({
              gamepadButton: next === '' ? undefined : Number(next),
            })
          }
          options={gamepadOptions}
        />
      </div>
    </div>
  );
}

function LayerTimingFields({ label, inherited, value, onChange }: {
  label: string;
  inherited: TransitionConfig;
  value: TimingOverride;
  onChange: (value: TimingOverride) => void;
}) {
  const resolved = resolveTimingOverride(inherited, value);
  return (
    <fieldset className="proto-timing-fields">
      <legend>{label}</legend>
      {(['durationMs', 'delayMs'] as const).map(key => {
        const name = key === 'durationMs' ? 'duration' : 'delay';
        return (
          <NumberInput {...timingInput} key={key} label={label + ' ' + name + ' ms'}
            displayLabel={name === 'duration' ? 'Duration' : 'Delay'}
            value={value[key] ?? inherited[key] ?? 0} inherited={value[key] === undefined}
            placeholder={String(inherited[key] ?? 0)}
            disabled={key === 'durationMs' && isSpringEasing(resolved.easing)}
            overridden={value[key] !== undefined} clearToDefault
            onReset={() => onChange({ ...value, [key]: undefined })}
            onChange={next => onChange({ ...value, [key]: next })} />
        );
      })}
      <label className="proto-row">
        <span className="proto-row-label">Easing</span>
        <MaterialSelect
          label={label + ' easing'}
          value={value.easing ?? ''}
          onChange={next => onChange({
            ...value,
            easing: (next || undefined) as EasingPreset | undefined,
            bezier: undefined,
            spring: undefined,
          })}
          options={[{ value: '', label: 'Inherited' }, ...easingOptions]}
        />
      </label>
      {(value.easing === 'custom-spring' || value.easing === 'custom-bezier') && (
        <CurveEditor transition={resolved} onChange={patch => onChange({ ...value, ...patch })} />
      )}
    </fieldset>
  );
}

function SelectedLayerTiming({ layer, transition, onChange }: {
  layer: LayerBase;
  transition: TransitionConfig;
  onChange: (value?: LayerTimingOverride) => void;
}) {
  const override = transition.layerTiming?.[layer.id];
  const { opacity, stagger, ...motion } = override ?? {};
  const inherited = resolveTimingOverride(transition);
  const motionInherited = { ...resolveTimingOverride(inherited, motion), delayMs: motion.delayMs };
  return (
    <InspectorDetails className="proto-layer-timing" key={layer.id} title={<>Layer timing · {layer.name}</>}>
      <p>Empty fields inherit the interaction or layer values.</p>
      <LayerTimingFields label="Layer motion" inherited={inherited} value={motion}
        onChange={value => onChange({ ...value, opacity, stagger })} />
      <LayerTimingFields label="Layer opacity" inherited={motionInherited} value={opacity ?? {}}
        onChange={value => onChange({ ...motion, opacity: value, stagger })} />
      {layer.kind === 'group' && (
        <>
          <NumberInput {...timingInput} label="Child stagger ms" displayLabel="Child stagger"
            value={stagger?.intervalMs ?? 0} inherited={!stagger} placeholder="0"
            overridden={Boolean(stagger)} clearToDefault onReset={() => onChange({ ...motion, opacity })}
            onChange={intervalMs => onChange({ ...motion, opacity,
              stagger: { intervalMs, order: stagger?.order ?? 'forward' },
            })} />
          <label className="proto-row">
            <span className="proto-row-label">Order</span>
            <MaterialSelect
              label="Child stagger order"
              value={stagger?.order ?? 'forward'}
              onChange={next => onChange({
                ...motion, opacity,
                stagger: { intervalMs: stagger?.intervalMs ?? 0, order: next === 'reverse' ? 'reverse' : 'forward' },
              })}
              options={[{ value: "forward", label: "Forward" }, { value: "reverse", label: "Reverse" }]}
            />
          </label>
        </>
      )}
    </InspectorDetails>
  );
}

export function PrototypePanel({
  states,
  stateIndex,
  selectedLayer,
  motionEngine,
  onNativeTextAnimationChange,
  selectedEdge, onSelectEdge,
  onRenameState,
  onUpdateStateInteractions,
}: {
  states: ComponentState[];
  stateIndex: number;
  selectedLayer?: LayerBase;
  motionEngine: MotionEngine;
  onNativeTextAnimationChange: (id: string, animation: NativeTextAnimation) => void;
  selectedEdge: string | null;
  onSelectEdge: (id: string | null) => void;
  onRenameState: (stateId: string, name: string) => StateNameValidation;
  onUpdateStateInteractions: (stateId: string, interactions: StateInteraction[], historyLabel?: string) => void;
}) {
  const currentState = states[stateIndex] ?? states[0];
  const interactions = currentState.interactions ?? [];
  const openId = selectedEdge;
  const setOpenId = onSelectEdge;
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(currentState.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const stateNameBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setNameDraft(currentState.name);
    setNameError(null);
  }, [currentState.id, currentState.name]);

  useEffect(() => {
    setEditingName(false);
  }, [currentState.id]);

  function commitStateName(source: 'enter' | 'blur') {
    const res = onRenameState(currentState.id, nameDraft);
    if (res.ok) {
      setNameDraft(res.name);
      setNameError(null);
      setEditingName(false);
      if (source === 'enter') {
        requestAnimationFrame(() => stateNameBtnRef.current?.focus());
      }
      return;
    }
    if (source === 'enter') {
      setNameError(res.message);
      return;
    }
    setNameDraft(currentState.name);
    setEditingName(false);
    setNameError(res.error === 'duplicate' ? `${res.message} Restored "${currentState.name}".` : null);
  }

  function cancelStateName() {
    setNameDraft(currentState.name);
    setNameError(null);
    setEditingName(false);
    requestAnimationFrame(() => stateNameBtnRef.current?.focus());
  }

  useEffect(() => {
    const list = currentState.interactions ?? [];
    if (!list.some(i => i.id === openId)) {
      setOpenId(null);
    }
  }, [currentState.id, currentState.interactions, openId]);

  useEffect(() => {
    if (openId) document.querySelector('.interaction-card.is-open .interaction-card-head')?.scrollIntoView({block: 'nearest'});
  }, [openId]);

  function handleAddInteraction() {
    const rule = newInteraction(states, currentState.id, 'int-' + crypto.getRandomValues(new Uint32Array(4)).join('-'));
    onUpdateStateInteractions(currentState.id, [...interactions, rule]);
    setOpenId(rule.id);
  }

  function handlePatchInteraction(id: string, patch: Partial<StateInteraction>) {
    const update = patch.trigger === undefined ? patch : { ...patch, suggestedTrigger: undefined };
    onUpdateStateInteractions(
      currentState.id,
      interactions.map(item => (item.id === id ? { ...item, ...update } : item)),
    );
  }

  function handlePatchTransition(id: string, patch: Partial<TransitionConfig>, historyLabel?: string) {
    onUpdateStateInteractions(
      currentState.id,
      interactions.map(item => {
        if (item.id !== id) return item;
        const nextTransition: TransitionConfig = { ...item.transition, ...patch };
        if (patch.easing && !patch.spring && !patch.bezier) {
          if (isSpringEasing(patch.easing)) {
            const spring = { ...SPRING_PRESETS[patch.easing as keyof typeof SPRING_PRESETS] };
            nextTransition.spring = spring;
            nextTransition.durationMs = estimateSpringDurationMs(spring);
          } else {
            nextTransition.bezier = [
              ...(BEZIER_PRESETS[patch.easing as keyof typeof BEZIER_PRESETS] ?? [0, 0, 0.58, 1]),
            ];
            if (item.transition.durationMs <= 0) nextTransition.durationMs = 300;
          }
        }
        return { ...item, transition: nextTransition };
      }),
      historyLabel,
    );
  }

  function handleDeleteInteraction(id: string) {
    onUpdateStateInteractions(
      currentState.id,
      interactions.filter(item => item.id !== id),
    );
  }

  return (
    <div className="inspector-body proto-inspector">
      {selectedLayer?.kind === 'text' && <InspectorDetails className="typography-effects" key={selectedLayer.id} title="Text animation">
        <NativeTextAnimationControls text={selectedLayer.text} value={selectedLayer.animation}
          onChange={value => onNativeTextAnimationChange(selectedLayer.id, value)} />
      </InspectorDetails>}
      <div className="prop-group">
        <div className="state-inline-name-row">
          {editingName ? (
            <input
              type="text"
              aria-label="State name"
              aria-invalid={Boolean(nameError)}
              className="state-inline-name-input"
              value={nameDraft}
              autoFocus
              onFocus={e => e.currentTarget.select()}
              onChange={e => {
                setNameDraft(e.target.value);
                if (nameError) setNameError(null);
              }}
              onBlur={() => commitStateName('blur')}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitStateName('enter');
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelStateName();
                }
              }}
            />
          ) : (
            <button
              ref={stateNameBtnRef}
              type="button"
              className="state-inline-name-btn"
              title="Click to rename state"
              aria-label={`State name: ${currentState.name}. Click to rename`}
              onClick={() => {
                setNameDraft(currentState.name);
                setNameError(null);
                setEditingName(true);
              }}
            >
              <span>{currentState.name}</span>
              <Icon name="edit" size={14} className="file-edit-hint" />
            </button>
          )}
        </div>
        {nameError && (
          <p className="proto-field-error" role="alert">
            {nameError}
          </p>
        )}
      </div>

      <div className="prop-group">
        <div className="prop-group-head">
          <h5>Interactions</h5>
          <button
            type="button"
            className="tool-chip"
            aria-label="Add interaction"
            onClick={handleAddInteraction}
          >
            <Icon name="add" size={14} />
            Add
          </button>
        </div>

        {interactions.length === 0 ? (
          <p className="coord-hint">
            No triggers configured from {currentState.name}. Click Add to connect triggers like Click, Hover, Drag, Key/Gamepad, or After delay.
          </p>
        ) : (
          <div className="interaction-cards">
            {interactions.map(rule => {
              const isOpen = openId === rule.id;
              const meta = triggerInfo(rule);
              const suggestion = rule.suggestedTrigger && triggers[rule.suggestedTrigger];
              const t = rule.transition;
              const springMode = isSpringEasing(t.easing);
              const needsDestination = rule.action === 'change-to';
              const showsMotion = rule.action === 'change-to' || rule.action === 'back';

              return (
                <div data-edge={rule.id} key={rule.id} className={'interaction-card' + (isOpen ? ' is-open' : '')}>
                  <div className="interaction-card-head">
                    <button
                      type="button"
                      className="interaction-summary-btn" title={meta.description}
                      aria-expanded={isOpen}
                      onClick={() => setOpenId(isOpen ? null : rule.id)}
                    >
                      <Icon name={meta.icon} size={15}/>
                      <span>{transitionSummary(rule, states)}</span>
                      <DisclosureIcon open={isOpen}/>
                      {!needsDestination && <Icon name={actions[rule.action].icon} size={15}/>}
                    </button>
                    <button
                      type="button"
                      className="layer-mini-btn danger"
                      aria-label={`Remove ${transitionSummary(rule, states)}`}
                      onClick={() => handleDeleteInteraction(rule.id)}
                    >
                      <Icon name="close" size={13} />
                    </button>
                  </div>

                  <InspectorReveal open={isOpen}>
                    <div className="interaction-card-body">
                      {suggestion && <button className="tool-chip interaction-suggestion" type="button"
                        title={'Apply suggested trigger: ' + suggestion.description}
                        onClick={() => handlePatchInteraction(rule.id, { trigger: rule.suggestedTrigger })}>
                        <Icon name={triggerInfo({ ...rule, trigger: rule.suggestedTrigger! }).icon} size={16} />
                        Apply {suggestion.short}
                      </button>}
                      {rule.trigger !== 'none' && rule.action !== 'none' &&
                        interactions.some(other => other.id !== rule.id && other.trigger === rule.trigger && other.action !== 'none' &&
                          (rule.trigger !== 'key-gamepad' || (rule.key && rule.key === other.key) ||
                            (rule.gamepadButton !== undefined && rule.gamepadButton === other.gamepadButton))) &&
                        <p className="coord-hint" role="status">Preview uses the first matching interaction for this trigger.</p>}
                      <label className="proto-row">
                        <span className="proto-row-label">Trigger</span>
                        <MaterialSelect
                          label="Interaction trigger"
                          value={rule.trigger}
                          onChange={next => {
                            const nextTrigger = next as InteractionTrigger;
                            const carriedDelay =
                              nextTrigger === 'after-delay'
                                ? rule.delayMs ??
                                  ((rule.transition.delayMs ?? 0) > 0 ? rule.transition.delayMs : 800)
                                : rule.delayMs;
                            handlePatchInteraction(rule.id, {
                              trigger: nextTrigger,
                              delayMs: carriedDelay,
                              transition:
                                nextTrigger === 'after-delay'
                                  ? { ...rule.transition, delayMs: 0 }
                                  : rule.transition,
                            });
                          }}
                          options={triggerOptions(rule)}
                        />
                      </label>

                      {rule.trigger === 'after-delay' && (
                        <NumberInput {...timingInput} label="Trigger delay ms" displayLabel="Delay"
                          max={30000} step={50} value={rule.delayMs ?? 800}
                          onChange={delayMs => handlePatchInteraction(rule.id, { delayMs })} />
                      )}

                      {rule.trigger === 'on-drag' && (
                        <label className="proto-row">
                          <span className="proto-row-label">Drag axis</span>
                          <MaterialSelect
                            label="Drag axis"
                            value={rule.dragAxis ?? 'any'}
                            onChange={next =>
                              handlePatchInteraction(rule.id, {
                                dragAxis: next as DragAxis,
                              })
                            }
                            options={[{ value: "any", label: "Any direction" }, { value: "horizontal", label: "Horizontal" }, { value: "vertical", label: "Vertical" }]}
                          />
                        </label>
                      )}

                      {rule.trigger === 'key-gamepad' && (
                        <KeyGamepadCapture
                          keyBinding={rule.key}
                          gamepadButton={rule.gamepadButton}
                          onChange={patch => handlePatchInteraction(rule.id, patch)}
                        />
                      )}

                      <label className="proto-row">
                        <span className="proto-row-label">Action</span>
                        <MaterialSelect
                          label="Interaction action"
                          value={rule.action}
                          onChange={next => {
                            const nextAction = next as InteractionAction;
                            const fallbackDest =
                              states.find(s => s.id !== currentState.id)?.id ?? states[0]?.id;
                            handlePatchInteraction(rule.id, {
                              action: nextAction,
                              destinationStateId:
                                nextAction === 'change-to'
                                  ? rule.destinationStateId ?? fallbackDest
                                  : rule.destinationStateId,
                            });
                          }}
                          options={actionOptions}
                        />
                      </label>

                      {needsDestination && (
                        <label className="proto-row">
                          <span className="proto-row-label">Destination</span>
                          <MaterialSelect
                            label="Destination state"
                            placeholder="Choose state"
                            value={rule.destinationStateId ?? ''}
                            onChange={next =>
                              handlePatchInteraction(rule.id, {
                                destinationStateId: next,
                              })
                            }
                            options={states.map(state => ({
                              value: state.id,
                              label: state.name + (state.id === currentState.id ? ' (current)' : ''),
                              disabled: state.id === currentState.id,
                            }))}
                          />
                        </label>
                      )}

                      {rule.action === 'open-link' && (
                        <label className="proto-row">
                          <span className="proto-row-label">URL</span>
                          <input
                            type="url"
                            aria-label="Destination URL"
                            className="proto-text-input"
                            placeholder="https://example.com"
                            value={rule.url ?? ''}
                            onChange={e => handlePatchInteraction(rule.id, { url: e.target.value })}
                          />
                        </label>
                      )}

                      {showsMotion && (
                        <>
                          <label className="proto-row">
                            <span className="proto-row-label">Animation</span>
                            <MaterialSelect
                              label="Transition animation"
                              value={t.animation}
                              onChange={next =>
                                handlePatchTransition(rule.id, {
                                  animation: next as TransitionAnimation,
                                })
                              }
                              options={ANIMATION_OPTIONS}
                            />
                          </label>

                          {isDirectionalAnimation(t.animation) && (
                            <label className="proto-row">
                              <span className="proto-row-label">Direction</span>
                              <MaterialSelect
                                label="Transition direction"
                                value={t.direction ?? 'right'}
                                onChange={next =>
                                  handlePatchTransition(rule.id, {
                                    direction: next as TransitionDirection,
                                  })
                                }
                                options={DIRECTION_OPTIONS}
                              />
                            </label>
                          )}

                          {t.animation !== 'instant' && (
                            <>
                              <label className="proto-row">
                                <span className="proto-row-label">Easing</span>
                                <MaterialSelect
                                  label="Transition easing"
                                  value={t.easing}
                                  onChange={next =>
                                    handlePatchTransition(rule.id, {
                                      easing: next as EasingPreset,
                                    })
                                  }
                                  options={easingOptions}
                                />
                              </label>

                              <NumberInput {...timingInput} label="Transition duration ms"
                                displayLabel={springMode ? 'Settle est.' : 'Duration'} max={10000}
                                value={t.durationMs} readOnly={springMode && motionEngine !== 'css'}
                                onChange={durationMs => handlePatchTransition(rule.id, { durationMs })} />
                            </>
                          )}
                          {t.animation === 'smart-animate' && selectedLayer && (
                            <SelectedLayerTiming layer={selectedLayer} transition={t} onChange={value => {
                              const layerTiming = { ...t.layerTiming };
                              if (value) layerTiming[selectedLayer.id] = value;
                              else delete layerTiming[selectedLayer.id];
                              handlePatchTransition(rule.id, {
                                layerTiming: Object.keys(layerTiming).length ? layerTiming : undefined,
                              }, 'Edit layer timing');
                            }} />
                          )}

                          {rule.trigger !== 'after-delay' && (
                            <NumberInput {...timingInput} label="Transition delay ms" displayLabel="Delay"
                              max={30000} value={t.delayMs ?? 0}
                              onChange={delayMs => handlePatchTransition(rule.id, { delayMs })} />
                          )}

                          {t.animation !== 'instant' && (
                            <CurveEditor
                              transition={t}
                              onChange={patch => handlePatchTransition(rule.id, patch)}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </InspectorReveal>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
