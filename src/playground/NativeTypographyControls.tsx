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
import { useLocalFontAssets } from './useLocalFontAssets';
import type { NativeTextRangeInspector } from './nativeTextRuns';

const weightNames: Record<number, string> = {
  100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular', 500: 'Medium',
  600: 'Semi Bold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black',
};
const size = { key: 'size', name: 'Font size', min: 4, max: 384, step: 1, decimals: 1, unit: 'px', icon: 'design' } as const;
const lineHeight = { key: 'lineHeight', name: 'Line height', min: 1, max: 400, step: 1, decimals: 2, unit: '%', icon: 'distributeY' } as const;
const tracking = { key: 'letterSpacing', name: 'Letter spacing', min: -24, max: 80, step: 0.1, decimals: 2, unit: 'px', icon: 'distributeX' } as const;
const alignOptions = [
  { value: 'left', ariaLabel: 'Align left', title: 'Align left', label: <Icon name="formatAlignLeft" size={17} /> },
  { value: 'center', ariaLabel: 'Align center', title: 'Align center', label: <Icon name="formatAlignCenter" size={17} /> },
  { value: 'right', ariaLabel: 'Align right', title: 'Align right', label: <Icon name="formatAlignRight" size={17} /> },
] as const;
const verticalOptions = [
  { value: 'top', ariaLabel: 'Align top', title: 'Align top', label: <Icon name="alignTop" size={17} /> },
  { value: 'middle', ariaLabel: 'Align middle', title: 'Align middle', label: <Icon name="alignCenterY" size={17} /> },
  { value: 'bottom', ariaLabel: 'Align bottom', title: 'Align bottom', label: <Icon name="alignBottom" size={17} /> },
] as const;
const lineHeightUnits = [
  { value: 'auto', label: 'Auto' }, { value: 'px', label: 'Pixels' }, { value: 'percent', label: 'Percent' },
] as const;
const trackingUnits = [{ value: 'px', label: 'Pixels' }, { value: 'percent', label: 'Percent' }] as const;

