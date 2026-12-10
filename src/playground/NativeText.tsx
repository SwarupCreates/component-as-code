import { useLayoutEffect, useRef, useState } from 'react';
import { useAuthoredFontCss } from './authoredFontFace';
import type { NativeTextAnimation, NativeTextFont, NativeTextTypography } from './types';
import { nativeTextAnimationCss, segmentNativeText } from './nativeTextAnimation';
import { MAX_NATIVE_TEXT_LENGTH, nativeTypographyCss, normalizeNativeText } from './nativeTextModel';

export function NativeText({ text, font, typography, animation, triggerKey }: {
  text: string; font?: NativeTextFont; typography?: NativeTextTypography;
  animation?: NativeTextAnimation; triggerKey?: number;
}) {
  const style = { ...nativeTypographyCss(typography), ...useAuthoredFontCss(font, text) };
  if (!animation || animation.effect === 'none') return <span dir="auto" data-native-text style={style}>{text}</span>;
  const tokens = segmentNativeText(text, animation);
  return <>
    <style>{nativeTextAnimationCss}</style>
    <span key={triggerKey} dir="auto" data-native-text data-text-animation={animation.effect} aria-label={text} style={style}>
      {tokens.map((item, i) => <span key={i} aria-hidden="true" className={'cac-native-text-unit ' + item.effect}
        style={{ animationDelay: item.delay + 'ms' }}>
        <span className="cac-native-text-actual">{item.text}</span>
        {item.decoyA && <><span aria-hidden="true" className="cac-native-text-decoy a" data-cac-decoy={item.decoyA} />
          <span aria-hidden="true" className="cac-native-text-decoy b" data-cac-decoy={item.decoyB} /></>}
      </span>)}
    </span>
  </>;
}

export function NativeTextEditor({ initial, font, typography, onFinish }: {
  initial: string;
  font?: NativeTextFont;
  typography?: NativeTextTypography;
  onFinish: (content: string | null) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const finished = useRef(false);
  const composing = useRef(false);
  const finishAfterComposition = useRef(false);
  const finishCallback = useRef(onFinish);
  finishCallback.current = onFinish;
  const [draft, setDraft] = useState(initial);
  const [offset, setOffset] = useState(0);
  const vertical = typography?.verticalAlign;
  const finish = (content: string) => {
    if (finished.current) return;
    finished.current = true;
    finishCallback.current(normalizeNativeText(content));
  };
  useLayoutEffect(() => {
    const editor = input.current;
    if (!editor) return;
    editor.focus({ preventScroll: true });
    const clickAway = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || editor.contains(event.target) ||
        editor.closest('.artboard')?.contains(event.target)) return;
      editor.blur();
    };
    document.addEventListener('pointerdown', clickAway, true);
    return () => document.removeEventListener('pointerdown', clickAway, true);
  }, []);
  const style = { ...nativeTypographyCss(typography), ...useAuthoredFontCss(font, draft) };
  useLayoutEffect(() => {
    const editor = input.current;
    const sample = measure.current;
    if (!editor || !sample || !vertical) return;
    const update = () => {
      const room = Math.max(0, editor.clientHeight - sample.offsetHeight);
      setOffset(vertical === 'middle' ? room / 2 : room);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(sample);
    observer.observe(editor, { box: 'border-box' });
    return () => observer.disconnect();
  }, [vertical]);
  return <>
    {vertical && <span ref={measure} dir="auto" aria-hidden="true" style={{ ...style,
      position: 'absolute', insetInline: 0, top: 0, visibility: 'hidden', pointerEvents: 'none',
      height: 'auto', alignContent: 'start' }}>{draft + (!draft || draft.endsWith('\n') ? '\u200b' : '')}</span>}
    <textarea
      ref={input}
      className="native-text-input"
      aria-label="Canvas text"
      placeholder="Type text"
      dir="auto"
      maxLength={MAX_NATIVE_TEXT_LENGTH}
      style={{ ...style, alignContent: 'start', ...(vertical ? { paddingBlockStart: offset } : {}) }}
      value={draft}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
      onChange={e => setDraft(e.currentTarget.value)}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={event => {
        composing.current = false;
        if (finishAfterComposition.current) finish(event.currentTarget.value);
      }}
      onBlur={event => {
        if (composing.current) finishAfterComposition.current = true;
        else finish(event.currentTarget.value);
      }}
      onKeyDown={event => {
        event.stopPropagation();
        if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
          event.preventDefault();
          finish(event.currentTarget.value);
        }
      }}
    />
  </>;
}
