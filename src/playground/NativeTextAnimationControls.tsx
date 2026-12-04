import { MaterialSelect } from '../components/MaterialSelect';
import { NumberInput } from '../components/PrecisionInput';
import { normalizeNativeTextAnimation, requiresWholeWords } from './nativeTextAnimation';
import type { NativeTextAnimation } from './types';

export function NativeTextAnimationControls({ text, value, onChange }: {
  text: string; value?: NativeTextAnimation; onChange: (next: NativeTextAnimation) => void;
}) {
  const a = normalizeNativeTextAnimation(value);
  return <div className="native-font-picker">
    <div className="proto-row"><span className="proto-row-label">Text animation</span>
      <MaterialSelect label="Text animation" value={a.effect}
        options={[{value:'none',label:'None'},{value:'stagger',label:'Stagger fade'},{value:'typewriter',label:'Typewriter'},{value:'scramble',label:'Scramble'}]}
        onChange={effect => onChange(normalizeNativeTextAnimation({ ...a, effect }))} />
    </div>
    {a.effect !== 'none' && <>
      <div className="proto-row"><span className="proto-row-label">Unit</span>
        <MaterialSelect label="Text animation unit" value={a.unit}
          options={[{value:'character',label:'Character'},{value:'word',label:'Word'},{value:'line',label:'Line'}]}
          onChange={unit => onChange(normalizeNativeTextAnimation({ ...a, unit }))} />
      </div>
      <NumberInput label="Text animation stagger" value={a.delay} min={0} max={500} step={5} unit="ms"
        precision={{ icon:'progress', description:'Delay between text units', decimals:0 }}
        showLabel labelPosition="inline" onChange={delay => onChange({ ...a, delay })} />
      {a.unit === 'character' && requiresWholeWords(text) && <p className="coord-hint">Words stay intact to preserve letter shaping.</p>}
    </>}
  </div>;
}
