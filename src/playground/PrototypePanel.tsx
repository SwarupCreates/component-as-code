import React, { useEffect, useRef, useState } from 'react';
import { TechStackLogo } from '../components/TechStackLogo';
import { CurveEditor } from './CurveEditor';
import { EditorGlyph } from './EditorIcons';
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
  type MotionEngine,
  type StateInteraction,
  type TransitionAnimation,
  type TransitionConfig,
  type TransitionDirection,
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

export function PrototypePanel({
  states,
  stateIndex,
  motionEngine,
  onChangeMotionEngine,
  onRenameState,
  onUpdateStateTiming,
  onUpdateStateInteractions,
}: {
  states: ComponentState[];
  stateIndex: number;
  motionEngine: MotionEngine;
  onChangeMotionEngine: (engine: MotionEngine) => void;
  onRenameState: (stateId: string, name: string) => void;
  onUpdateStateTiming: (stateId: string, patch: { entryDelayMs?: number; exitDelayMs?: number }) => void;
  onUpdateStateInteractions: (stateId: string, interactions: StateInteraction[]) => void;
}) {
  const currentState = states[stateIndex] ?? states[0];
  const interactions = currentState.interactions ?? [];
  const [openId, setOpenId] = useState<string | null>(() => interactions[0]?.id ?? null);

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

  function handlePatchTransition(id: string, patch: Partial<TransitionConfig>) {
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
        <div className="segmented-pills engine-pills" role="group" aria-label="Physics animation library">
          {(
            [
              ['framer-motion', 'Framer Motion'],
              ['animejs', 'Anime.js'],
              ['css', 'CSS'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={motionEngine === id}
              onClick={() => onChangeMotionEngine(id)}
            >
              <TechStackLogo id={id} size={14} inverted={motionEngine === id} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <p className="coord-hint">
          Drives live Preview, Standalone New Tab Preview, and generated React code.
        </p>
      </div>

      <div className="prop-group">
        <div className="prop-group-head">
          <h5>State Settings &amp; Delays</h5>
          <span className="state-pill">
            {currentState.isBase ? 'Base · Default' : currentState.name}
          </span>
        </div>

        {!currentState.isBase && (
          <label className="proto-row">
            <span className="proto-row-label">Name</span>
            <input
              type="text"
              aria-label="State name"
              className="proto-text-input"
              value={currentState.name}
              onChange={e => onRenameState(currentState.id, e.target.value)}
            />
          </label>
        )}

        <div className="prop-grid-2">
          <label className="num-field">
            <span>Entry delay</span>
            <div className="num-input-wrap">
              <input
                type="number"
                aria-label="State entry delay ms"
                min={0}
                max={10000}
                step={50}
                value={currentState.entryDelayMs ?? 0}
                onChange={e =>
                  onUpdateStateTiming(currentState.id, {
                    entryDelayMs: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
              <span className="num-unit">ms</span>
            </div>
          </label>

          <label className="num-field">
            <span>Exit delay</span>
            <div className="num-input-wrap">
              <input
                type="number"
                aria-label="State exit delay ms"
                min={0}
                max={10000}
                step={50}
                value={currentState.exitDelayMs ?? 0}
                onChange={e =>
                  onUpdateStateTiming(currentState.id, {
                    exitDelayMs: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
              <span className="num-unit">ms</span>
            </div>
          </label>
        </div>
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
            <EditorGlyph name="add" size={14} />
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
                      <EditorGlyph name="close" size={13} />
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
                          onChange={e =>
                            handlePatchInteraction(rule.id, {
                              trigger: e.target.value as InteractionTrigger,
                              delayMs:
                                e.target.value === 'after-delay' && rule.delayMs === undefined
                                  ? 800
                                  : rule.delayMs,
                            })
                          }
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

                              <CurveEditor
                                transition={t}
                                onChange={patch => handlePatchTransition(rule.id, patch)}
                              />
                            </>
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
