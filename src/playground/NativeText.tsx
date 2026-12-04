import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadNativeGoogleFont, nativeTextFontCss, nativeTextFontStack } from './googleFonts';
import type { NativeTextAnimation, NativeTextFont, NativeTextTypography } from './types';
import { nativeTextAnimationCss, segmentNativeText } from './nativeTextAnimation';
import { MAX_NATIVE_TEXT_LENGTH, nativeTypographyCss, normalizeNativeText } from './nativeTextModel';

export function NativeText({ text, font, typography, animation, triggerKey }: {
  text: string; font?: NativeTextFont; typography?: NativeTextTypography;
  animation?: NativeTextAnimation; triggerKey?: number;
}) {
  useEffect(() => { nativeTextFontStack(font, text).forEach(loadNativeGoogleFont); }, [font, text]);
  const style = { ...nativeTypographyCss(typography), ...nativeTextFontCss(font, text) };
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
  const finished = useRef(false);
  const [draft, setDraft] = useState(initial);
  useLayoutEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { nativeTextFontStack(font, draft).forEach(loadNativeGoogleFont); }, [font, draft]);
  const finish = (content: string | null) => {
    if (finished.current) return;
    finished.current = true;
    onFinish(content === null ? null : normalizeNativeText(content));
  };
  return <textarea
    ref={input}
    className="native-text-input"
    aria-label="Canvas text"
    placeholder="Type text"
    dir="auto"
    maxLength={MAX_NATIVE_TEXT_LENGTH}
    style={{ ...nativeTypographyCss(typography), ...nativeTextFontCss(font, draft) }}
    value={draft}
    onPointerDown={e => e.stopPropagation()}
    onClick={e => e.stopPropagation()}
    onChange={e => setDraft(e.currentTarget.value)}
    onBlur={e => finish(e.currentTarget.value)}
    onKeyDown={e => {
      if (e.nativeEvent.isComposing) return;
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === 'Escape' ? null : e.currentTarget.value);
      }
    }}
  />;
}
