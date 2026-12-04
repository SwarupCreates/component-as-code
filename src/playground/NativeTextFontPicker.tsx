import { useState } from 'react';
import { MaterialSelect } from '../components/MaterialSelect';
import { GOOGLE_FONTS, NATIVE_FONT_SCRIPTS, loadNativeGoogleFont, nativeFontAxis, nativeTextFontCss } from './googleFonts';
import type { NativeTextFont } from './types';
import { NumberInput } from '../components/PrecisionInput';

export function NativeTextFontPicker({ current, onChange }: {
  current?: NativeTextFont;
  onChange: (value?: NativeTextFont) => void;
}) {
  const [query, setQuery] = useState('');
  const [script, setScript] = useState('all');
  const [weight, setWeight] = useState(current?.weight ?? 400);
  const [style, setStyle] = useState<NativeTextFont['style']>(current?.style ?? 'normal');
  const q = query.trim().toLowerCase();
  const axis = current && nativeFontAxis(current.family);
  const matches = GOOGLE_FONTS.filter(item =>
    item.weights.includes(weight) && (style !== 'italic' || item.italic) && (script === 'all' || item.scripts.includes(script)) &&
    [item.name, ...item.scripts].some(term => term.toLowerCase().includes(q)),
  );
  function applyCurrent(nextWeight: number, nextStyle: NativeTextFont['style']) {
    const entry = current && GOOGLE_FONTS.find(item => item.name === current.family);
    if (entry && entry.weights.includes(nextWeight) && (nextStyle !== 'italic' || entry.italic)) {
      onChange({ ...current, family: entry.name, weight: nextWeight, style: nextStyle });
    }
  }

  return <div className="native-font-picker">
    <label>
      <span className="proto-row-label">{current?.family ?? 'System default'}</span>
      <input className="hex-input" type="search" aria-label="Search Google Fonts" placeholder="Search Google Fonts" value={query} onChange={e => setQuery(e.currentTarget.value)} />
    </label>
    <div className="proto-row">
      <span className="proto-row-label">Script</span>
      <MaterialSelect label="Font script" value={script}
        options={[{ value: 'all', label: 'All scripts' }, ...NATIVE_FONT_SCRIPTS.map(value => ({ value, label: value }))]}
        onChange={setScript} />
    </div>
    <div className="proto-row">
      <span className="proto-row-label">Weight</span>
      <MaterialSelect label="Font weight" value={String(weight)}
        options={[100, 200, 300, 400, 500, 600, 700, 800, 900].map(value => ({ value: String(value), label: String(value) }))}
        onChange={next => { setWeight(Number(next)); applyCurrent(Number(next), style); }} />
    </div>
    <div className="proto-row">
      <span className="proto-row-label">Style</span>
      <MaterialSelect label="Font style" value={style} options={[{ value: 'normal', label: 'Normal' }, { value: 'italic', label: 'Italic' }]}
        onChange={next => { const value = next === 'italic' ? 'italic' : 'normal'; setStyle(value); applyCurrent(weight, value); }} />
    </div>
    {current && axis && <NumberInput label={axis.name} value={current.axes?.[axis.tag] ?? axis.initial}
      min={axis.min} max={axis.max} step={1} unit={axis.tag === 'wdth' ? '%' : undefined}
      precision={{ icon: 'progress', description: axis.name, decimals: 0 }} showLabel labelPosition="inline"
      overridden={current.axes?.[axis.tag] !== undefined} onReset={() => onChange({ ...current, axes: undefined })}
      onChange={value => onChange({ ...current, axes: { [axis.tag]: value } })} />}
    <div className="native-font-picker-menu" role="group" aria-label="Available fonts">
      {!q && <button type="button" className="tool-chip native-font-picker-option" aria-pressed={!current} onClick={() => onChange(undefined)}>System font</button>}
      {matches.map(item => {
        const font: NativeTextFont = { family: item.name, style, weight };
        const selected = current?.family === item.name && current.weight === weight && current.style === style;
        return <button key={item.name} type="button" className="tool-chip native-font-picker-option"
          style={nativeTextFontCss(font)} aria-pressed={selected}
          onPointerEnter={() => loadNativeGoogleFont(font)} onFocus={() => loadNativeGoogleFont(font)}
          onClick={() => onChange(current?.family === font.family ? { ...current, ...font } : font)}>{item.name}</button>;
      })}
      {matches.length === 0 && <span role="status">No matching fonts</span>}
    </div>
  </div>;
}
