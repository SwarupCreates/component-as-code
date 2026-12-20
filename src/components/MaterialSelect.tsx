import { AnimatePresence, m, useIsPresent } from 'motion/react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { selectionSpring, useLayoutMotion } from '../motion';
import { Icon } from './Icon';

export type MaterialOption<T extends string> = {
  value: T;
  label: string;
  disabled?: boolean;
  description?: string;
  group?: string;
  icon?: ReactNode;
};

function SelectOverlay({ children, ...props }: ComponentProps<typeof m.div>) {
  const present = useIsPresent();
  return <m.div {...props} role={present ? 'listbox' : undefined} aria-hidden={!present || undefined}
    style={{ ...props.style, pointerEvents: present ? undefined : 'none' }}>{children}</m.div>;
}

export function MaterialSelect<T extends string>({
  label, value, options, onChange, disabled, placeholder = 'Select', className = '', triggerIcon,
}: {
  label: string;
  value: T;
  options: readonly MaterialOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  placeholder?: string;
  triggerIcon?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef({ text: '', time: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<{ top?: number; bottom?: number; left: number; width: number; maxHeight: number }>();
  const animate = useLayoutMotion();
  const selected = options.findIndex(option => option.value === value);
  const enabled = options.flatMap((option, index) => option.disabled ? [] : [index]);
  const expanded = open && !disabled && enabled.length > 0;
  const transition = animate ? selectionSpring : { duration: 0 };

  useLayoutEffect(() => {
    if (!expanded) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = document.documentElement;
      const inset = 8;
      const gap = 4;
      const below = viewport.clientHeight - rect.bottom - inset - gap;
      const above = rect.top - inset - gap;
      const preferredHeight = Math.min(280, (menu.current?.scrollHeight || 280) + 2);
      const up = below < preferredHeight && above > below;
      const width = Math.min(viewport.clientWidth - inset * 2, Math.max(160, rect.width));
      setPosition({
        ...(up ? { bottom: viewport.clientHeight - rect.top + gap } : { top: rect.bottom + gap }),
        left: Math.max(inset, Math.min(rect.left, viewport.clientWidth - width - inset)),
        width,
        maxHeight: Math.max(36, Math.min(280, up ? above : below)),
      });
    };
    const onScroll = (event: Event) => {
      if (!(event.target instanceof Node) || !menu.current?.contains(event.target)) place();
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [expanded]);

  useLayoutEffect(() => {
    const list = menu.current;
    const item = list?.querySelector<HTMLElement>(`[data-option-index="${active}"]`);
    if (!expanded || !list || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    const bottom = item.offsetTop + item.offsetHeight;
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [expanded, active, position]);

  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [expanded]);

  function show(fallback = enabled[0]) {
    if (!enabled.length) return;
    setActive(enabled.includes(selected) ? selected : fallback);
    search.current.text = '';
    setOpen(true);
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
    onChange(option.value);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (key === 'Tab') {
      setOpen(false);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (key === 'Escape' && !expanded) return;
    const printable = key.length === 1 && key !== ' ';
    if (!printable && !['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape'].includes(key)) {
      if (expanded) event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Escape') {
      setOpen(false);
    } else if (key === 'Enter' || key === ' ') {
      if (expanded) choose(active);
      else show();
    } else if (key === 'Home' || key === 'End') {
      show();
      setActive(key === 'Home' ? enabled[0] : enabled[enabled.length - 1]);
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      const step = key === 'ArrowDown' ? 1 : -1;
      if (expanded) setActive(enabled[(enabled.indexOf(active) + step + enabled.length) % enabled.length]);
      else show(step === 1 ? enabled[0] : enabled[enabled.length - 1]);
    } else {
      const now = performance.now();
      const letter = key.toLocaleLowerCase();
      const previous = now - search.current.time < 650 ? search.current.text : '';
      const prefix = previous === letter ? letter : previous + letter;
      const from = enabled.indexOf(expanded ? active : selected);
      const rotated = [...enabled.slice(from + 1), ...enabled.slice(0, from + 1)];
      const candidates = previous && prefix !== letter ? enabled : rotated;
      const match = candidates.find(index => options[index].label.toLocaleLowerCase().startsWith(prefix));
      search.current = { text: prefix, time: now };
      if (match !== undefined) {
        setOpen(true);
        setActive(match);
      }
    }
  }

  const overlayRoot = trigger.current?.closest('dialog') ?? (typeof document === 'undefined' ? null : document.body);
  return <>
    <button ref={trigger} type="button" className={'material-select ' + className} role="combobox"
      title={triggerIcon ? (options[selected] ? label+' · '+options[selected].label : label) : undefined} aria-description={options[selected]?.description} aria-label={label} aria-expanded={expanded} aria-haspopup="listbox" aria-controls={id}
      aria-activedescendant={expanded && active >= 0 ? `${id}-${active}` : undefined}
      data-select-value={value} disabled={disabled || !enabled.length}
      onClick={() => expanded ? setOpen(false) : show()} onKeyDown={onKeyDown} onBlur={() => setOpen(false)}>
      {triggerIcon ?? <>
      {options[selected]?.icon
        ? <span className="material-select-option-content">
            <span className="material-select-icon" aria-hidden="true">{options[selected].icon}</span>
            <span className="material-select-value" title={options[selected].label}>{options[selected].label}</span>
          </span>
        : <span className="material-select-value" title={options[selected]?.label}>{options[selected]?.label ?? placeholder}</span>}
      <m.span aria-hidden="true" animate={{ rotate: expanded ? 180 : 0 }} initial={false} transition={transition}>
        <Icon name="chevronDown" size={16} />
      </m.span>
      </>}
    </button>
    {overlayRoot && createPortal(<AnimatePresence>
      {expanded && <SelectOverlay key={id} ref={menu} id={id} aria-label={label + ' options'}
        className="material-select-menu" style={position ?? { visibility: 'hidden' }}
        initial={animate ? { opacity: 0, scale: 0.98 } : false}
        animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: animate ? 0.98 : 1 }} transition={transition}>
        {options.map((option, index) => <div key={option.value} role="presentation">
          {option.group && option.group !== options[index - 1]?.group &&
            <div className="material-select-group" aria-hidden="true">{option.group}</div>}
          <div id={`${id}-${index}`} role="option" data-option-index={index} data-option-value={option.value}
            title={option.description} aria-description={option.description}
            aria-selected={index === selected} aria-disabled={option.disabled || undefined}
            className={'material-select-option' + (index === active ? ' is-active' : '')}
            onPointerMove={event => { if (event.pointerType === 'mouse' && !option.disabled) setActive(index); }}
            onMouseDown={event => event.preventDefault()}
            onClick={() => choose(index)}>
            <span className={option.icon ? 'material-select-option-content' : undefined}>
              {option.icon && <span className="material-select-icon" aria-hidden="true">{option.icon}</span>}
              {option.label}
            </span>{index === selected && <Icon name="check" size={15} />}
          </div>
        </div>)}
      </SelectOverlay>}
    </AnimatePresence>, overlayRoot)}
  </>;
}
