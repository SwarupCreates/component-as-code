import React, { useLayoutEffect, useRef, useState } from 'react';
import { m } from 'motion/react';
import { selectionSpring, useLayoutMotion } from '../motion';

export type SegmentedOption<T extends string> = {
  value: T;
  label?: React.ReactNode;
  ariaLabel?: string;
  title?: string;
  className?: string;
  disabled?: boolean;
  renderContent?: (selected: boolean) => React.ReactNode;
};

export type AnimatedSegmentedControlProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  role?: 'group' | 'tablist';
  tone?: 'inverse' | 'primary-container';
  className?: string;
  wrapSafe?: boolean;
  arrowNavigation?: boolean;
};

export function AnimatedSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = 'group',
  tone = 'inverse',
  className = '',
  wrapSafe = false,
  arrowNavigation = false,
}: AnimatedSegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{
    left: number; width: number; top: number; height: number; radius: string; wrapped: boolean;
  }>();
  const animateMotion = useLayoutMotion();

  // Measure in the group's coordinate space. Panel entrance transforms and
  // content height changes must never become part of the selection spring.
  useLayoutEffect(() => {
    const group = containerRef.current!;
    const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>(':scope > button'));
    const measure = () => {
      const active = buttons.find(button => button.classList.contains('is-selected'));
      if (!active || !active.offsetWidth) {
        setPill(undefined);
        return;
      }
      const wrapped = wrapSafe && buttons.some(button => Math.abs(button.offsetTop - active.offsetTop) > 4);
      const { offsetLeft: left, offsetWidth: width, offsetTop: top, offsetHeight: height } = active;
      const radius = getComputedStyle(active).borderRadius;
      setPill(old => old && old.left === left && old.width === width && old.top === top &&
        old.height === height && old.radius === radius && old.wrapped === wrapped
        ? old : { left, width, top, height, radius, wrapped });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    buttons.forEach(button => observer.observe(button));
    return () => observer.disconnect();
  }, [value, options, wrapSafe, className]);

  const isTablist = role === 'tablist';
  const indicatorTransition = animateMotion && !pill?.wrapped ? selectionSpring : { duration: 0 };

  return (
      <div
        ref={containerRef}
        role={role}
        aria-label={ariaLabel}
        onKeyDown={arrowNavigation ? event => {
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
          if (!buttons.length) return;
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const last = buttons.length - 1;
          let next: number;
          switch (event.key) {
            case 'ArrowLeft':
            case 'ArrowUp': next = (index - 1 + buttons.length) % buttons.length; break;
            case 'ArrowRight':
            case 'ArrowDown': next = (index + 1) % buttons.length; break;
            case 'Home': next = 0; break;
            case 'End': next = last; break;
            default: return;
          }
          event.preventDefault();
          event.stopPropagation();
          buttons[next].focus();
          buttons[next].click();
        } : undefined}
        className={
          'animated-segmented tone-' +
          tone +
          (pill?.wrapped ? ' is-wrapped' : '') +
          (className ? ' ' + className : '')
        }
      >
        {options.map(option => {
          const selected = option.value === value;
          const content = option.renderContent
            ? option.renderContent(selected)
            : option.label;
          return (
            <button
              key={option.value}
              type="button"
              role={isTablist ? 'tab' : undefined}
              aria-selected={isTablist ? selected : undefined}
              aria-pressed={selected}
              aria-label={option.ariaLabel}
              data-option-value={arrowNavigation ? option.value : undefined}
              title={option.title}
              disabled={option.disabled}
              className={
                'animated-segmented-btn' +
                (selected ? ' is-selected' : '') +
                (option.className ? ' ' + option.className : '')
              }
              onClick={() => onChange(option.value)}
            >
              <span className="animated-segmented-content">{content}</span>
            </button>
          );
        })}
        {pill && <m.span
          className="segmented-active-pill"
          aria-hidden="true"
          initial={false}
          style={{ left: 0, top: pill.top, height: pill.height, borderRadius: pill.radius }}
          animate={{ x: pill.left, width: pill.width }}
          transition={indicatorTransition}
        />}
      </div>
  );
}