function VariableFontSettings({ font, onChange, range }: {
  font: NativeTextFont;
  onChange: (font: NativeTextFont) => void;
  range?: NativeTextRangeInspector;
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
    if (range) range.onAxisChange(tag, value, { ...font, metadata });
    else onChange({ ...font, metadata, axes: { ...font.axes, [tag]: value } });
  };
  return <>
    <div className="typography-axis-specimen" style={authoredFontCss(font, sample, face)}>{sample}</div>
    <p className="coord-hint" role="status">{status}</p>
    {canRetry && !pending && face?.source !== 'variable' && face?.source !== 'local' &&
      <button type="button" className="tool-chip" onClick={retryFace}>Retry variable font</button>}
    {([false, true] as const).map(hidden => {
      const controls = nativeFontAxes(font, face?.axes ?? [], true).filter(axis => Boolean(axis.hidden) === hidden).map(axis => {
        const fixed = (value: number) => Number(value.toFixed(axis.decimals));
        const step = Math.min(axis.max - axis.min, 10 ** -axis.decimals);
        const scrubStep = Math.max(step, fixed((axis.max - axis.min) / 250));
        const update = (value: number) => editAxis(axis.tag, value);
        const reset = () => range ? range.onAxisChange(axis.tag, undefined, font)
          : onChange({ ...font, axes: Object.fromEntries(Object.entries(font.axes ?? {}).filter(([tag]) => tag !== axis.tag)) });
        const mixed = range?.axisValues.some(candidate => (candidate?.axes?.[axis.tag] ??
          (axis.tag === 'wght' ? candidate?.weight : undefined) ?? axis.initial) !== axis.displayed);
        const markers = new Map<number, string[]>();
        for (const instance of instances) {
          if (instance.style !== font.style) continue;
          const coordinate = instance.axes[axis.tag];
          if (coordinate === undefined) continue;
          markers.set(coordinate, [...(markers.get(coordinate) ?? []), instance.name]);
        }
        return <div className="typography-axis" data-axis={axis.tag} key={axis.tag}>
          <NumberInput label={axis.name} value={axis.displayed} min={axis.min} max={axis.max} step={step}
            mixed={mixed} placeholder={mixed ? 'Mixed' : undefined}
            unit={axis.tag === 'wdth' ? '%' : undefined} showLabel labelPosition="inline"
            precision={{ icon: 'progress', description: axis.name, decimals: axis.decimals, scrubStep }}
            overridden={range?.overriddenAxes ? range.overriddenAxes[axis.tag] !== undefined
              : font.axes?.[axis.tag] !== undefined || Boolean(range?.axisValues.some(candidate => candidate?.axes?.[axis.tag] !== undefined))}
            onChange={update} onReset={reset} />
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

export function NativeTypographyControls({ value, font: layerFont, onChange, onFontChange: changeLayerFont, onEdit, range,
  inherited, overrides, onResetFont }: {
  value?: NativeTextTypography;
  font?: NativeTextFont;
  onChange: (next: NativeTextTypography) => void;
  onFontChange: (next?: NativeTextFont) => void;
  onEdit: () => void;
  range?: NativeTextRangeInspector;
  inherited?: NativeTextTypography;
  overrides?: Partial<NativeTextTypography>;
  onResetFont?: () => void;
}) {
  const t = normalizeNativeTypography(value);
  const resetTypography = overrides ? normalizeNativeTypography(inherited) : DEFAULT_NATIVE_TYPOGRAPHY;
  const font = range ? range.mixedFamily ? undefined : range.style.font : layerFont;
  const onFontChange = range ? (next?: NativeTextFont) => range.onChange({ font: next }) : changeLayerFont;
  const sizing = t.sizing ?? 'fixed';
  const popupId = useId();
  const familyPopup = popupId + '-family';
  const settingsPopup = popupId + '-settings';
  const activeAnchor = useRef<HTMLButtonElement | null>(null);
  const settingsAnchor = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<'family' | 'settings' | null>(null);
  const [settingsTab, setSettingsTab] = useState<'basics' | 'variable' | 'details'>('basics');
  const close = useCallback((restoreFocus: boolean) => {
    setPanel(null);
    if (restoreFocus) activeAnchor.current?.focus({ preventScroll: true });
  }, []);
  const { face, missing } = useAuthoredFontFace(font);
  const { assets } = useLocalFontAssets(Boolean(font?.localAsset));
  const siblings = font?.localAsset ? assets?.filter(asset => asset.id !== font.localAsset?.id && !asset.hidden &&
    asset.font.family === font.family) ?? [] : [];
  const catalog = nativeFontFamily(font);
  const family = catalog && face ? { ...catalog, axes: face.axes, instances: face.instances } : catalog;
  const axes = range?.mixedFace ? [] : nativeFontAxes(font, family?.axes, true);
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
  variantOptions.push(...siblings.map(asset => ({
    value: 'local:' + asset.id, label: [asset.subfamily || String(asset.font.weight), asset.fileName].join(' · '),
  })));
  if (custom && matched < 0) variantOptions.unshift({ value: 'custom', label: 'Custom' });
  if (axes.length) variantOptions.push({ value: 'axes', label: 'Variable font axes' });
  if (range?.mixed.font) variantOptions.unshift({ value: 'mixed', label: 'Mixed' });

  function toggle(next: 'family' | 'settings', anchor: HTMLButtonElement) {
    activeAnchor.current = anchor;
    setPanel(previous => previous === next ? null : next);
  }
  function metric(field: typeof size | typeof lineHeight | typeof tracking) {
    const { key, name, min, max, step, decimals, unit, icon } = field;
    const isLine = key === 'lineHeight';
    const isTracking = key === 'letterSpacing';
    const automatic = isLine && t.lineHeightUnit === 'auto';
    const linePixels = isLine && t.lineHeightUnit === 'px';
    const scoped = range && !isLine ? (isTracking ? 'tracking' : 'size') : undefined;
    const trackingUnit = range?.style.tracking?.unit ?? t.letterSpacingUnit ?? 'px';
    const trackingPercent = isTracking && trackingUnit === 'percent';
    const displayed = isLine && (!t.lineHeightUnit || automatic) ? t.lineHeight * 100
      : scoped === 'tracking' ? range?.style.tracking?.value ?? t.letterSpacing
      : scoped === 'size' ? range?.style.size ?? t.size : t[key];
    const mixed = scoped && range?.mixed[scoped];
    return <NumberInput label={name} value={displayed}
      min={trackingPercent ? -100 : min} max={linePixels ? 1536 : trackingPercent ? 400 : max}
      step={step} unit={automatic ? undefined : linePixels ? 'px' : trackingPercent ? '%' : unit}
      mixed={automatic || mixed} placeholder={automatic ? 'Auto' : mixed ? 'Mixed' : undefined}
      precision={{ icon, description: name, decimals }}
      overridden={scoped ? range?.overridden[scoped] : overrides
        ? key in overrides || isLine && 'lineHeightUnit' in overrides || isTracking && 'letterSpacingUnit' in overrides
        : t[key] !== DEFAULT_NATIVE_TYPOGRAPHY[key] || isLine && !!t.lineHeightUnit || trackingPercent}
      onReset={() => scoped ? range?.onChange({ [scoped]: undefined }) : onChange({ ...t, [key]: resetTypography[key],
        lineHeightUnit: isLine ? resetTypography.lineHeightUnit : t.lineHeightUnit,
        letterSpacingUnit: isTracking ? resetTypography.letterSpacingUnit : t.letterSpacingUnit })}
      onChange={n => scoped ? range?.onChange(scoped === 'size' ? { size: n } : { tracking: { unit: trackingUnit, value: n } }) : onChange({ ...t, [key]: n,
        lineHeightUnit: isLine ? linePixels ? 'px' : 'percent' : t.lineHeightUnit })} />;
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
          {range?.overridden.font && <button type="button" className="layer-mini-btn" aria-label="Reset selected font"
            title="Reset selected font" onClick={() => range.onChange({ font: undefined })}><Icon name="reset" size={16} /></button>}
          {!range && onResetFont && <button type="button" className="layer-mini-btn" aria-label="Reset state font"
            title="Reset state font" onClick={onResetFont}><Icon name="reset" size={16} /></button>}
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
        aria-description={range?.mixedFamily ? 'Mixed' : font?.family ?? 'System default'}
        aria-haspopup="dialog" aria-expanded={panel === 'family'} aria-controls={panel === 'family' ? familyPopup : undefined}
        onClick={event => toggle('family', event.currentTarget)}>
        <span className="material-select-value" title={font?.family}>{range?.mixedFamily ? 'Mixed' : font?.family ?? 'System default'}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      {missing && <p className="coord-hint" role="status">Local font missing. Open Fonts to re-import the original file.</p>}
      <div className="typography-pair typography-variant">
        <MaterialSelect label="Font variant" value={range?.mixed.font ? 'mixed' : variant} options={variantOptions} disabled={!family}
          onChange={next => {
            if (!font) return;
            if (next === 'axes') {
              activeAnchor.current = (document.activeElement instanceof HTMLButtonElement ? document.activeElement : settingsAnchor.current);
              setSettingsTab('variable');
              setPanel('settings');
              return;
            }
            if (next === 'custom' || next === 'mixed') return;
            const [style, weight] = next.split(':');
            if (style === 'local') {
              const asset = siblings.find(candidate => candidate.id === weight);
              if (asset) onFontChange(asset.font);
              return;
            }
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
          value={t.align === 'start' ? 'left' : t.align === 'end' ? 'right' : t.align}
          options={[...alignOptions, { value: 'justify', ariaLabel: 'Justify', title: 'Justify',
            label: <Icon name="formatAlignJustify" size={17} />,
            disabled: sizing === 'auto-width' || sizing === 'fixed' && !t.wrap }]}
          onChange={align => onChange({ ...t, align })} />
        {sizing === 'fixed' && <AnimatedSegmentedControl ariaLabel="Vertical text alignment" tone="primary-container" arrowNavigation
          value={t.verticalAlign ?? 'top'} options={verticalOptions}
          onChange={verticalAlign => onChange({ ...t, verticalAlign: verticalAlign === 'top' ? undefined : verticalAlign })} />}
      </div>
      <div className="typography-wrap">
        <span className="proto-row-label">Text frame</span>
        <AnimatedSegmentedControl ariaLabel="Text frame sizing" tone="primary-container" arrowNavigation
          value={sizing} options={[
            { value: 'auto-width', ariaLabel: 'Auto width', title: 'Auto width', label: <Icon name="distributeX" size={17} /> },
            { value: 'auto-height', ariaLabel: 'Auto height', title: 'Auto height', label: <Icon name="distributeY" size={17} /> },
            { value: 'fixed', ariaLabel: 'Fixed size', title: 'Fixed size', label: <Icon name="square" size={17} /> },
          ]} onChange={next => { if (next !== sizing) onChange({ ...t, sizing: next }); }} />
      </div>
      {sizing === 'fixed' && <div className="typography-wrap">
        <span className="proto-row-label">Wrapping</span>
        <AnimatedSegmentedControl ariaLabel="Text wrapping" tone="primary-container" arrowNavigation
          value={t.wrap ? 'wrap' : 'no-wrap'} options={[{ value: 'wrap', label: 'Wrap' }, { value: 'no-wrap', label: 'No wrap' }]}
          onChange={next => onChange({ ...t, wrap: next === 'wrap' })} />
      </div>}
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
          <AnimatedSegmentedControl ariaLabel="Type settings section" tone="primary-container" arrowNavigation
            value={settingsTab} options={[
              { value: 'basics', label: 'Basics' }, { value: 'details', label: 'Details' },
              ...(axes.length > 0 ? [{ value: 'variable' as const, label: 'Variable' }] : []),
            ]} onChange={setSettingsTab} />
          {settingsTab === 'variable' && font && axes.length > 0
            ? <VariableFontSettings key={font.family} font={font} onChange={onFontChange} range={range} />
            : settingsTab === 'details' ? <div className="typography-details">
              <div className="typography-detail-row"><span>Kerning</span>
                <MaterialSelect label="Kerning" value={t.kerning ?? 'auto'} options={[
                  { value: 'auto', label: 'Auto' }, { value: 'normal', label: 'On' }, { value: 'none', label: 'Off' },
                ]} onChange={kerning => onChange({ ...t, kerning: kerning === 'auto' ? undefined : kerning })} />
              </div>
              <div className="typography-detail-row"><span>Standard ligatures</span>
                <MaterialSelect label="Standard ligatures" value={t.commonLigatures ?? 'auto'} options={[
                  { value: 'auto', label: 'Auto' }, { value: 'normal', label: 'On' }, { value: 'none', label: 'Off' },
                ]} onChange={commonLigatures => onChange({ ...t, commonLigatures: commonLigatures === 'auto' ? undefined : commonLigatures })} />
              </div>
              <div className="typography-detail-row"><span>Case</span>
                <MaterialSelect label="Text case" value={t.textCase ?? 'original'} options={[
                  { value: 'original', label: 'Original' }, { value: 'uppercase', label: 'Uppercase' },
                  { value: 'lowercase', label: 'Lowercase' }, { value: 'capitalize', label: 'Capitalize' },
                ]} onChange={textCase => onChange({ ...t, textCase: textCase === 'original' ? undefined : textCase })} />
              </div>
              <div className="typography-detail-row"><span>Decoration</span>
                <div className="typography-actions">
                  {(['underline', 'strikethrough'] as const).map(key => {
                    const label = key === 'underline' ? 'Underline' : 'Strikethrough';
                    const enabled = range ? range.style[key] : t[key];
                    return <div key={key} className="typography-actions">
                      <button type="button" className="tool-chip" aria-pressed={range?.mixed[key] ? 'mixed' : Boolean(enabled)} aria-label={label}
                        style={{ textDecoration: key === 'underline' ? 'underline' : 'line-through' }}
                        onClick={() => range ? range.onChange({ [key]: range.mixed[key] || !enabled }) : onChange({ ...t, [key]: !enabled })}>
                        {label[0]}</button>
                      {range?.overridden[key] && <button type="button" className="layer-mini-btn" aria-label={`Reset ${label.toLowerCase()}`}
                        title={`Reset ${label.toLowerCase()}`} onClick={() => range.onChange({ [key]: undefined })}><Icon name="reset" size={16} /></button>}
                    </div>;
                  })}
                </div>
              </div>
            </div>
            : <div className="typography-pair">
              <MaterialSelect label="Line height unit" value={t.lineHeightUnit ?? 'percent'} options={lineHeightUnits}
                onChange={lineHeightUnit => {
                  const percent = t.lineHeightUnit === 'px' ? t.lineHeight * 100 / t.size
                    : t.lineHeightUnit === 'percent' ? t.lineHeight : t.lineHeight * 100;
                  onChange({ ...t, lineHeightUnit, lineHeight: lineHeightUnit === 'px' ? percent * t.size / 100
                    : lineHeightUnit === 'auto' ? percent / 100 : percent });
                }} />
              <MaterialSelect label="Letter spacing unit" value={range?.style.tracking?.unit ?? t.letterSpacingUnit ?? 'px'} options={trackingUnits}
                onChange={unit => {
                  const spacing = range?.style.tracking?.value ?? t.letterSpacing;
                  const size = range?.style.size ?? t.size;
                  const value = unit === 'percent' ? spacing * 100 / size : spacing * size / 100;
                  if (range) range.onChange({ tracking: { unit, value } });
                  else onChange({ ...t, letterSpacingUnit: unit === 'percent' ? unit : undefined, letterSpacing: value });
                }} />
            </div>}
        </>,
    } : null} />
  </>;
}
