import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useAuthoredFontCss } from './authoredFontFace';
import { nativeTypographyCss, textProbeContent, textProbeStyle, type TextDimensions } from './nativeTextModel';
import { resolveLayerProps, type ComponentProject, type NativeTextLayer } from './types';
import { observeNativeTextFrame } from './observeNativeTextFrame';
import { NativeTextSpans } from './NativeTextSpans';
import { resolveStateText } from './stateTypography';

export function NativeTextProbe({ text, style, width, onMeasure, runs, typography }: {
  text: string;
  style: CSSProperties;
  width?: number | string;
  onMeasure: (size: TextDimensions) => void;
  runs?: NativeTextLayer['runs'];
  typography?: NativeTextLayer['typography'];
}) {
  const node = useRef<HTMLSpanElement>(null);
  const measure = useRef(onMeasure);
  measure.current = onMeasure;
  useLayoutEffect(() => {
    const el = node.current;
    if (!el) return;
    return observeNativeTextFrame(el, size => measure.current(size));
  }, [text, width, runs, typography]);
  return <span ref={node} dir="auto" aria-hidden="true" style={{ ...style, ...textProbeStyle,
    width: width ?? textProbeStyle.width }}>{runs?.length ? <>
      <NativeTextSpans text={text} runs={runs} typography={typography} />{textProbeContent(text).slice(text.length)}
    </> : textProbeContent(text)}</span>;
}

function TextLayoutSample({ layer, width, onMeasure }: {
  layer: NativeTextLayer;
  width?: number;
  onMeasure: (size: TextDimensions) => void;
}) {
  const font = useAuthoredFontCss(layer.font, layer.text);
  return <NativeTextProbe text={layer.text} runs={layer.runs} typography={layer.typography} width={width} onMeasure={onMeasure}
    style={{ ...nativeTypographyCss(layer.typography), ...font }} />;
}

export function useNativeTextLayout(project: ComponentProject) {
  const [sizes, setSizes] = useState<Record<string, TextDimensions>>({});
  const plan = useMemo(() => {
    const samples = new Map<string, { layer: NativeTextLayer; width?: number }>();
    const keys = project.states.map((state, index) => {
      const stateKeys = new Map<string, string>();
      for (const item of project.layers) {
        if (item.kind !== 'text') continue;
        const layer = resolveStateText(item, project.states, index);
        const sizing = layer.typography?.sizing;
        if (sizing !== 'auto-width' && sizing !== 'auto-height') continue;
        const width = sizing === 'auto-height' ? resolveLayerProps(project.states, index, layer.id).width : undefined;
        const key = JSON.stringify([layer.id, width, layer.text, layer.typography, layer.font, layer.runs]);
        stateKeys.set(layer.id, key);
        samples.set(key, { layer, width });
      }
      return { state, stateKeys };
    });
    return { samples, keys };
  }, [project]);
  useLayoutEffect(() => {
    setSizes(previous => Object.keys(previous).some(key => !plan.samples.has(key))
      ? Object.fromEntries(Object.entries(previous).filter(([key]) => plan.samples.has(key)))
      : previous);
  }, [plan]);
  const states = useMemo(() => !plan.samples.size ? project.states : plan.keys.map(({ state, stateKeys }) => {
    const layers = { ...state.layers };
    for (const [id, key] of stateKeys) {
      const size = sizes[key];
      if (!size) continue;
      const autoWidth = plan.samples.get(key)?.width === undefined;
      layers[id] = { ...layers[id], ...(autoWidth ? { width: size.width } : {}), height: size.height };
    }
    return { ...state, layers };
  }), [project.states, plan, sizes]);
  const probes = plan.samples.size ? <div aria-hidden="true" style={{
    position: 'fixed', inset: 0, visibility: 'hidden', pointerEvents: 'none', contain: 'strict',
  }}>
    {[...plan.samples].map(([key, sample]) => <TextLayoutSample key={key} {...sample} onMeasure={size => {
      setSizes(previous => previous[key]?.width === size.width && previous[key]?.height === size.height
        ? previous : { ...previous, [key]: size });
    }} />)}
  </div> : null;
  return { states, probes };
}
