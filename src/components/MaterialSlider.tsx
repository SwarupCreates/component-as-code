import { useContext, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type PointerEvent } from 'react';
import { NumberInput, PrecisionScrubContext } from './PrecisionInput';

export function MaterialSlider({ label, value, min, max, step, disabled, unit, mixed, snapTo, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  snapTo?: number;
  disabled?: boolean;
  unit?: string;
  mixed?: boolean;
  onChange: (value: number) => void;
}) {
  const interaction = useContext(PrecisionScrubContext);
  const input = useRef<HTMLInputElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number>();
  const drag = useRef<{
    pointer: number;
    initial: number;
    last?: number;
    mixed?: boolean;
    session: ReturnType<NonNullable<typeof interaction>['begin']>;
  }>(undefined);

  const finish = (commit: boolean) => {
    const current = drag.current;
    if (!current) return;
    drag.current = undefined;
    setPreview(undefined);
    if (current.session) current.session.finish(commit);
    else if (commit && current.last !== undefined && (current.mixed || current.initial !== current.last)) onChange(current.last);
  };
  useLayoutEffect(() => {
    const cancel = () => finish(false);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [interaction?.scope, disabled]);

  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (current?.pointer !== event.pointerId || !track.current) return;
    const { left, width } = track.current.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.clientX - left) / Math.max(1, width)));
    const stepped = min + Math.round(fraction * (max - min) / step) * step;
    const next = snapTo !== undefined && Math.abs(stepped-snapTo)<=2 ? snapTo : fraction === 1 ? max : clamp(stepped);
    if (current.last === next) return;
    current.last = next;
    setPreview(next);
    current.session?.preview(() => onChange(next));
  }

  const clamp = (next: number) => Math.min(max, Math.max(min, Number(next.toFixed(10))));
  const authored = preview ?? value;
  const displayed = clamp(authored);
  const isMixed = mixed && preview === undefined;
  const isDisabled = disabled || max <= min;
  const valueLabel = Number(authored.toFixed(4)) + (unit === '%' ? '%' : unit ? ' ' + unit : '');
  // The native range provides keyboard and assistive technology access. The track owns pointer gestures and history.
  return <div className="material-slider" data-mixed={isMixed || undefined}
    style={{ '--slider-position': (max > min ? 100 * (displayed - min) / (max - min) : 0) + '%' } as CSSProperties}
    onPointerDown={event => {
      if (isDisabled || !event.isPrimary || event.button !== 0 || drag.current) return;
      event.preventDefault();
      input.current?.focus({ preventScroll: true });
      const session = interaction?.begin(label);
      drag.current = { pointer: event.pointerId, initial: value, last: mixed ? undefined : value, mixed, session };
      event.currentTarget.setPointerCapture(event.pointerId);
      move(event);
    }}
    onPointerMove={move}
    onPointerUp={event => {
      if (drag.current?.pointer !== event.pointerId) return;
      move(event);
      finish(true);
    }}
    onPointerCancel={event => { if (drag.current?.pointer === event.pointerId) finish(false); }}
    onLostPointerCapture={event => { if (drag.current?.pointer === event.pointerId) finish(false); }}
  >
    <div ref={track} className="material-slider-track" aria-hidden="true">
      <span className="material-slider-active" />
      <span className="material-slider-inactive" />
      <span className="material-slider-handle" />
      {unit && preview !== undefined && <span className="material-slider-value">{valueLabel}</span>}
    </div>
    <input ref={input} type="range" aria-label={label} min={min} max={max} step="any"
      aria-valuetext={isMixed ? 'Mixed values' : unit ? valueLabel : undefined}
      value={displayed} disabled={isDisabled}
      onBlur={() => finish(false)}
      onKeyDown={event => {
        event.stopPropagation();
        if (drag.current) {
          event.preventDefault();
          if (event.key === 'Escape') finish(false);
          return;
        }
        const direction = ['ArrowLeft', 'ArrowDown', 'PageDown'].includes(event.key) ? -1 :
          ['ArrowRight', 'ArrowUp', 'PageUp'].includes(event.key) ? 1 : 0;
        if (!direction && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        const increment = step * (event.shiftKey || event.key.startsWith('Page') ? 10 : event.altKey ? 0.1 : 1);
        const next = event.key === 'Home' ? min : event.key === 'End' ? max : clamp(displayed + direction * increment);
        if (next !== displayed || isMixed || (direction === 0 && next !== authored)) onChange(next);
      }}
      onChange={event => onChange(event.currentTarget.valueAsNumber)} />
  </div>;
}

export function PrecisionSlider({ sliderMax, snapTo, ...field }: ComponentProps<typeof NumberInput> & {
  min: number;
  sliderMax?: number;
  snapTo?: number;
}) {
  const max = sliderMax ?? field.max ?? field.min;
  return <NumberInput {...field} inlineSlider={
    <MaterialSlider snapTo={snapTo} label={field.label + ' slider'} value={field.value} unit={field.unit} mixed={field.mixed}
      min={field.min} max={max} step={field.step ?? 1} disabled={field.disabled || field.readOnly} onChange={field.onChange} />
  } />;
}
