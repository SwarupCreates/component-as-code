import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m, useIsPresent } from 'motion/react';
import { layoutSpring, useLayoutMotion } from '../motion';

type Content = { label: string; anchor: HTMLButtonElement; sideBoundary?: HTMLElement; children: ReactNode };

function AnchoredTypographyPanel({ id, label, anchor, sideBoundary, children, onDismiss }: Content & {
  id: string;
  onDismiss: (restoreFocus: boolean) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const animate = useLayoutMotion();
  const present = useIsPresent();

  useLayoutEffect(() => {
    const element = panel.current;
    if (!present || !element) return;
    const position = () => {
      const viewport = document.documentElement;
      const rect = anchor.getBoundingClientRect();
      const padding = 8;
      const gap = 8;
      const width = Math.min(336, viewport.clientWidth - 2 * padding);
      const allowedHeight = Math.min(420, viewport.clientHeight - 2 * padding);
      element.style.width = width + 'px';
      element.style.maxHeight = allowedHeight + 'px';
      const height = element.offsetHeight;
      const sideEdge = sideBoundary?.getBoundingClientRect().left ?? rect.left;
      const side = sideEdge >= width + gap + padding;
      const left = side ? sideEdge - width - gap : Math.min(rect.left, viewport.clientWidth - width - padding);
      const top = side ? rect.top : rect.bottom + gap + height <= viewport.clientHeight ? rect.bottom + gap : rect.top - gap - height;
      element.style.left = Math.max(padding, left) + 'px';
      element.style.top = Math.max(padding, Math.min(top, viewport.clientHeight - height - padding)) + 'px';
    };
    const ownMenu = (target: Node) => Array.from(element.querySelectorAll('[aria-controls]')).some(control => {
      const menu = document.getElementById(control.getAttribute('aria-controls') ?? '');
      return menu?.contains(target);
    });
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !anchor.contains(target) && !element.contains(target) && !ownMenu(target)) {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && element.contains(focused)) focused.blur();
        onDismiss(false);
      }
    };
    const observe = new ResizeObserver(position);
    observe.observe(element);
    observe.observe(anchor);
    if (sideBoundary) observe.observe(sideBoundary);
    position();
    (element.querySelector<HTMLElement>('[data-initial-focus]') ?? element).focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      observe.disconnect();
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [anchor, onDismiss, present, sideBoundary]);

  return <m.div ref={panel} id={id} role={present ? 'dialog' : undefined} aria-label={label}
    aria-hidden={!present || undefined} inert={!present} tabIndex={-1}
    className="typography-popover"
    initial={animate ? { opacity: 0, y: 5 } : false} animate={{ opacity: 1, y: 0 }}
    exit={animate ? { opacity: 0, y: 3 } : { opacity: 0 }}
    transition={animate ? layoutSpring : { duration: 0 }}
    onKeyDownCapture={event => {
      if (event.key === 'Escape' && event.target instanceof Element && event.target.closest('.is-precision, .material-slider')) {
        event.preventDefault();
        queueMicrotask(() => onDismiss(true));
      }
    }}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        const nested = event.target instanceof Element && event.target.closest('[aria-expanded="true"][role="combobox"]');
        if (!nested) {
          event.preventDefault();
          event.stopPropagation();
          onDismiss(true);
        }
      }
    }}
    onBlur={event => {
      if (!present) return;
      const target = event.relatedTarget;
      if (target instanceof Node && !event.currentTarget.contains(target) && !anchor.contains(target)) onDismiss(false);
    }}>
    {children}
  </m.div>;
}

export function TypographyPopover({ id, content, onDismiss }: {
  id: string;
  content: Content | null;
  onDismiss: (restoreFocus: boolean) => void;
}) {
  if (typeof document === 'undefined') return null;
  return createPortal(<AnimatePresence>
    {content && <AnchoredTypographyPanel key={content.label} id={id} {...content} onDismiss={onDismiss} />}
  </AnimatePresence>, document.body);
}
