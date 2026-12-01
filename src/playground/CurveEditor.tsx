import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorGlyph } from './EditorIcons';
import {
  estimateSpringDurationMs,
  evaluateSpringAt,
  isSpringEasing,
  resolveBezierTuple,
  resolveSpringConfig,
  sampleCubicBezier,
  transitionToCssTiming,
} from './motionMath';
import { clamp, type BezierTuple, type SpringConfig, type TransitionConfig } from './types';

function BezierGraph({
  bezier,
  onChange,
}: {
  bezier: BezierTuple;
  onChange: (next: BezierTuple) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<1 | 2 | null>(null);
  const [x1, y1, x2, y2] = bezier;

  // Map curve coords [0..1, -0.5..1.5] onto SVG viewBox (pad 20 around 160x160 box -> 200x200).
  const size = 140;
  const ox = 30;
  const oy = 30;
  const toSvgX = (x: number) => ox + x * size;
  const toSvgY = (y: number) => oy + (1 - y) * size;

  function updateFromPointer(clientX: number, clientY: number, handle: 1 | 2) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Account for viewBox (-10 -30 220 260) -> width=220, height=260, origin(-10, -30)
    const vbX = -10 + ((clientX - rect.left) / rect.width) * 220;
    const vbY = -30 + ((clientY - rect.top) / rect.height) * 260;
    const nx = Number(clamp((vbX - ox) / size, 0, 1).toFixed(2));
    const ny = Number(clamp(1 - (vbY - oy) / size, -0.8, 1.8).toFixed(2));
    if (handle === 1) onChange([nx, ny, x2, y2]);
    else onChange([x1, y1, nx, ny]);
  }

  const samples = useMemo(() => sampleCubicBezier(bezier, 36), [bezier]);
  const polyPoints = samples.map(p => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`).join(' ');

  return (
    <svg
      ref={svgRef}
      className="curve-svg"
      viewBox="-10 -30 220 260"
      aria-label="Cubic bezier curve graph"
      onPointerMove={e => {
        if (dragging) updateFromPointer(e.clientX, e.clientY, dragging);
      }}
      onPointerUp={() => setDragging(null)}
      onPointerCancel={() => setDragging(null)}
    >
      <rect x={ox} y={oy} width={size} height={size} className="curve-grid-frame" />
      <line x1={ox} y1={oy + size} x2={ox + size} y2={oy} className="curve-diagonal" />
      <line x1={toSvgX(0)} y1={toSvgY(0)} x2={toSvgX(x1)} y2={toSvgY(y1)} className="curve-arm" />
      <line x1={toSvgX(1)} y1={toSvgY(1)} x2={toSvgX(x2)} y2={toSvgY(y2)} className="curve-arm" />
      <polyline points={polyPoints} className="curve-path" fill="none" />
      <circle
        cx={toSvgX(x1)}
        cy={toSvgY(y1)}
        r={6.5}
        className={'curve-handle' + (dragging === 1 ? ' is-active' : '')}
        aria-label="Bezier start handle"
        onPointerDown={e => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(1);
        }}
      />
      <circle
        cx={toSvgX(x2)}
        cy={toSvgY(y2)}
        r={6.5}
        className={'curve-handle' + (dragging === 2 ? ' is-active' : '')}
        aria-label="Bezier end handle"
        onPointerDown={e => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(2);
        }}
      />
    </svg>
  );
}

function SpringGraph({
  spring,
  onChange,
}: {
  spring: SpringConfig;
  onChange: (next: SpringConfig) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);

  const settleMs = estimateSpringDurationMs(spring);
  const horizonSec = Math.max(0.6, Math.min(2.6, (settleMs * 1.15) / 1000));
  const w = 180;
  const h = 110;
  const ox = 16;
  const oy = 20;

  const points = useMemo(() => {
    const out: string[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * horizonSec;
      const val = evaluateSpringAt(spring, t);
      const px = ox + (i / steps) * w;
      const py = oy + h - val * (h * 0.72);
      out.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return out.join(' ');
  }, [spring, horizonSec]);

  // Interactive stiffness/damping handle positioned along normalized settling time & damping ratio.
  const stiffnessNorm = clamp((Math.sqrt(spring.stiffness) - 6) / 30, 0.08, 0.92);
  const dampingRatio = spring.damping / (2 * Math.sqrt(spring.stiffness * Math.max(0.1, spring.mass)));
  const zetaNorm = clamp(dampingRatio / 1.4, 0.08, 0.95);
  const handleX = ox + (1 - stiffnessNorm) * w;
  const handleY = oy + h - (1 - zetaNorm * 0.45) * (h * 0.72);

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const vbX = ((e.clientX - rect.left) / rect.width) * 212;
    const vbY = ((e.clientY - rect.top) / rect.height) * 144;
    const normStiff = clamp(1 - (vbX - ox) / w, 0.05, 0.95);
    const nextStiffness = Math.round(Math.pow(6 + normStiff * 30, 2));
    const targetPeakRatio = clamp((oy + h - vbY) / (h * 0.72), 0.55, 1.35);
    const nextZeta = clamp((1.35 - targetPeakRatio) * 1.6 + 0.14, 0.1, 1.6);
    const nextDamping = Number((nextZeta * 2 * Math.sqrt(nextStiffness * spring.mass)).toFixed(1));
    onChange({ stiffness: nextStiffness, damping: Math.max(0.5, nextDamping), mass: spring.mass });
  }

  const targetY = oy + h - h * 0.72;

  return (
    <svg
      ref={svgRef}
      className="curve-svg is-spring"
      viewBox="0 0 212 144"
      aria-label="Spring physics response curve"
      onPointerMove={handlePointerMove}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      <line x1={ox} y1={targetY} x2={ox + w} y2={targetY} className="curve-baseline" />
      <polyline points={points} className="curve-path" fill="none" />
      <rect
        x={handleX - 4}
        y={handleY - 9}
        width={8}
        height={18}
        rx={4}
        className={'curve-handle-pill' + (dragging ? ' is-active' : '')}
        aria-label="Adjust spring stiffness and damping"
        onPointerDown={e => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
      />
    </svg>
  );
}

export function CurveEditor({
  transition,
  onChange,
}: {
  transition: TransitionConfig;
  onChange: (patch: Partial<TransitionConfig>) => void;
}) {
  const springMode = isSpringEasing(transition.easing);
  const bezier = resolveBezierTuple(transition);
  const spring = resolveSpringConfig(transition);
  const [tupleText, setTupleText] = useState(bezier.join(', '));
  const [pulsePhase, setPulsePhase] = useState(false);

  useEffect(() => {
    setTupleText(bezier.map(n => Number(n.toFixed(2))).join(', '));
  }, [bezier[0], bezier[1], bezier[2], bezier[3]]);

  // Replay mini animation box continuously every ~1.8s or on demand.
  useEffect(() => {
    const id = window.setInterval(() => {
      setPulsePhase(prev => !prev);
    }, 1700);
    return () => window.clearInterval(id);
  }, []);

  const cssTiming = useMemo(() => transitionToCssTiming(transition), [transition]);

  if (transition.animation === 'instant') {
    return null;
  }

  function applyTupleText(raw: string) {
    setTupleText(raw);
    const nums = raw.split(',').map(v => Number(v.trim()));
    if (nums.length === 4 && nums.every(n => Number.isFinite(n))) {
      const next: BezierTuple = [
        Number(clamp(nums[0], 0, 1).toFixed(2)),
        Number(clamp(nums[1], -0.8, 1.8).toFixed(2)),
        Number(clamp(nums[2], 0, 1).toFixed(2)),
        Number(clamp(nums[3], -0.8, 1.8).toFixed(2)),
      ];
      onChange({ easing: 'custom-bezier', bezier: next });
    }
  }

  return (
    <div className="curve-editor-card">
      {springMode ? (
        <>
          <div className="curve-canvas-wrap">
            <SpringGraph
              spring={spring}
              onChange={next =>
                onChange({
                  easing: 'custom-spring',
                  spring: next,
                  durationMs: estimateSpringDurationMs(next),
                })
              }
            />
          </div>

          <div className="spring-fields-grid">
            <label className="proto-inline-field" title="Stiffness (spring tension)">
              <span className="proto-inline-label">Stiffness</span>
              <input
                type="number"
                aria-label="Spring stiffness"
                min={1}
                max={2000}
                step={5}
                value={spring.stiffness}
                onChange={e => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  const next = { ...spring, stiffness: val };
                  onChange({
                    easing: 'custom-spring',
                    spring: next,
                    durationMs: estimateSpringDurationMs(next),
                  });
                }}
              />
            </label>

            <label className="proto-inline-field" title="Damping (oscillation decay)">
              <span className="proto-inline-label">Damping</span>
              <input
                type="number"
                aria-label="Spring damping"
                min={0.1}
                max={200}
                step={0.5}
                value={spring.damping}
                onChange={e => {
                  const val = Math.max(0.1, Number(e.target.value) || 0.1);
                  const next = { ...spring, damping: val };
                  onChange({
                    easing: 'custom-spring',
                    spring: next,
                    durationMs: estimateSpringDurationMs(next),
                  });
                }}
              />
            </label>

            <label className="proto-inline-field" title="Mass (inertia weight)">
              <span className="proto-inline-label">Mass</span>
              <input
                type="number"
                aria-label="Spring mass"
                min={0.1}
                max={20}
                step={0.1}
                value={spring.mass}
                onChange={e => {
                  const val = Math.max(0.1, Number(e.target.value) || 0.1);
                  const next = { ...spring, mass: val };
                  onChange({
                    easing: 'custom-spring',
                    spring: next,
                    durationMs: estimateSpringDurationMs(next),
                  });
                }}
              />
            </label>
          </div>

          <button
            type="button"
            className="curve-preview-stage"
            title="Click to replay spring curve"
            onClick={() => setPulsePhase(prev => !prev)}
          >
            <span
              className={'curve-preview-square' + (pulsePhase ? ' is-end' : '')}
              style={{
                transitionDuration: `${cssTiming.durationMs}ms`,
                transitionTimingFunction: cssTiming.timingFunction,
              }}
            />
          </button>
        </>
      ) : (
        <>
          <div className="curve-canvas-wrap">
            <BezierGraph
              bezier={bezier}
              onChange={next => onChange({ easing: 'custom-bezier', bezier: next })}
            />
          </div>

          <div className="bezier-tuple-row">
            <input
              type="text"
              aria-label="Cubic bezier control points"
              className="bezier-tuple-input"
              value={tupleText}
              onChange={e => applyTupleText(e.target.value)}
            />
            <button
              type="button"
              className="layer-mini-btn"
              title="Mirror bezier curve"
              aria-label="Mirror bezier curve"
              onClick={() => {
                const [x1, y1, x2, y2] = bezier;
                const inverted: BezierTuple = [
                  Number((1 - x2).toFixed(2)),
                  Number((1 - y2).toFixed(2)),
                  Number((1 - x1).toFixed(2)),
                  Number((1 - y1).toFixed(2)),
                ];
                onChange({ easing: 'custom-bezier', bezier: inverted });
              }}
            >
              <EditorGlyph name="reset" size={14} />
            </button>
          </div>

          <button
            type="button"
            className="curve-preview-stage"
            title="Click to replay easing curve"
            onClick={() => setPulsePhase(prev => !prev)}
          >
            <span className="curve-preview-card">
              <span
                className={'curve-preview-card-bar' + (pulsePhase ? ' is-end' : '')}
                style={{
                  transitionDuration: `${cssTiming.durationMs}ms`,
                  transitionTimingFunction: cssTiming.timingFunction,
                }}
              />
              <span className="curve-preview-card-line" />
              <span className="curve-preview-card-line short" />
            </span>
          </button>
        </>
      )}
    </div>
  );
}
