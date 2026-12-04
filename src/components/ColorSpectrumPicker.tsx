import React, { useEffect, useRef, useState } from 'react';
import { clamp, normalizeHex } from '../playground/types';
import { hexToHsv, hsvToHex, parseHexInput, type HsvColor } from '../personalization/colorMath';
import { EyedropperButton } from './EyedropperButton';
import { HexCopyButton } from './HexCopyButton';

export type ColorSpectrumPickerProps = {
  label: string;
  value: string;
  isAuto?: boolean;
  showHexInput?: boolean;
  showEyedropper?: boolean;
  beforeSpectrum?: React.ReactNode;
  afterHue?: React.ReactNode;
  onResetToAuto?: () => void;
  onChange: (nextHex: string, meta: { isDragging: boolean }) => void;
};

export function ColorSpectrumPicker({
  label,
  value,
  isAuto = false,
  showHexInput = true,
  showEyedropper = true,
  beforeSpectrum,
  afterHue,
  onResetToAuto,
  onChange,
}: ColorSpectrumPickerProps) {
  const safeValue = normalizeHex(value, '#963d22');
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(safeValue));
  const [hexDraft, setHexDraft] = useState(safeValue);
  const [isEditingHex, setIsEditingHex] = useState(false);
  const [hexInvalid, setHexInvalid] = useState(false);

  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const activeDragRef = useRef<'sv' | 'hue' | null>(null);

  useEffect(() => {
    const derived = hsvToHex(hsv.h, hsv.s, hsv.v);
    if (derived !== safeValue) {
      setHsv(hexToHsv(safeValue));
    }
    if (!isEditingHex) {
      setHexDraft(safeValue);
      setHexInvalid(false);
    }
    // Sync only when external color prop changes outside our current HSV triplet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeValue]);

  const emitHsv = (next: HsvColor, isDragging: boolean) => {
    setHsv(next);
    const nextHex = hsvToHex(next.h, next.s, next.v);
    setHexDraft(nextHex);
    setHexInvalid(false);
    onChange(nextHex, { isDragging });
  };

  const applySampledHex = (pickedHex: string) => {
    const normalized = normalizeHex(pickedHex, safeValue);
    setIsEditingHex(false);
    setHexInvalid(false);
    setHsv(hexToHsv(normalized));
    setHexDraft(normalized);
    onChange(normalized, { isDragging: false });
  };

  const updateSvFromClient = (clientX: number, clientY: number, isDragging: boolean) => {
    const el = svRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const v = clamp((1 - (clientY - rect.top) / rect.height) * 100, 0, 100);
    emitHsv({ h: hsv.h, s, v }, isDragging);
  };

  const updateHueFromClient = (clientX: number, isDragging: boolean) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const h = Math.round(ratio * 359 * 100) / 100;
    emitHsv({ h, s: hsv.s, v: hsv.v }, isDragging);
  };

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    activeDragRef.current = 'sv';
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSvFromClient(e.clientX, e.clientY, true);
  };

  const handleSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeDragRef.current !== 'sv') return;
    updateSvFromClient(e.clientX, e.clientY, true);
  };

  const handleSvPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeDragRef.current !== 'sv') return;
    activeDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    updateSvFromClient(e.clientX, e.clientY, false);
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    activeDragRef.current = 'hue';
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHueFromClient(e.clientX, true);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeDragRef.current !== 'hue') return;
    updateHueFromClient(e.clientX, true);
  };

  const handleHuePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeDragRef.current !== 'hue') return;
    activeDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    updateHueFromClient(e.clientX, false);
  };

  const handleSvKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 8 : 2;
    let nextS = hsv.s;
    let nextV = hsv.v;
    if (e.key === 'ArrowRight') nextS = clamp(hsv.s + step, 0, 100);
    else if (e.key === 'ArrowLeft') nextS = clamp(hsv.s - step, 0, 100);
    else if (e.key === 'ArrowUp') nextV = clamp(hsv.v + step, 0, 100);
    else if (e.key === 'ArrowDown') nextV = clamp(hsv.v - step, 0, 100);
    else return;
    e.preventDefault();
    emitHsv({ h: hsv.h, s: nextS, v: nextV }, false);
  };

  const handleHueKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 15 : 3;
    let nextH = hsv.h;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nextH = (hsv.h + step) % 360;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nextH = (hsv.h - step + 360) % 360;
    else if (e.key === 'Home') nextH = 0;
    else if (e.key === 'End') nextH = 359;
    else return;
    e.preventDefault();
    emitHsv({ h: nextH, s: hsv.s, v: hsv.v }, false);
  };

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextRaw = e.target.value;
    setHexDraft(nextRaw);
    const cleaned = nextRaw.trim().replace(/^#+/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      const normalized = `#${cleaned.toLowerCase()}`;
      setHsv(hexToHsv(normalized));
      setHexInvalid(false);
      onChange(normalized, { isDragging: false });
      return;
    }
    setHexInvalid(cleaned.length > 0 && !/^[0-9a-fA-F]{0,6}$/.test(cleaned));
  };

  const commitHexDraft = () => {
    setIsEditingHex(false);
    const parsed = parseHexInput(hexDraft);
    if (parsed) {
      setHsv(hexToHsv(parsed));
      setHexDraft(parsed);
      setHexInvalid(false);
      if (parsed !== safeValue) onChange(parsed, { isDragging: false });
    } else {
      setHexDraft(safeValue);
      setHexInvalid(false);
    }
  };

  const pureHueHex = hsvToHex(hsv.h, 100, 100);
  const thumbLeft = `${clamp(hsv.s, 0, 100)}%`;
  const thumbTop = `${clamp(100 - hsv.v, 0, 100)}%`;
  const huePercent = `${clamp((hsv.h / 360) * 100, 0, 100)}%`;

  return (
    <div className="spectrum-picker">
      {beforeSpectrum}
      <div
        ref={svRef}
        className="spectrum-sv"
        role="slider"
        tabIndex={0}
        aria-label={`${label} saturation and brightness`}
        aria-valuetext={`Saturation ${Math.round(hsv.s)}%, Brightness ${Math.round(hsv.v)}%, ${safeValue}`}
        style={{ backgroundColor: pureHueHex }}
        onPointerDown={handleSvPointerDown}
        onPointerMove={handleSvPointerMove}
        onPointerUp={handleSvPointerEnd}
        onPointerCancel={handleSvPointerEnd}
        onKeyDown={handleSvKeyDown}
      >
        <div className="spectrum-sv-white" aria-hidden="true" />
        <div className="spectrum-sv-black" aria-hidden="true" />
        <div
          className="spectrum-sv-thumb"
          aria-hidden="true"
          style={{
            left: thumbLeft,
            top: thumbTop,
            backgroundColor: safeValue,
          }}
        />
      </div>

      <div
        ref={hueRef}
        className="spectrum-hue"
        role="slider"
        tabIndex={0}
        aria-label={`${label} hue`}
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={Math.round(hsv.h)}
        onPointerDown={handleHuePointerDown}
        onPointerMove={handleHuePointerMove}
        onPointerUp={handleHuePointerEnd}
        onPointerCancel={handleHuePointerEnd}
        onKeyDown={handleHueKeyDown}
      >
        <div
          className="spectrum-hue-thumb"
          aria-hidden="true"
          style={{
            left: huePercent,
            backgroundColor: pureHueHex,
          }}
        />
      </div>

      {afterHue}
      {showHexInput && (
        <div className="spectrum-hex-row">
          <span
            className="spectrum-swatch"
            aria-hidden="true"
            style={{ backgroundColor: safeValue }}
          />
          <label className="spectrum-hex-field">
            <span className="sr-only">{label} hex color</span>
            <input
              type="text"
              className={'spectrum-hex-input' + (hexInvalid ? ' is-invalid' : '')}
              value={hexDraft}
              spellCheck={false}
              autoComplete="off"
              aria-invalid={hexInvalid || undefined}
              aria-label={`${label} hex value`}
              onFocus={() => setIsEditingHex(true)}
              onChange={handleHexChange}
              onBlur={commitHexDraft}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitHexDraft();
                } else if (e.key === 'Escape') {
                  e.stopPropagation();
                  setIsEditingHex(false);
                  setHexDraft(safeValue);
                  setHexInvalid(false);
                }
              }}
            />
          </label>
          <HexCopyButton label={label} value={parseHexInput(hexDraft) ?? undefined} />
          {showEyedropper && (
            <EyedropperButton label={label} onPick={applySampledHex} />
          )}
          {onResetToAuto && (
            <button
              type="button"
              className={'spectrum-auto-btn' + (isAuto ? ' is-active' : '')}
              disabled={isAuto}
              onClick={onResetToAuto}
            >
              {isAuto ? 'Auto' : 'Reset Auto'}
            </button>
          )}
        </div>
      )}
      {!showHexInput && showEyedropper && (
        <div className="spectrum-tools-row">
          <EyedropperButton label={label} compact onPick={applySampledHex} />
        </div>
      )}
    </div>
  );
}
