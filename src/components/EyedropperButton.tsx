import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorGlyph } from '../playground/EditorIcons';
import { parseHexInput, rgbToHex } from '../personalization/colorMath';

type BrowserEyeDropperResult = { sRGBHex: string };
type BrowserEyeDropper = {
  open: (options?: { signal?: AbortSignal }) => Promise<BrowserEyeDropperResult>;
};
type EyeDropperCtor = new () => BrowserEyeDropper;

export function getNativeEyeDropper(): EyeDropperCtor | null {
  if (typeof window === 'undefined' || !('EyeDropper' in window)) return null;
  const candidate = (window as Window & { EyeDropper?: unknown }).EyeDropper;
  return typeof candidate === 'function' ? (candidate as EyeDropperCtor) : null;
}

export function isNativeEyeDropperSupported(): boolean {
  return getNativeEyeDropper() !== null;
}

function parseCssColorToHex(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'none' || trimmed === 'transparent' || trimmed.startsWith('url(')) {
    return null;
  }

  const hex = parseHexInput(trimmed);
  if (hex) return hex;

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i,
  );
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    const rawAlpha = rgbMatch[4];
    const alpha = rawAlpha
      ? rawAlpha.endsWith('%')
        ? Number.parseFloat(rawAlpha) / 100
        : Number(rawAlpha)
      : 1;
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) || alpha <= 0.02) {
      return null;
    }
    return rgbToHex(r, g, b);
  }

  const srgbMatch = trimmed.match(
    /^color\(srgb\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+%?))?\s*\)$/i,
  );
  if (srgbMatch) {
    const r = Number(srgbMatch[1]) * 255;
    const g = Number(srgbMatch[2]) * 255;
    const b = Number(srgbMatch[3]) * 255;
    const rawAlpha = srgbMatch[4];
    const alpha = rawAlpha
      ? rawAlpha.endsWith('%')
        ? Number.parseFloat(rawAlpha) / 100
        : Number(rawAlpha)
      : 1;
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) || alpha <= 0.02) {
      return null;
    }
    return rgbToHex(r, g, b);
  }

  return null;
}

function sampleCanvasPixel(canvas: HTMLCanvasElement, clientX: number, clientY: number): string | null {
  try {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const px = Math.min(
      Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * canvas.width)),
      Math.max(0, canvas.width - 1),
    );
    const py = Math.min(
      Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * canvas.height)),
      Math.max(0, canvas.height - 1),
    );
    const data = ctx.getImageData(px, py, 1, 1).data;
    if (data[3] <= 5) return null;
    return rgbToHex(data[0], data[1], data[2]);
  } catch {
    return null;
  }
}

export function sampleDocumentColorAtPoint(clientX: number, clientY: number): string | null {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') {
    return null;
  }
  const elements = document.elementsFromPoint(clientX, clientY);
  let fallbackRootColor: string | null = null;

  for (const el of elements) {
    if (el.closest('[data-eyedropper-ignore="true"]')) {
      continue;
    }
    if (el === document.documentElement || el === document.body) {
      if (!fallbackRootColor) {
        fallbackRootColor = parseCssColorToHex(getComputedStyle(el).backgroundColor);
      }
      continue;
    }

    if (el instanceof HTMLCanvasElement) {
      const canvasHex = sampleCanvasPixel(el, clientX, clientY);
      if (canvasHex) return canvasHex;
    }

    const style = getComputedStyle(el);
    if (el instanceof SVGElement) {
      const fillHex = parseCssColorToHex(style.fill);
      if (fillHex && !(el instanceof SVGSVGElement)) {
        return fillHex;
      }
      const strokeWidth = Number.parseFloat(style.strokeWidth || '0');
      const strokeHex = strokeWidth > 0 ? parseCssColorToHex(style.stroke) : null;
      if (strokeHex) {
        return strokeHex;
      }
      const svgBgHex = parseCssColorToHex(style.backgroundColor);
      if (svgBgHex) return svgBgHex;
      continue;
    }

    const bgHex = parseCssColorToHex(style.backgroundColor);
    if (bgHex) return bgHex;

    const borderTopWidth = Number.parseFloat(style.borderTopWidth || '0');
    if (borderTopWidth > 0) {
      const borderHex = parseCssColorToHex(style.borderTopColor);
      if (borderHex) return borderHex;
    }

    if (el.textContent && el.children.length === 0) {
      const textHex = parseCssColorToHex(style.color);
      if (textHex) return textHex;
    }
  }

  return fallbackRootColor;
}

