import { useCallback, useId, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { Icon } from '../components/Icon';
import { MaterialSelect } from '../components/MaterialSelect';
import { NumberInput } from '../components/PrecisionInput';
import { nativeFontFamily, nativeFontAxes } from './googleFonts';
import { NativeTextFontPicker } from './NativeTextFontPicker';
import { DEFAULT_NATIVE_TYPOGRAPHY, normalizeNativeTypography } from './nativeTextModel';
import { TypographyPopover } from './TypographyPopover';
import type { NativeTextFont, NativeTextTypography } from './types';

const weightNames: Record<number, string> = {
  100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular', 500: 'Medium',
  600: 'Semi Bold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black',
};
const size = { key: 'size', name: 'Font size', min: 4, max: 384, step: 1, decimals: 1, unit: 'px', icon: 'design' } as const;
const lineHeight = { key: 'lineHeight', name: 'Line height', min: 0.7, max: 4, step: 0.05, decimals: 2, unit: '×', icon: 'distributeY' } as const;
const tracking = { key: 'letterSpacing', name: 'Letter spacing', min: -24, max: 80, step: 0.1, decimals: 2, unit: 'px', icon: 'distributeX' } as const;
const alignOptions = [
  { value: 'start', ariaLabel: 'Align start', title: 'Align start', label: <Icon name="alignLeft" size={17} /> },
  { value: 'center', ariaLabel: 'Align center', title: 'Align center', label: <Icon name="alignCenterX" size={17} /> },
  { value: 'end', ariaLabel: 'Align end', title: 'Align end', label: <Icon name="alignRight" size={17} /> },
] as const;

export function NativeTypographyControls({ value, font, onChange, onFontChange, onEdit }: {
  value?: NativeTextTypography;
  font?: NativeTextFont;
  onChange: (next: NativeTextTypography) => void;
  onFontChange: (next?: NativeTextFont) => void;
  onEdit: () => void;
}) {
  const t = normalizeNativeTypography(value);
  const popupId = useId();
  const familyPopup = popupId + '-family';
  const settingsPopup = popupId + '-settings';
  const activeAnchor = useRef<HTMLButtonElement | null>(null);
  const [panel, setPanel] = useState<'family' | 'settings' | null>(null);
  const close = useCallback((restoreFocus: boolean) => {
    setPanel(null);
    if (restoreFocus) activeAnchor.current?.focus({ preventScroll: true });
  }, []);
  const family = nativeFontFamily(font);
  const axes = nativeFontAxes(font);
  const variantOptions = family ? family.variants.map(({ style, weight }) => {
    const name = weightNames[weight] ?? String(weight);
    return { value: style + ':' + weight, label: style === 'normal' ? name : weight === 400 ? 'Italic' : name + ' Italic' };
  }) : [{ value: 'normal:400', label: 'Regular' }];
  const variant = font ? font.style + ':' + font.weight : 'normal:400';

  function toggle(next: 'family' | 'settings', anchor: HTMLButtonElement) {
    activeAnchor.current = anchor;
    setPanel(previous => previous === next ? null : next);
  }
  function metric(field: typeof size | typeof lineHeight | typeof tracking) {
    const { key, name, min, max, step, decimals, unit, icon } = field;
    return <NumberInput label={name} value={t[key]} min={min} max={max} step={step} unit={unit}
      precision={{ icon, description: name, decimals }} overridden={t[key] !== DEFAULT_NATIVE_TYPOGRAPHY[key]}
      onReset={() => onChange({ ...t, [key]: DEFAULT_NATIVE_TYPOGRAPHY[key] })}
      onChange={n => onChange({ ...t, [key]: n })} />;
  }
  const anchor = activeAnchor.current;

  return <>
    <div className="typography-controls" aria-label="Typography">
      <div className="prop-group-head">
        <h5>Typography</h5>
        <div className="typography-actions">
          <button type="button" className="layer-mini-btn" aria-label="Edit text" title="Edit text" onClick={onEdit}>
            <Icon name="edit" size={16} />
          </button>
          <button type="button" className="layer-mini-btn" aria-label="Type settings" title="Type settings"
            aria-haspopup="dialog" aria-expanded={panel === 'settings'} aria-controls={panel === 'settings' ? settingsPopup : undefined}
            onClick={event => toggle('settings', event.currentTarget)}>
            <Icon name="design" size={17} />
          </button>
        </div>
      </div>
      <button type="button" className="material-select typography-family" aria-label="Font family"
        aria-description={font?.family ?? 'System default'}
        aria-haspopup="dialog" aria-expanded={panel === 'family'} aria-controls={panel === 'family' ? familyPopup : undefined}
        onClick={event => toggle('family', event.currentTarget)}>
        <span className="material-select-value" title={font?.family}>{font?.family ?? 'System default'}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      <div className="typography-pair typography-variant">
        <MaterialSelect label="Font variant" value={variant} options={variantOptions} disabled={!family}
          onChange={next => {
            if (!font) return;
            const [style, weight] = next.split(':');
            onFontChange({ ...font, style: style === 'italic' ? 'italic' : 'normal', weight: Number(weight) });
          }} />
        {metric(size)}
      </div>
      <div className="typography-pair">{metric(lineHeight)}{metric(tracking)}</div>
      <div className="typography-alignment">
        <AnimatedSegmentedControl ariaLabel="Text alignment" tone="primary-container" arrowNavigation
          value={t.align} options={alignOptions} onChange={align => onChange({ ...t, align })} />
      </div>
      <div className="typography-wrap">
        <span className="proto-row-label">Wrapping</span>
        <AnimatedSegmentedControl ariaLabel="Text wrapping" tone="primary-container" arrowNavigation
          value={t.wrap ? 'wrap' : 'no-wrap'} options={[{ value: 'wrap', label: 'Wrap' }, { value: 'no-wrap', label: 'No wrap' }]}
          onChange={next => onChange({ ...t, wrap: next === 'wrap' })} />
      </div>
    </div>
    <TypographyPopover id={panel === 'family' ? familyPopup : settingsPopup} onDismiss={close} content={panel && anchor ? {
      anchor, label: panel === 'family' ? 'Choose a font' : 'Type settings',
      children: panel === 'family'
        ? <NativeTextFontPicker current={font} onChange={next => { onFontChange(next); close(true); }} />
        : <>
          <h3 className="typography-popup-title">Type settings</h3>
          {font && axes.length ? axes.map(axis => <NumberInput key={axis.tag} label={axis.name} value={font.axes?.[axis.tag] ?? axis.initial}
            min={axis.min} max={axis.max} step={1} unit={axis.tag === 'wdth' ? '%' : undefined}
            precision={{ icon: 'progress', description: axis.name, decimals: 0 }} showLabel labelPosition="inline"
            overridden={font.axes?.[axis.tag] !== undefined} onReset={() => onFontChange({ ...font, axes: Object.fromEntries(Object.entries(font.axes ?? {}).filter(([tag]) => tag !== axis.tag)) })}
            onChange={value => onFontChange({ ...font, axes: { ...font.axes, [axis.tag]: value } })} />)
            : <p className="coord-hint">No adjustable font axes for this family.</p>}
        </>,
    } : null} />
  </>;
}
