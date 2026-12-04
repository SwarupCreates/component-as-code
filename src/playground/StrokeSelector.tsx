import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import type { StrokeLinecap, StrokeLinejoin, StrokePattern } from './types';

type StrokeOptions = { style: StrokePattern; cap: StrokeLinecap; join: StrokeLinejoin };
const values: { [K in keyof StrokeOptions]: readonly StrokeOptions[K][] } = {
  style: ['solid', 'dashed', 'dotted'],
  cap: ['butt', 'round', 'square'],
  join: ['miter', 'round', 'bevel'],
};

function StrokeSpecimen({ kind, value }: { kind: keyof StrokeOptions; value: StrokeOptions[keyof StrokeOptions] }) {
  return <svg viewBox="0 0 28 17" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" strokeWidth={3.5}>
    {kind === 'style' && <path d="M3 8.5H25"
      strokeLinecap={value === 'dotted' ? 'round' : 'butt'}
      strokeDasharray={value === 'dashed' ? '5 3.5' : value === 'dotted' ? '0.01 6' : undefined} />}
    {kind === 'cap' && <>
      <path d="M7 1.5V15.5M21 1.5V15.5" strokeWidth={0.9} opacity={0.5} />
      <path d="M7 8.5H21" strokeLinecap={value as StrokeLinecap} strokeWidth={5} />
    </>}
    {kind === 'join' && <path d="M4 14L14 5L24 14" strokeLinejoin={value as StrokeLinejoin} />}
  </svg>;
}

export function StrokeSelector<K extends keyof StrokeOptions>({ kind, value, onChange, disabled = false }: {
  kind: K;
  value: StrokeOptions[K];
  onChange: (value: StrokeOptions[K]) => void;
  disabled?: boolean;
}) {
  const label = kind[0].toUpperCase() + kind.slice(1);
  return <div className="proto-row stroke-selector">
    <span className="proto-row-label">{label}</span>
    <AnimatedSegmentedControl ariaLabel={'Stroke ' + kind} value={value} onChange={onChange}
      tone="primary-container" arrowNavigation options={values[kind].map(option => {
        const name = option[0].toUpperCase() + option.slice(1);
        return {
          value: option,
          ariaLabel: name,
          title: disabled && option === 'round' ? 'Dotted strokes use round caps' : name,
          disabled,
          label: <StrokeSpecimen kind={kind} value={option} />,
        };
      })} />
  </div>;
}
