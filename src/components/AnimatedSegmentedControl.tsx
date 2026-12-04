import React, { useEffect, useId, useRef, useState } from 'react';
import { LayoutGroup, m } from 'motion/react';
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
  const groupId = useId();
  const pillLayoutId = `segmented-pill-${groupId}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [wrapped, setWrapped] = useState(false);
  const animateMotion = useLayoutMotion();

  useEffect(() => {
    if (!wrapSafe || !containerRef.current || typeof ResizeObserver === 'undefined') {
      setWrapped(false);
      return;
    }
    const el = containerRef.current;
    const measure = () => {
      const items = [...el.children] as HTMLElement[];
      if (items.length <= 1) {
        setWrapped(false);
        return;
      }
      const firstTop = items[0].offsetTop;
      setWrapped(items.some(child => Math.abs(child.offsetTop - firstTop) > 4));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [wrapSafe, options.length]);

  const isTablist = role === 'tablist';
  const indicatorTransition = animateMotion ? selectionSpring : { duration: 0 };

  return (
    <LayoutGroup id={groupId}>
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
          (wrapped ? ' is-wrapped' : '') +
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
              {selected &&
                (wrapped ? (
                  <span
                    className="segmented-active-pill is-static"
                    aria-hidden="true"
                  />
                ) : (
                  <m.span
                    className="segmented-active-pill"
                    layoutId={pillLayoutId}
                    aria-hidden="true"
                    initial={false}
                    transition={indicatorTransition}
                  />
                ))}
              <span className="animated-segmented-content">{content}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
