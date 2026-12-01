import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { selectionSpring, useLayoutMotion } from '../motion';
import { EditorGlyph } from '../playground/EditorIcons';
import {
  SUPPORTED_MOTION_ENGINES,
  getMotionEngineMeta,
} from '../playground/engines';
import type { MotionEngine } from '../playground/types';
import { TechStackLogo } from './TechStackLogo';

export type AnimationEngineSelectorProps = {
  value: MotionEngine;
  onChange: (engine: MotionEngine) => void;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
};

export function AnimationEngineSelector({
  value,
  onChange,
  ariaLabel = 'Animation engine',
  compact = false,
  className = '',
}: AnimationEngineSelectorProps) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(() =>
    Math.max(
      0,
      SUPPORTED_MOTION_ENGINES.findIndex(e => e.id === value),
    ),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();
  const animateMotion = useLayoutMotion();
  const activeMeta = getMotionEngineMeta(value);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && rootRef.current && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  function openMenuAt(index: number) {
    const clamped = Math.max(0, Math.min(SUPPORTED_MOTION_ENGINES.length - 1, index));
    setFocusedIndex(clamped);
    setOpen(true);
    requestAnimationFrame(() => {
      optionRefs.current[clamped]?.focus();
    });
  }

  function handleSelect(engineId: MotionEngine) {
    onChange(engineId);
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    const selectedIdx = Math.max(
      0,
      SUPPORTED_MOTION_ENGINES.findIndex(item => item.id === value),
    );
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      openMenuAt(open ? (focusedIndex + 1) % SUPPORTED_MOTION_ENGINES.length : selectedIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      openMenuAt(
        open
          ? (focusedIndex - 1 + SUPPORTED_MOTION_ENGINES.length) %
              SUPPORTED_MOTION_ENGINES.length
          : selectedIdx,
      );
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      openMenuAt(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      openMenuAt(SUPPORTED_MOTION_ENGINES.length - 1);
    } else if ((e.key === 'Enter' || e.key === ' ') && !open) {
      e.preventDefault();
      openMenuAt(selectedIdx);
    }
  }

  function handleListKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const count = SUPPORTED_MOTION_ENGINES.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (focusedIndex + 1) % count;
      setFocusedIndex(next);
      optionRefs.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (focusedIndex - 1 + count) % count;
      setFocusedIndex(prev);
      optionRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFocusedIndex(0);
      optionRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      setFocusedIndex(count - 1);
      optionRefs.current[count - 1]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  }

  const menuTransition = animateMotion ? selectionSpring : { duration: 0 };

  return (
    <div
      ref={rootRef}
      className={
        'engine-selector' +
        (compact ? ' is-compact' : '') +
        (open ? ' is-open' : '') +
        (className ? ' ' + className : '')
      }
    >
      <button
        ref={triggerRef}
        type="button"
        className="engine-selector-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openMenuAt(
              Math.max(
                0,
                SUPPORTED_MOTION_ENGINES.findIndex(item => item.id === value),
              ),
            );
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <TechStackLogo id={activeMeta.techLogoId} size={compact ? 28 : 30} />
        <span className="engine-selector-current">{activeMeta.label}</span>
        <m.span
          className="engine-selector-chevron"
          aria-hidden="true"
          initial={false}
          animate={{ rotate: open ? 180 : 0 }}
          transition={menuTransition}
        >
          <EditorGlyph name="chevronDown" size={18} />
        </m.span>
      </button>

      <AnimatePresence>
        {open && (
          <m.div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="engine-selector-menu"
            initial={animateMotion ? { opacity: 0, y: -6, scale: 0.98 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={animateMotion ? { opacity: 0, y: -4, scale: 0.98 } : { opacity: 0 }}
            transition={menuTransition}
            onKeyDown={handleListKeyDown}
          >
            {SUPPORTED_MOTION_ENGINES.map((engine, index) => {
              const selected = engine.id === value;
              return (
                <button
                  key={engine.id}
                  ref={el => {
                    optionRefs.current[index] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-engine-option={engine.id}
                  className={
                    'engine-selector-option' + (selected ? ' is-selected' : '')
                  }
                  onClick={() => handleSelect(engine.id)}
                  onMouseEnter={() => setFocusedIndex(index)}
                >
                  <TechStackLogo id={engine.techLogoId} size={28} />
                  <span className="engine-selector-option-copy">
                    <span className="engine-selector-option-title">
                      {engine.label}
                    </span>
                    <span className="engine-selector-option-desc">
                      {engine.description}
                    </span>
                  </span>
                  {selected && (
                    <span className="engine-selector-check" aria-hidden="true">
                      <EditorGlyph name="check" size={16} />
                    </span>
                  )}
                </button>
              );
            })}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