function setEyedropperDocumentFlag(active: boolean, fallbackMode: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (active) {
    root.dataset.cacEyedropperActive = 'true';
    if (fallbackMode) {
      root.classList.add('is-eyedropper-fallback');
    }
  } else {
    delete root.dataset.cacEyedropperActive;
    root.classList.remove('is-eyedropper-fallback');
  }
}

function pickColorFromPageFallback(
  triggerEl: HTMLButtonElement | null,
  signal: AbortSignal,
): Promise<string | null> {
  return new Promise(resolve => {
    if (signal.aborted) {
      resolve(null);
      return;
    }

    let settled = false;
    const swallowNextClick = (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      ev.stopPropagation();
    };

    const cleanup = () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      signal.removeEventListener('abort', handleAbort);
      setEyedropperDocumentFlag(false, false);
    };

    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const handleAbort = () => finish(null);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        finish(null);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target && target.closest('[data-eyedropper-ignore="true"]')) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();

      window.addEventListener('click', swallowNextClick, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', swallowNextClick, true);
      }, 400);

      if (target && triggerEl && triggerEl.contains(target)) {
        finish(null);
        return;
      }
      const sampled = sampleDocumentColorAtPoint(e.clientX, e.clientY);
      finish(sampled);
    };

    setEyedropperDocumentFlag(true, true);
    signal.addEventListener('abort', handleAbort, { once: true });
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('pointerdown', handlePointerDown, true);
  });
}

export function EyedropperButton({
  label,
  onPick,
  compact = false,
  className = '',
}: {
  label: string;
  onPick: (hex: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const [pickingMode, setPickingMode] = useState<'idle' | 'native' | 'fallback'>('idle');
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const nativeSupported = isNativeEyeDropperSupported();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      setEyedropperDocumentFlag(false, false);
    };
  }, []);

  async function handleTogglePick() {
    if (pickingMode !== 'idle') {
      abortRef.current?.abort();
      abortRef.current = null;
      setPickingMode('idle');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const NativeEyeDropper = getNativeEyeDropper();

    if (NativeEyeDropper) {
      setPickingMode('native');
      setEyedropperDocumentFlag(true, false);
      try {
        const result = await new NativeEyeDropper().open({ signal: controller.signal });
        const hex = parseHexInput(result?.sRGBHex ?? '');
        if (hex && !controller.signal.aborted) {
          onPick(hex);
        }
      } catch {
        // User cancellation (AbortError) or unsupported secure-context invocation leaves current color intact.
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setEyedropperDocumentFlag(false, false);
        setPickingMode('idle');
      }
      return;
    }

    setPickingMode('fallback');
    try {
      const hex = await pickColorFromPageFallback(buttonRef.current, controller.signal);
      if (hex && !controller.signal.aborted) {
        onPick(hex);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setEyedropperDocumentFlag(false, false);
      setPickingMode('idle');
    }
  }

  const lower = label.toLowerCase();
  const isPicking = pickingMode !== 'idle';
  const titleText = isPicking
    ? `Cancel ${lower} eyedropper`
    : nativeSupported
      ? `Pick ${lower} color from screen`
      : `Sample ${lower} color from page (native EyeDropper unsupported in this browser)`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={
          'eyedropper-btn' +
          (compact ? ' is-compact' : '') +
          (isPicking ? ' is-picking' : '') +
          (className ? ' ' + className : '')
        }
        aria-label={`Pick ${lower} color with eyedropper`}
        aria-pressed={isPicking}
        data-eyedropper-supported={nativeSupported ? 'native' : 'fallback'}
        data-eyedropper-state={pickingMode}
        title={titleText}
        onClick={handleTogglePick}
      >
        <EditorGlyph name="colorize" size={compact ? 15 : 16} />
      </button>

      {pickingMode === 'fallback' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="eyedropper-status-pill"
            role="status"
            aria-live="polite"
            data-eyedropper-ignore="true"
          >
            <span>Click any color on the page to sample {lower} · Esc to cancel</span>
            <button
              type="button"
              className="eyedropper-status-cancel"
              data-eyedropper-ignore="true"
              onClick={() => abortRef.current?.abort()}
            >
              Cancel
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
