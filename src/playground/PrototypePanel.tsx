import React, { useEffect, useRef, useState } from 'react';
import { AnimationEngineSelector } from '../components/AnimationEngineSelector';
import { CurveEditor } from './CurveEditor';
import { Icon } from '../components/Icon';
import { resolveTimingOverride } from './layerTiming';
import {
  ACTION_OPTIONS,
  ANIMATION_OPTIONS,
  BEZIER_EASING_OPTIONS,
  BEZIER_PRESETS,
  createDefaultTransition,
  DIRECTION_OPTIONS,
  estimateSpringDurationMs,
  isDirectionalAnimation,
  isSpringEasing,
  SPRING_EASING_OPTIONS,
  SPRING_PRESETS,
  transitionSummary,
  TRIGGER_OPTIONS,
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
  type StateInteraction,
  type StateNameValidation,
  type TransitionAnimation,
  type TransitionConfig,
  type TransitionDirection,
  type TimingOverride,
} from './types';

function createRule(states: ComponentState[], currentState: ComponentState): StateInteraction {
  const other = states.find(s => s.id !== currentState.id) ?? states[0];
  return {
    id: `int-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    trigger: 'on-click',
    action: 'change-to',
    destinationStateId: other?.id,
    transition: createDefaultTransition({ easing: 'quick' }),
  };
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
        <select
          className="proto-select"
          aria-label="Gamepad button binding"
          value={typeof gamepadButton === 'number' ? String(gamepadButton) : ''}
          onChange={e =>
            onChange({
              gamepadButton: e.target.value === '' ? undefined : Number(e.target.value),
            })
          }
        >
          <option value="">None</option>
          {Array.from({ length: 16 }, (_, idx) => (
            <option key={idx} value={String(idx)}>
              Button {idx}
              {idx === 0 ? ' (A / Cross)' : idx === 1 ? ' (B / Circle)' : idx === 2 ? ' (X)' : idx === 3 ? ' (Y)' : ''}
            </option>
          ))}
        </select>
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
          <label className="proto-row" key={key}>
            <span className="proto-row-label">{name === 'duration' ? 'Duration' : 'Delay'}</span>
            <div className="num-input-wrap">
              <input
                type="number"
                min={0}
                step={25}
                aria-label={label + ' ' + name + ' ms'}
                value={value[key] ?? ''}
                placeholder={String(inherited[key] ?? 0)}
                disabled={key === 'durationMs' && isSpringEasing(resolved.easing)}
                onChange={e => onChange({
                  ...value,
                  [key]: e.target.value === '' ? undefined : Math.max(0, e.target.valueAsNumber || 0),
                })}
              />
              <span className="num-unit">ms</span>
            </div>
          </label>
        );
      })}
      <label className="proto-row">
        <span className="proto-row-label">Easing</span>
        <select className="proto-select"
          aria-label={label + ' easing'}
          value={value.easing ?? ''}
          onChange={e => onChange({
            ...value,
            easing: (e.target.value || undefined) as EasingPreset | undefined,
            bezier: undefined,
            spring: undefined,
          })}
        >
          <option value="">Inherited</option>
          {[...BEZIER_EASING_OPTIONS, ...SPRING_EASING_OPTIONS].map(option =>
            <option key={option.value} value={option.value}>{option.label}</option>,
          )}
        </select>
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
    <details className="proto-layer-timing" key={layer.id}>
      <summary>Layer timing · {layer.name}</summary>
      <p>Empty fields inherit the interaction or layer values.</p>
      <LayerTimingFields label="Layer motion" inherited={inherited} value={motion}
        onChange={value => onChange({ ...value, opacity, stagger })} />
      <LayerTimingFields label="Layer opacity" inherited={motionInherited} value={opacity ?? {}}
        onChange={value => onChange({ ...motion, opacity: value, stagger })} />
      {layer.kind === 'group' && (
        <>
          <label className="proto-row">
            <span className="proto-row-label">Child stagger</span>
            <div className="num-input-wrap">
              <input type="number" min={0} step={25} aria-label="Child stagger ms"
                value={stagger?.intervalMs ?? ''}
                placeholder="0"
                onChange={e => onChange({
                  ...motion, opacity,
                  stagger: e.target.value === '' ? undefined : {
                    intervalMs: Math.max(0, e.target.valueAsNumber || 0),
                    order: stagger?.order ?? 'forward',
                  },
                })} />
              <span className="num-unit">ms</span>
            </div>
          </label>
          <label className="proto-row">
            <span className="proto-row-label">Order</span>
            <select className="proto-select" aria-label="Child stagger order" value={stagger?.order ?? 'forward'}
              onChange={e => onChange({
                ...motion, opacity,
                stagger: { intervalMs: stagger?.intervalMs ?? 0, order: e.target.value === 'reverse' ? 'reverse' : 'forward' },
              })}>
              <option value="forward">Forward</option>
              <option value="reverse">Reverse</option>
            </select>
          </label>
        </>
      )}
      {override && <button type="button" className="tool-chip" onClick={() => onChange()}>Reset layer timing to inherited</button>}
    </details>
  );
}

export function PrototypePanel({
  states,
  stateIndex,
  selectedLayer,
  motionEngine,
  onChangeMotionEngine,
  onRenameState,
  onUpdateStateInteractions,
}: {
  states: ComponentState[];
  stateIndex: number;
  selectedLayer?: LayerBase;
  motionEngine: MotionEngine;
  onChangeMotionEngine: (engine: MotionEngine) => void;
  onRenameState: (stateId: string, name: string) => StateNameValidation;
  onUpdateStateInteractions: (stateId: string, interactions: StateInteraction[], historyLabel?: string) => void;
}) {
  const currentState = states[stateIndex] ?? states[0];
  const interactions = currentState.interactions ?? [];
  const [openId, setOpenId] = useState<string | null>(() => interactions[0]?.id ?? null);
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
      setOpenId(list[0]?.id ?? null);
    }
  }, [currentState.id, currentState.interactions, openId]);

  function handleAddInteraction() {
    const rule = createRule(states, currentState);
    onUpdateStateInteractions(currentState.id, [...interactions, rule]);
    setOpenId(rule.id);
  }

  function handlePatchInteraction(id: string, patch: Partial<StateInteraction>) {
    onUpdateStateInteractions(
      currentState.id,
      interactions.map(item => (item.id === id ? { ...item, ...patch } : item)),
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
      <div className="prop-group">
        <h5>Animation Engine</h5>
        <AnimationEngineSelector
          value={motionEngine}
          onChange={onChangeMotionEngine}
          ariaLabel="Physics animation library"
        />
        <p className="coord-hint">
          Drives live Preview, Standalone New Tab Preview, and generated React code.
        </p>
      </div>

      <div className="prop-group">
        <div className="prop-group-head">
          <h5>State Settings</h5>
          <span className="state-pill">
            {currentState.isBase ? `Base · ${currentState.name}` : currentState.name}
          </span>
        </div>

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
        {currentState.isBase && (
          <p className="coord-hint">
            Base baseline properties inherited by variant states unless overridden.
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
              const t = rule.transition;
              const springMode = isSpringEasing(t.easing);
              const needsDestination = rule.action === 'change-to';
              const showsMotion = rule.action === 'change-to' || rule.action === 'back';

              return (
                <div key={rule.id} className={'interaction-card' + (isOpen ? ' is-open' : '')}>
                  <div className="interaction-card-head">
                    <button
                      type="button"
                      className="interaction-summary-btn"
                      aria-expanded={isOpen}
                      onClick={() => setOpenId(isOpen ? null : rule.id)}
                    >
                      <span>{transitionSummary(rule, states)}</span>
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

                  {isOpen && (
                    <div className="interaction-card-body">
                      <label className="proto-row">
                        <span className="proto-row-label">Trigger</span>
                        <select
                          className="proto-select"
                          aria-label="Interaction trigger"
                          value={rule.trigger}
                          onChange={e => {
                            const nextTrigger = e.target.value as InteractionTrigger;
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
                        >
                          {TRIGGER_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {rule.trigger === 'after-delay' && (
                        <label className="proto-row">
                          <span className="proto-row-label">Delay</span>
                          <div className="num-input-wrap">
                            <input
                              type="number"
                              aria-label="Trigger delay ms"
                              min={0}
                              max={30000}
                              step={50}
                              value={rule.delayMs ?? 800}
                              onChange={e =>
                                handlePatchInteraction(rule.id, {
                                  delayMs: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                            />
                            <span className="num-unit">ms</span>
                          </div>
                        </label>
                      )}

                      {rule.trigger === 'on-drag' && (
                        <label className="proto-row">
                          <span className="proto-row-label">Drag axis</span>
                          <select
                            className="proto-select"
                            aria-label="Drag axis"
                            value={rule.dragAxis ?? 'any'}
                            onChange={e =>
                              handlePatchInteraction(rule.id, {
                                dragAxis: e.target.value as DragAxis,
                              })
                            }
                          >
                            <option value="any">Any direction</option>
                            <option value="horizontal">Horizontal</option>
                            <option value="vertical">Vertical</option>
                          </select>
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
                        <select
                          className="proto-select"
                          aria-label="Interaction action"
                          value={rule.action}
                          onChange={e => {
                            const nextAction = e.target.value as InteractionAction;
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
                        >
                          {ACTION_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {needsDestination && (
                        <label className="proto-row">
                          <span className="proto-row-label">Destination</span>
                          <select
                            className="proto-select"
                            aria-label="Destination state"
                            value={rule.destinationStateId ?? ''}
                            onChange={e =>
                              handlePatchInteraction(rule.id, {
                                destinationStateId: e.target.value,
                              })
                            }
                          >
                            {states.map(st => (
                              <option key={st.id} value={st.id} disabled={st.id === currentState.id}>
                                {st.name}
                                {st.id === currentState.id ? ' (current)' : ''}
                              </option>
                            ))}
                          </select>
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
                            <select
                              className="proto-select"
                              aria-label="Transition animation"
                              value={t.animation}
                              onChange={e =>
                                handlePatchTransition(rule.id, {
                                  animation: e.target.value as TransitionAnimation,
                                })
                              }
                            >
                              {ANIMATION_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          {isDirectionalAnimation(t.animation) && (
                            <label className="proto-row">
                              <span className="proto-row-label">Direction</span>
                              <select
                                className="proto-select"
                                aria-label="Transition direction"
                                value={t.direction ?? 'right'}
                                onChange={e =>
                                  handlePatchTransition(rule.id, {
                                    direction: e.target.value as TransitionDirection,
                                  })
                                }
                              >
                                {DIRECTION_OPTIONS.map(opt => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          {t.animation !== 'instant' && (
                            <>
                              <label className="proto-row">
                                <span className="proto-row-label">Easing</span>
                                <select
                                  className="proto-select"
                                  aria-label="Transition easing"
                                  value={t.easing}
                                  onChange={e =>
                                    handlePatchTransition(rule.id, {
                                      easing: e.target.value as EasingPreset,
                                    })
                                  }
                                >
                                  <optgroup label="Cubic Curves">
                                    {BEZIER_EASING_OPTIONS.map(opt => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                  <optgroup label="Physics Springs">
                                    {SPRING_EASING_OPTIONS.map(opt => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                </select>
                              </label>

                              <label className="proto-row">
                                <span className="proto-row-label">
                                  {springMode ? 'Settle est.' : 'Duration'}
                                </span>
                                <div className="num-input-wrap">
                                  <input
                                    type="number"
                                    aria-label="Transition duration ms"
                                    min={0}
                                    max={10000}
                                    step={25}
                                    value={t.durationMs}
                                    readOnly={springMode && motionEngine !== 'css'}
                                    onChange={e =>
                                      handlePatchTransition(rule.id, {
                                        durationMs: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                  />
                                  <span className="num-unit">ms</span>
                                </div>
                              </label>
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
                            <label className="proto-row">
                              <span className="proto-row-label">Delay</span>
                              <div className="num-input-wrap">
                                <input
                                  type="number"
                                  aria-label="Transition delay ms"
                                  min={0}
                                  max={30000}
                                  step={25}
                                  value={t.delayMs ?? 0}
                                  onChange={e =>
                                    handlePatchTransition(rule.id, {
                                      delayMs: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                />
                                <span className="num-unit">ms</span>
                              </div>
                            </label>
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
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
