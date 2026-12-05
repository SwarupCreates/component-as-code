import { useContext, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { PrecisionScrubContext } from './PrecisionInput';

export function MaterialSlider({ label, value, min, max, step, disabled, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const interaction = useContext(PrecisionScrubContext);
  const [preview, setPreview] = useState<number>();
  const drag = useRef<{
    pointer: number;
    initial: number;
    last: number;
    session: ReturnType<NonNullable<typeof interaction>['begin']>;
  }>(undefined);

  const finish = (commit: boolean) => {
    const current = drag.current;
    if (!current) return;
    drag.current = undefined;
    setPreview(undefined);
    if (current.session) current.session.finish(commit);
    else if (commit && current.initial !== current.last) onChange(current.last);
  };
  useLayoutEffect(() => {
    const cancel = () => finish(false);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [interaction?.scope, disabled]);

  function move(event: PointerEvent<HTMLInputElement>) {
    const current = drag.current;
    if (current?.pointer !== event.pointerId) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.clientX - left - 2) / Math.max(1, width - 4)));
    const stepped = min + Math.round(fraction * (max - min) / step) * step;
    const next = Math.min(max, Math.max(min, Number(stepped.toFixed(10))));
    if (current.last === next) return;
    current.last = next;
    if (current.session) current.session.preview(() => onChange(next));
    else setPreview(next);
  }

  const displayed = preview ?? value;
  return <div className="material-slider" style={{
    '--slider-position': 100 * (displayed - min) / (max - min) + '%',
  } as CSSProperties}>
    <div className="material-slider-track" aria-hidden="true">
      <span className="material-slider-active" />
      <span className="material-slider-inactive" />
      <span className="material-slider-handle" />
    </div>
    <input type="range" aria-label={label} min={min} max={max} step={step}
      value={displayed} disabled={disabled}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        const session = interaction?.begin(label);
        drag.current = { pointer: event.pointerId, initial: value, last: value, session };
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
      onBlur={() => finish(false)}
      onKeyDown={event => {
        event.stopPropagation();
        if (drag.current) {
          event.preventDefault();
          if (event.key === 'Escape') finish(false);
        }
      }}
      onChange={event => onChange(event.currentTarget.valueAsNumber)} />
  </div>;
}
