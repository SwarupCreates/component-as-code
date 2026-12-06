import { useCallback, useId, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from '../components/AnimatedSegmentedControl';
import { Icon } from '../components/Icon';
import { MaterialSelect } from '../components/MaterialSelect';
import { MaterialSlider } from '../components/MaterialSlider';
import { NumberInput } from '../components/PrecisionInput';
import { authoredFontCss, useAuthoredFontFace } from './authoredFontFace';
import { nativeFontFamily, nativeFontAxes, nativeFontInstanceIndex } from './googleFonts';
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

function VariableFontSettings({ font, onChange }: {
  font: NativeTextFont;
  onChange: (font: NativeTextFont) => void;
}) {
  const { face, pending, retryFace, canRetry } = useAuthoredFontFace(font);
  const sample = face?.source === 'variable' ? 'Hxbd 8 gypQ' : font.family;
  const status = pending ? 'Checking variable font' : face?.source === 'bundled'
    ? 'Verified Latin fallback · 2 axes' : face ? 'Verified variable font' : 'Variable font unavailable · saved values kept';
  const family = nativeFontFamily(font);
  const instances = face?.instances ?? [];
  const editAxis = (tag: string, value: number) => {
    const byTag = new Map([...(family?.axes ?? []), ...(face?.axes ?? [])].map(axis => [axis.tag, axis]));
    const metadata = family && { ...family, axes: [...byTag.values()] };
    onChange({ ...font, metadata, axes: { ...font.axes, [tag]: value } });
  };
  return <>
    <div className="typography-axis-specimen" style={authoredFontCss(font, sample, face)}>{sample}</div>
    <p className="coord-hint" role="status">{status}</p>
    {canRetry && !pending && face?.source !== 'variable' &&
      <button type="button" className="tool-chip" onClick={retryFace}>Retry variable font</button>}
    {([false, true] as const).map(hidden => {
      const controls = nativeFontAxes(font, face?.axes ?? [], true).filter(axis => Boolean(axis.hidden) === hidden).map(axis => {
        const fixed = (value: number) => Number(value.toFixed(axis.decimals));
        const step = Math.min(axis.max - axis.min, 10 ** -axis.decimals);
        const scrubStep = Math.max(step, fixed((axis.max - axis.min) / 250));
        const update = (value: number) => editAxis(axis.tag, value);
        const reset = () => onChange({ ...font, axes: Object.fromEntries(Object.entries(font.axes ?? {}).filter(([tag]) => tag !== axis.tag)) });
        const markers = new Map<number, string[]>();
        for (const instance of instances) {
          if (instance.style !== font.style) continue;
          const coordinate = instance.axes[axis.tag];
          if (coordinate === undefined) continue;
          markers.set(coordinate, [...(markers.get(coordinate) ?? []), instance.name]);
        }
        return <div className="typography-axis" data-axis={axis.tag} key={axis.tag}>
          <NumberInput label={axis.name} value={axis.displayed} min={axis.min} max={axis.max} step={step}
            unit={axis.tag === 'wdth' ? '%' : undefined} showLabel labelPosition="inline"
            precision={{ icon: 'progress', description: axis.name, decimals: axis.decimals, scrubStep }}
            overridden={font.axes?.[axis.tag] !== undefined} onChange={update} onReset={reset} />
          <div className="typography-axis-track">
            <MaterialSlider label={axis.name + ' slider'} value={axis.displayed} min={axis.min} max={axis.max} step={step} onChange={update} />
            {markers.size > 0 && <div className="typography-axis-markers" aria-hidden="true">
              {[...markers].map(([coordinate, names]) => <span key={coordinate} title={names.join(', ')}
                style={{ insetInlineStart: 100 * (coordinate - axis.min) / (axis.max - axis.min) + '%' }} />)}
            </div>}
          </div>
        </div>;
      });
      if (!hidden) return controls;
      return controls.length ? <details key="parametric">
        <summary>Parametric axes</summary>
        {controls}
      </details> : null;
    })}
  </>;
}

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
  const settingsAnchor = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<'family' | 'settings' | null>(null);
  const [settingsTab, setSettingsTab] = useState<'basics' | 'variable'>('basics');
  const close = useCallback((restoreFocus: boolean) => {
    setPanel(null);
    if (restoreFocus) activeAnchor.current?.focus({ preventScroll: true });
  }, []);
  const { face } = useAuthoredFontFace(font);
  const catalog = nativeFontFamily(font);
  const family = catalog && face ? { ...catalog, axes: face.axes, instances: face.instances } : catalog;
  const axes = nativeFontAxes(font, family?.axes, true);
  const instances = family?.instances ?? [];
  const variantOptions = family ? family.variants.filter(variant => !instances.some(instance =>
    instance.weight === variant.weight && instance.style === variant.style &&
    family.axes.every(axis => axis.tag === 'wght' || axis.tag === 'ital' || axis.initial === instance.axes[axis.tag])
  )).map(({ style, weight }) => {
    const name = weightNames[weight] ?? String(weight);
    return { value: style + ':' + weight, label: style === 'normal' ? name : weight === 400 ? 'Italic' : name + ' Italic' };
  }) : [{ value: 'normal:400', label: 'Regular' }];
  const matched = font ? nativeFontInstanceIndex(font, family) : -1;
  const custom = axes.some(axis => font?.axes?.[axis.tag] !== undefined &&
    axis.displayed !== (axis.tag === 'wght' ? font?.weight : axis.initial));
  const variant = matched >= 0 ? 'instance:' + matched : custom ? 'custom' : font ? font.style + ':' + font.weight : 'normal:400';
  variantOptions.push(...instances.map(({ name }, index) => ({ value: 'instance:' + index, label: name })));
  if (custom && matched < 0) variantOptions.unshift({ value: 'custom', label: 'Custom' });
  if (axes.length) variantOptions.push({ value: 'axes', label: 'Variable font axes' });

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
          <button ref={settingsAnchor} type="button" className="layer-mini-btn" aria-label="Type settings" title="Type settings"
            aria-haspopup="dialog" aria-expanded={panel === 'settings'} aria-controls={panel === 'settings' ? settingsPopup : undefined}
            onClick={event => {
              setSettingsTab(axes.length ? 'variable' : 'basics');
              toggle('settings', event.currentTarget);
            }}>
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
            if (next === 'axes') {
              activeAnchor.current = (document.activeElement instanceof HTMLButtonElement ? document.activeElement : settingsAnchor.current);
              setSettingsTab('variable');
              setPanel('settings');
              return;
            }
            if (next === 'custom') return;
            const [style, weight] = next.split(':');
            if (style === 'instance') {
              const instance = instances[Number(weight)];
              if (instance && family) {
                const byTag = new Map([...(catalog?.axes ?? []), ...family.axes].map(axis => [axis.tag, axis]));
                onFontChange({ ...font, metadata: { ...family, axes: [...byTag.values()] },
                  style: instance.style, weight: instance.weight, axes: instance.axes });
              }
              return;
            }
            onFontChange({ ...font, style: style === 'italic' ? 'italic' : 'normal', weight: Number(weight), axes: undefined });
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
        ? <NativeTextFontPicker current={font} onClose={() => close(true)} onChange={next => { onFontChange(next); close(true); }} />
        : <>
          <div className="prop-group-head">
            <h3 className="typography-popup-title">Type settings</h3>
            <button type="button" className="layer-mini-btn" aria-label="Close type settings" title="Close type settings"
              onClick={() => close(true)}><Icon name="close" size={16} /></button>
          </div>
          {axes.length > 0 && <AnimatedSegmentedControl ariaLabel="Type settings section" tone="primary-container" arrowNavigation
            value={settingsTab} options={[{ value: 'basics', label: 'Basics' }, { value: 'variable', label: 'Variable' }]}
            onChange={setSettingsTab} />}
          {settingsTab === 'variable' && font && axes.length > 0
            ? <VariableFontSettings key={font.family} font={font} onChange={onFontChange} />
            : <div className="typography-pair">{metric(lineHeight)}{metric(tracking)}</div>}
        </>,
    } : null} />
  </>;
}
