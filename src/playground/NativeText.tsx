import { useLayoutEffect, useRef, useState } from 'react';
import { useAuthoredFontCss } from './authoredFontFace';
import type { NativeTextAnimation, NativeTextFont, NativeTextRun, NativeTextTypography } from './types';
import { nativeTextAnimationCss, segmentNativeText } from './nativeTextAnimation';
import { MAX_NATIVE_TEXT_LENGTH, nativeTextPaintStyle, nativeTypographyCss, normalizeNativeText, normalizeNativeTypography, type resolveTextFill, type TextDimensions } from './nativeTextModel';
import { NativeTextProbe } from './NativeTextLayout';
import { rebaseNativeTextRuns } from './nativeTextRuns';
import { NativeTextSpans } from './NativeTextSpans';

export function NativeText({ text, font, typography, runs, paint, animation, triggerKey, transition }: {
  text: string; font?: NativeTextFont; typography?: NativeTextTypography; runs?: NativeTextRun[];
  paint: ReturnType<typeof resolveTextFill>;
  animation?: NativeTextAnimation; triggerKey?: number; transition?: string;
}) {
  const t = normalizeNativeTypography(typography);
  const animatedLayout = transition && (t.sizing === 'auto-width' || t.sizing === 'auto-height') ? {
    width: t.sizing === 'auto-width' ? 'max-content' : '100%', height: 'auto',
    position: 'absolute' as const, left: '50%', top: '50%', translate: '-50% -50%',
  } : {};
  const lineHeight = t.lineHeightUnit === 'auto' ? 'normal' : t.lineHeightUnit === 'px' ? t.lineHeight + 'px'
    : (t.lineHeight * t.size / (t.lineHeightUnit === 'percent' ? 100 : 1)) + 'px';
  const style = { ...nativeTypographyCss(typography), ...(transition ? { lineHeight } : {}), ...animatedLayout,
    transition, ...useAuthoredFontCss(font, text, Boolean(transition)), ...nativeTextPaintStyle(paint),
    ...(runs?.length ? { textDecorationLine: undefined } : {}) };
  if (!animation || animation.effect === 'none') return <span dir="auto" data-native-text style={style}>
    <NativeTextSpans text={text} runs={runs} typography={typography} transition={transition} />
  </span>;
  const tokens = segmentNativeText(text, animation);
  let position = 0;
  return <>
    <style>{nativeTextAnimationCss}</style>
    <span key={triggerKey} dir="auto" data-native-text data-text-animation={animation.effect} aria-label={text} style={style}>
      {tokens.map((item, i) => {
        const start = position;
        position += item.text.length;
        return <span key={i} aria-hidden="true" className={'cac-native-text-unit ' + item.effect}
        style={{ animationDelay: item.delay + 'ms' }}>
        <span className="cac-native-text-actual"><NativeTextSpans text={text} runs={runs} typography={typography} transition={transition}
          start={start} end={position} /></span>
        {item.decoyA && <><span aria-hidden="true" className="cac-native-text-decoy a" data-cac-decoy={item.decoyA} />
          <span aria-hidden="true" className="cac-native-text-decoy b" data-cac-decoy={item.decoyB} /></>}
      </span>;
      })}
    </span>
  </>;
}

export function NativeTextEditor({ initial, runs, font, typography, color, width, height, onMeasure, onFinish }: {
  initial: string;
  runs?: NativeTextRun[];
  font?: NativeTextFont;
  typography?: NativeTextTypography;
  color?: string;
  width?: number;
  height?: number;
  onMeasure?: (size: TextDimensions) => void;
  onFinish: (content: string | null, size?: TextDimensions, updatedRuns?: NativeTextRun[]) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const measured = useRef<TextDimensions>(null);
  const finished = useRef(false);
  const composing = useRef(false);
  const finishAfterComposition = useRef(false);
  const finishCallback = useRef(onFinish);
  finishCallback.current = onFinish;
  const edits = useRef({ text: initial, runs });
  const inputRange = useRef<{ start: number; end: number; inputType: string }>(null);
  const [draft, setDraft] = useState(initial);
  const [offset, setOffset] = useState(0);
  const autoWidth = typography?.sizing === 'auto-width';
  const autoHeight = autoWidth || typography?.sizing === 'auto-height';
  const vertical = autoHeight ? undefined : typography?.verticalAlign;
  function updateRuns(content: string) {
    const text = normalizeNativeText(content);
    const before = edits.current;
    const range = inputRange.current;
    inputRange.current = null;
    if (before.text === text || !runs) return;
    const removed = before.text.length - text.length;
    if (range && range.start === range.end && removed > 0) {
      if (range.inputType === 'deleteContentBackward') range.start -= removed;
      if (range.inputType === 'deleteContentForward') range.end += removed;
    }
    edits.current = { text, runs: rebaseNativeTextRuns(before.text, text, before.runs, range ?? undefined) };
  }
  const finish = (content: string) => {
    if (finished.current) return;
    finished.current = true;
    updateRuns(content);
    finishCallback.current(normalizeNativeText(content), measured.current ?? undefined, edits.current.runs);
  };
  useLayoutEffect(() => {
    const editor = input.current;
    if (!editor) return;
    editor.focus({ preventScroll: true });
    const rememberRange = (event: InputEvent) => {
      if (runs?.length && !composing.current && !event.isComposing && !event.inputType.startsWith('history')) {
        inputRange.current = { start: editor.selectionStart, end: editor.selectionEnd, inputType: event.inputType };
      }
    };
    const clickAway = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || editor.contains(event.target) ||
        editor.closest('.artboard')?.contains(event.target)) return;
      editor.blur();
    };
    document.addEventListener('pointerdown', clickAway, true);
    editor.addEventListener('beforeinput', rememberRange);
    return () => {
      editor.removeEventListener('beforeinput', rememberRange);
      document.removeEventListener('pointerdown', clickAway, true);
    };
  }, []);
  const style = { ...nativeTypographyCss(typography), ...useAuthoredFontCss(font, draft), ...(color ? { color } : {}) };
  function updateSize(size: TextDimensions) {
    measured.current = size;
    if (autoHeight) onMeasure?.({ width: autoWidth ? Math.max(24, size.width) : width ?? size.width, height: size.height });
    if (vertical) {
      const room = Math.max(0, (height ?? input.current?.clientHeight ?? 0) - size.height);
      setOffset(vertical === 'middle' ? room / 2 : room);
    }
  }
  useLayoutEffect(() => {
    if (measured.current) updateSize(measured.current);
  }, [height, vertical]);
  return <>
    {(autoHeight || vertical) && <NativeTextProbe text={draft} style={style}
      width={autoWidth ? undefined : width ?? '100%'} onMeasure={updateSize} />}
    <textarea
      ref={input}
      className="native-text-input"
      aria-label="Canvas text"
      placeholder="Type text"
      dir="auto"
      wrap={autoWidth ? 'off' : undefined}
      maxLength={MAX_NATIVE_TEXT_LENGTH}
      style={{ ...style, alignContent: 'start', ...(vertical ? { paddingBlockStart: offset } : {}) }}
      value={draft}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
      onChange={e => {
        setDraft(e.currentTarget.value);
        if (!composing.current) updateRuns(e.currentTarget.value);
      }}
      onCompositionStart={event => {
        composing.current = true;
        const { selectionStart, selectionEnd } = event.currentTarget;
        inputRange.current = { start: selectionStart, end: selectionEnd, inputType: 'insertCompositionText' };
      }}
      onCompositionEnd={event => {
        composing.current = false;
        updateRuns(event.currentTarget.value);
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
