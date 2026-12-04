import { MaterialSelect } from '../components/MaterialSelect';
import { NumberInput } from '../components/PrecisionInput';
import { DEFAULT_NATIVE_TYPOGRAPHY, normalizeNativeTypography } from './nativeTextModel';
import type { NativeTextTypography } from './types';

export function NativeTypographyControls({ value, onChange }: {
  value?: NativeTextTypography;
  onChange: (next: NativeTextTypography) => void;
}) {
  const t = normalizeNativeTypography(value);
  const fields = [
    { key: 'size', name: 'Font size', min: 4, max: 384, step: 1, decimals: 1, unit: 'px' },
    { key: 'lineHeight', name: 'Line height', min: 0.7, max: 4, step: 0.05, decimals: 2, unit: '×' },
    { key: 'letterSpacing', name: 'Letter spacing', min: -24, max: 80, step: 0.1, decimals: 2, unit: 'px' },
  ] as const;
  return <div className="native-font-picker">
    {fields.map(({key,name,min,max,step,decimals,unit}) => <NumberInput key={key} label={name}
      value={t[key]} min={min} max={max} step={step} unit={unit}
      precision={{ icon: key === 'letterSpacing' ? 'distributeX' : 'progress', description: name, decimals }}
      showLabel labelPosition="inline" overridden={t[key] !== DEFAULT_NATIVE_TYPOGRAPHY[key]}
      onReset={() => onChange({ ...t, [key]: DEFAULT_NATIVE_TYPOGRAPHY[key] })}
      onChange={n => onChange({ ...t, [key]: n })} />)}
    <div className="proto-row"><span className="proto-row-label">Align</span>
      <MaterialSelect label="Text alignment" value={t.align}
        options={[{value:'start',label:'Start'},{value:'center',label:'Center'},{value:'end',label:'End'}]}
        onChange={align => onChange({ ...t, align: align === 'center' ? 'center' : align === 'end' ? 'end' : 'start' })} />
    </div>
    <div className="proto-row"><span className="proto-row-label">Wrap</span>
      <MaterialSelect label="Text wrapping" value={t.wrap ? 'wrap' : 'no-wrap'}
        options={[{value:'wrap',label:'Wrap'},{value:'no-wrap',label:'No wrap'}]}
        onChange={next => onChange({ ...t, wrap: next === 'wrap' })} />
    </div>
  </div>;
}
