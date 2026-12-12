import { createContext, useContext, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './iconRegistry';

type ScrubTransaction = {
  preview(edit: () => void): void;
  finish(commit: boolean): void;
};

export const PrecisionScrubContext = createContext<{
  scope: object;
  begin(label: string): ScrubTransaction | undefined;
} | null>(null);

export type PrecisionOptions = {
  icon: IconName;
  description: string;
  decimals: number;
  scrubStep?: number;
};

function parseDraft(draft: string) {
  const text = draft.trim().replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

export function NumberInput({
  label, value, mixed = false, inherited = false, min, max, step = 1, unit, precision, overridden = false,
  onReset, onChange, liveTyping = !precision, showLabel = !precision, density = 'regular',
  displayLabel = label, labelPosition = 'above', placeholder, disabled, readOnly, clearToDefault = false, inlineSlider,
}: {
  label: string;
  value: number;
  mixed?: boolean;
  inherited?: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  precision?: PrecisionOptions;
  overridden?: boolean;
  onReset?: () => void;
  onChange: (value: number) => void;
  liveTyping?: boolean;
  showLabel?: boolean;
  displayLabel?: string;
  labelPosition?: 'above' | 'inline';
  density?: 'regular' | 'compact';
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  clearToDefault?: boolean;
  inlineSlider?: ReactNode;
}) {
  const scrub = useContext(PrecisionScrubContext);
  const [draft, setDraft] = useState<string | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const stepping = useRef(false);
  const active = useRef<{ pointer: number; move(event: PointerEvent<HTMLButtonElement>): void; finish(commit: boolean): void } | null>(null);
  const edit = useRef(onChange);
  edit.current = onChange;
  useLayoutEffect(() => () => active.current?.finish(false), [scrub?.scope]);

  const decimals = precision?.decimals ?? 2;
  const description = precision?.description ?? label;
  const unresolved = mixed || inherited;
  const format = (number: number) => String(Number(number.toFixed(decimals)));
  const bound = (number: number) => Math.min(max ?? Infinity,
    Math.max(min ?? -Infinity, Number(format(number))));
  const entered = draft === null ? undefined : parseDraft(draft);
  const editable = !disabled && !readOnly;
  const commit = (draftValue: number | undefined, explicit = false) => {
    stepping.current = false;
    setDraft(null);
    if (!editable) return;
    if (draftValue === undefined) {
      if (explicit && !clearToDefault && overridden && draft?.trim() === '') onReset?.();
      return;
    }
    const next = bound(draftValue);
    if (unresolved || next !== value || (explicit && onReset && !overridden)) onChange(next);
  };
  const adjusted = (direction: number) => bound((entered ?? value) + step * direction);

  const start = (event: PointerEvent<HTMLButtonElement>) => {
    if (!editable || !scrub || event.button !== 0 || active.current) return;
    if (event.pointerType !== 'touch') event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    const pointer = event.pointerId;
    const origin = value;
    const startX = event.clientX;
    const startY = event.clientY;
    const touch = event.pointerType === 'touch';
    let previousX = startX;
    let delta = 0;
    let last = origin;
    let transaction: ScrubTransaction | undefined;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const finish = (save: boolean) => {
      if (active.current?.pointer !== pointer) return;
      active.current = null;
      controller.abort();
      if (target.hasPointerCapture(pointer)) target.releasePointerCapture(pointer);
      setScrubbing(false);
      transaction?.finish(save && last !== origin);
    };
    window.addEventListener('blur', () => finish(false), options);
    window.addEventListener('keydown', event => {
      if (!transaction) return;
      if (event.key === 'Escape' || event.key === 'Tab') finish(false);
      if (event.key !== 'Tab') {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, options);
    target.setPointerCapture(pointer);
    active.current = {
      pointer,
      finish,
      move(event) {
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (!transaction) {
          if (touch && Math.abs(dy) >= 5 && Math.abs(dy) > Math.abs(dx)) {
            finish(false);
            return;
          }
          if (Math.abs(dx) < (touch ? 5 : 2)) return;
          transaction = scrub.begin('Adjust ' + label);
          if (!transaction) { finish(false); return; }
          setDraft(null);
          setScrubbing(true);
        }
        const modifier = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
        const sensitivity = precision?.scrubStep ?? step / 2;
        delta = Math.min((max ?? Infinity) - origin, Math.max((min ?? -Infinity) - origin,
          delta + (event.clientX - previousX) * sensitivity * modifier));
        previousX = event.clientX;
        const next = bound(origin + delta);
        if (next === last) return;
        last = next;
        transaction.preview(() => edit.current(next));
      },
    };
  };
  const handle = <button type="button" className="precision-scrub" tabIndex={-1}
    aria-label={'Scrub ' + label} title={description + ' · drag to adjust · Shift coarse, Alt fine'}
    disabled={!editable} onClick={() => input.current?.focus()}
    onPointerDown={start}
    onPointerMove={event => {
      if (active.current?.pointer === event.pointerId) active.current.move(event);
    }}
    onPointerUp={event => {
      if (active.current?.pointer === event.pointerId) {
        active.current.finish(event.currentTarget.hasPointerCapture(event.pointerId));
      }
    }}
    onPointerCancel={event => {
      if (active.current?.pointer === event.pointerId) active.current.finish(false);
    }}
    onLostPointerCapture={event => {
      if (active.current?.pointer === event.pointerId) active.current.finish(false);
    }}>
    {density === 'compact' ? (unit === 'x' ? '×' : unit) : <Icon name={precision?.icon ?? 'edit'} size={16} />}
  </button>;

  const displayed = draft ?? (unresolved && !scrubbing ? '' : format(value));
  const hint = mixed ? placeholder ?? 'Mixed' : placeholder;
  const displayedUnit = unit === 'x' ? '×' : unit;
  const valueText = (draft ?? format(value)) + (displayedUnit ? ' ' + displayedUnit : '');
  const valueTitle = [
    description,
    inlineSlider && (displayed || hint) && (displayed ? valueText : hint),
    overridden && onReset && 'Clear to restore default',
  ].filter(Boolean).join(' · ');
  const number = <span className="precision-value" data-display={displayed || hint || '0'}>
      <input ref={input} type="text" role="spinbutton" inputMode={decimals ? 'decimal' : 'numeric'}
        autoComplete="off" spellCheck={false} aria-label={label}
        aria-description={[description, unit && '(' + unit + ')', overridden && onReset && 'Clear the value to restore its default.'].filter(Boolean).join(' ')}
        aria-valuemin={min} aria-valuemax={max}
        aria-valuenow={unresolved && !scrubbing ? undefined : entered === undefined ? value : bound(entered)}
        aria-valuetext={mixed && !scrubbing && draft === null ? hint : (inherited ? 'Inherited ' : '') + valueText}
        title={valueTitle} placeholder={hint}
        value={displayed} disabled={disabled} readOnly={readOnly}
        onFocus={event => event.currentTarget.select()}
        onChange={event => {
          const text = event.currentTarget.value;
          setDraft(text);
          const next = parseDraft(text);
          if (clearToDefault && !text && overridden) onReset?.();
          else if (liveTyping && next !== undefined && (unresolved || bound(next) !== value)) onChange(bound(next));
        }}
        onBlur={() => commit(entered, !stepping.current)}
        onKeyDown={event => {
          if (!editable || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || (event.altKey && !inlineSlider)) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            commit(undefined);
          } else if (event.key === 'Enter') {
            event.preventDefault();
            commit(entered, true);
            event.currentTarget.select();
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            stepping.current = true;
            const modifier = inlineSlider ? event.shiftKey ? 10 : event.altKey ? 0.1 : 1 : 1;
            setDraft(format(adjusted((event.key === 'ArrowUp' ? 1 : -1) * modifier)));
          }
        }}
        onKeyUp={event => {
          if (stepping.current && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) commit(entered);
        }} />
    </span>;
  const suffix = displayedUnit && <span className="prop-unit" aria-hidden="true">{displayedUnit}</span>;

  return <div className={'prop-num-field is-precision' + (overridden ? ' is-overridden' : '')
    + (inlineSlider ? ' is-inline-scalar' : '')
    + (density === 'compact' ? ' is-compact-precision' : '') + (scrubbing ? ' is-scrubbing' : '')
    + (showLabel && labelPosition === 'inline' ? ' has-inline-label' : '')}
    onKeyDown={event => event.stopPropagation()}>
    {inlineSlider ? <>{handle}{inlineSlider}</> : showLabel && <span className="prop-num-label">{displayLabel}</span>}
    <div className="prop-num-wrap" onClick={inlineSlider ? () => input.current?.focus() : undefined}>
      {inlineSlider ? <span className="precision-scalar-content">{number}{suffix}</span> :
        <>{density === 'regular' && handle}{number}{density === 'compact' ? handle : suffix}</>}
      {density === 'regular' && !inlineSlider && <span className="precision-steppers">
        {([1, -1] as const).map(direction => {
          const action = (direction === 1 ? 'Increase ' : 'Decrease ') + label;
          return <button key={direction} type="button" aria-label={action} title={action} disabled={!editable}
            onPointerDown={event => event.preventDefault()} onClick={() => commit(adjusted(direction))}>
            <Icon name="chevronDown" size={14} className={direction === 1 ? 'precision-increase' : undefined} />
          </button>;
        })}
      </span>}
    </div>
  </div>;
}
