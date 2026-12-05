import { MaterialSlider } from '../components/MaterialSlider';
import React, { useEffect, useState } from 'react';
import { ColorSpectrumPicker } from '../components/ColorSpectrumPicker';
import { HexField } from '../components/HexCopyButton';
import { EyedropperButton } from '../components/EyedropperButton';
import { Icon } from '../components/Icon';
import { NumberInput } from '../components/PrecisionInput';
import {
  clamp,
  normalizeHex,
  type SvgPaintOverride,
  type SvgPaintSlot,
  type VectorPaint,
} from './types';

function paintsMatch(a: VectorPaint, b: VectorPaint): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'none') return true;
  if (a.kind === 'solid' && b.kind === 'solid') {
    return a.color.toLowerCase() === b.color.toLowerCase() && Math.abs(a.opacity - b.opacity) < 0.005;
  }
  if (a.kind === 'gradient' && b.kind === 'gradient') {
    return a.gradientId === b.gradientId && Math.abs(a.opacity - b.opacity) < 0.005;
  }
  return false;
}

function SelectionColorRow({
  slot,
  index,
  override,
  onUpdateSlot,
  onResetSlot,
}: {
  slot: SvgPaintSlot;
  index: number;
  override?: SvgPaintOverride;
  onUpdateSlot: (slotId: string, paint: VectorPaint) => void;
  onResetSlot: (slotId: string) => void;
}) {
  const activePaint = override?.paint ?? slot.paint;
  const fallbackHex = slot.paint.kind === 'solid' ? slot.paint.color : '#22231e';
  const isNone = activePaint.kind === 'none';
  const isGradientRef = activePaint.kind === 'gradient';
  const resolvedHex =
    activePaint.kind === 'solid' ? normalizeHex(activePaint.color, fallbackHex) : fallbackHex;
  const resolvedOpacity =
    activePaint.kind === 'solid' || activePaint.kind === 'gradient'
      ? clamp(activePaint.opacity, 0, 1)
      : 1;
  const isModified = !paintsMatch(activePaint, slot.paint);

  const [spectrumOpen, setSpectrumOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(isNone ? 'none' : resolvedHex);

  useEffect(() => {
    setHexDraft(isNone ? 'none' : resolvedHex);
  }, [isNone, resolvedHex]);

  const channelLabel =
    slot.channel === 'stop'
      ? slot.label ?? 'Gradient stop'
      : slot.channel === 'stroke'
        ? 'Stroke'
        : 'Fill';

  const countSuffix =
    slot.channel !== 'stop' && slot.nodePaths.length > 1
      ? ` · ${slot.nodePaths.length} paths`
      : '';
  const inheritedSuffix = slot.isInherited ? ' · inherited' : '';
  const rowLabel = `Selection color ${index + 1} (${channelLabel})`;
  const pct = isNone ? 0 : Math.round(resolvedOpacity * 100);

  return (
    <div className="selection-color-row">
      <div className="selection-color-head">
        <span className="selection-color-tag">
          <span>{channelLabel}</span>
          {(countSuffix || inheritedSuffix) && (
            <small className="selection-color-meta">
              {countSuffix}
              {inheritedSuffix}
            </small>
          )}
        </span>
        <div className="selection-color-actions">
          {slot.channel !== 'stop' && (
            <button
              type="button"
              className={'none-paint-btn' + (isNone ? ' is-active' : '')}
              aria-label={`Set ${rowLabel} to none`}
              aria-pressed={isNone}
              title={isNone ? 'Restore color' : 'Set paint to none'}
              onClick={() =>
                onUpdateSlot(
                  slot.id,
                  isNone
                    ? { kind: 'solid', color: resolvedHex, opacity: 1 }
                    : { kind: 'none' },
                )
              }
            >
              None
            </button>
          )}
          {isModified && (
            <button
              type="button"
              className="prop-mini-reset"
              aria-label={`Reset ${rowLabel}`}
              title="Restore original color"
              onClick={() => onResetSlot(slot.id)}
            >
              <Icon name="reset" size={12} />
            </button>
          )}
        </div>
      </div>

      {isGradientRef ? (
        <div className="selection-gradient-note">
          <span>Gradient ref: #{activePaint.gradientId}</span>
        </div>
      ) : (
        <>
          <div className="color-hex-row">
            <button
              type="button"
              className={
                'swatch-picker swatch-picker-btn' +
                (isNone ? ' is-none' : '') +
                (spectrumOpen ? ' is-open' : '')
              }
              title={`Edit ${channelLabel.toLowerCase()} color`}
              aria-label={`${rowLabel} swatch`}
              aria-expanded={spectrumOpen}
              style={isNone ? undefined : { backgroundColor: resolvedHex }}
              onClick={() => setSpectrumOpen(prev => !prev)}
            />
            <HexField label={rowLabel} value={isNone ? undefined : resolvedHex}>
              <input
                type="text"
                className={'hex-input' + (isNone ? ' is-none-text' : '')}
                aria-label={`${rowLabel} hex value`}
                value={hexDraft}
                maxLength={7}
                onChange={e => {
                  const v = e.target.value;
                  setHexDraft(v);
                  if (v.trim().toLowerCase() === 'none' && slot.channel !== 'stop') {
                    onUpdateSlot(slot.id, { kind: 'none' });
                    return;
                  }
                  if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
                    const formatted = v.trim().startsWith('#') ? v.trim() : '#' + v.trim();
                    onUpdateSlot(slot.id, {
                      kind: 'solid',
                      color: formatted.toLowerCase(),
                      opacity: resolvedOpacity,
                    });
                  }
                }}
                onBlur={() => setHexDraft(isNone ? 'none' : resolvedHex)}
              />
            </HexField>
            <EyedropperButton
              label={rowLabel}
              compact
              onPick={nextHex =>
                onUpdateSlot(slot.id, {
                  kind: 'solid',
                  color: nextHex,
                  opacity: isNone ? 1 : resolvedOpacity,
                })
              }
            />
            <div className="selection-opacity-pill">
              <NumberInput density="compact" label={`${rowLabel} opacity`} unit="%"
                precision={{ icon: 'contrast', description: rowLabel + ' opacity', decimals: 0 }} liveTyping
                min={0}
                max={100}
                step={1}
                disabled={isNone}
                value={pct}
                onChange={value => onUpdateSlot(slot.id, {
                    kind: 'solid',
                    color: resolvedHex,
                    opacity: value / 100,
                  })}
              />
            </div>
          </div>

          {spectrumOpen && (
            <div className="prop-spectrum-popover">
              <ColorSpectrumPicker
                label={rowLabel}
                value={resolvedHex}
                showHexInput={false}
                showEyedropper={false}
                onChange={nextHex =>
                  onUpdateSlot(slot.id, {
                    kind: 'solid',
                    color: nextHex,
                    opacity: isNone ? 1 : resolvedOpacity,
                  })
                }
              />
              <div className="prop-slider-field">
                <div className="prop-slider-head">
                  <span>Opacity</span>
                  <output>{pct}%</output>
                </div>
                <MaterialSlider
                  label={`${rowLabel} opacity slider`}
                  min={0}
                  max={100}
                  step={1}
                  disabled={isNone}
                  value={pct}
                  onChange={value =>
                    onUpdateSlot(slot.id, {
                      kind: 'solid',
                      color: resolvedHex,
                      opacity: value / 100,
                    })
                  }
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function SelectionColorsSection({
  slots,
  slotOverrides,
  onUpdateSlot,
  onResetSlot,
  onResetAll,
}: {
  slots: SvgPaintSlot[];
  slotOverrides: Record<string, SvgPaintOverride>;
  onUpdateSlot: (slotId: string, paint: VectorPaint) => void;
  onResetSlot: (slotId: string) => void;
  onResetAll: () => void;
}) {
  const hasAnyModified = slots.some(slot => {
    const ov = slotOverrides[slot.id]?.paint;
    return Boolean(ov && !paintsMatch(ov, slot.paint));
  });

  return (
    <div className="prop-group selection-colors-group">
      <div className="prop-group-head">
        <h5>Selection Colors</h5>
        {hasAnyModified && (
          <button
            type="button"
            className="override-reset selection-reset-all"
            title="Reset all selection colors to original SVG paints"
            onClick={onResetAll}
          >
            <Icon name="reset" size={12} />
            <span>Reset all</span>
          </button>
        )}
      </div>

      {slots.length === 0 ? (
        <p className="coord-hint">
          No explicit fills, strokes, or gradients found in this SVG.
        </p>
      ) : (
        <div className="selection-colors-list">
          {slots.map((slot, idx) => (
            <SelectionColorRow
              key={slot.id}
              slot={slot}
              index={idx}
              override={slotOverrides[slot.id]}
              onUpdateSlot={onUpdateSlot}
              onResetSlot={onResetSlot}
            />
          ))}
        </div>
      )}
    </div>
  );
}
