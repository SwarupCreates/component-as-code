import type { NativeTextAnimation } from './types';

export const DEFAULT_NATIVE_TEXT_ANIMATION: NativeTextAnimation = { effect: 'none', unit: 'character', delay: 45 };

export function normalizeNativeTextAnimation(input: unknown): NativeTextAnimation {
  const a = input && typeof input === 'object' ? input as Partial<NativeTextAnimation> : {};
  return {
    effect: a.effect === 'typewriter' || a.effect === 'stagger' || a.effect === 'scramble' ? a.effect : 'none',
    unit: a.unit === 'word' || a.unit === 'line' ? a.unit : 'character',
    delay: typeof a.delay === 'number' && Number.isFinite(a.delay) ? Math.min(500, Math.max(0, a.delay)) : 45,
  };
}

// Do not put independently animated elements inside connected or complex-script words.
const complexScript = /[\p{Script=Arabic}\p{Script=Bengali}\p{Script=Devanagari}\p{Script=Hebrew}\p{Script=Thai}\p{Script=Tamil}\p{Script=Sinhala}\p{Script=Myanmar}\p{Script=Khmer}\p{Script=Gujarati}\p{Script=Gurmukhi}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Telugu}\p{Script=Oriya}]/u;
export const requiresWholeWords = (value: string) => complexScript.test(value);

type Unit = { text: string; effect: 'none' | 'stagger' | 'typewriter' | 'scramble'; delay: number; decoyA?: string; decoyB?: string };

function masked(value: string, offset: number): string {
  return value.replace(/[A-Za-z0-9]/g, (char, index: number) =>
    'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'[(char.charCodeAt(0) + index * 7 + offset) % 34] ?? 'X',
  );
}

export function segmentNativeText(text: string, value: NativeTextAnimation): Unit[] {
  const a = normalizeNativeTextAnimation(value);
  let units: string[];
  if (a.unit === 'line') units = text.split(/(\n)/);
  else if (a.unit === 'character' && !requiresWholeWords(text) && typeof Intl.Segmenter === 'function') {
    units = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), item => item.segment);
  } else units = text.split(/(\s+)/u);
  // Bound generated markup and never omit the remainder of long text.
  if (units.length > 300) units = [...units.slice(0, 299), units.slice(299).join('')];
  let offset = 0;
  return units.filter(Boolean).map(unit => {
    const whitespace = /^\s+$/u.test(unit);
    const delay = Math.min(10_000, offset * a.delay);
    if (whitespace || a.effect === 'none') return { text: unit, effect: 'none', delay: 0 };
    offset += 1;
    if (a.effect === 'scramble' && /^[\x20-\x7e]+$/u.test(unit) && /[A-Za-z0-9]/u.test(unit)) {
      return { text: unit, effect: 'scramble', delay, decoyA: masked(unit, 3), decoyB: masked(unit, 17) };
    }
    return { text: unit, effect: a.effect === 'scramble' ? 'typewriter' : a.effect, delay };
  });
}

export const nativeTextAnimationCss = `
@keyframes cac-native-reveal {from{opacity:0}to{opacity:1}}
@keyframes cac-native-deco-a {0%,44%{opacity:.62}45%,100%{opacity:0}}
@keyframes cac-native-deco-b {0%,44%{opacity:0}45%,99%{opacity:.62}100%{opacity:0}}
.cac-native-text-unit.stagger {animation:cac-native-reveal 260ms ease-out both}
.cac-native-text-unit.typewriter {animation:cac-native-reveal 1ms steps(1,end) both}
.cac-native-text-unit.scramble {position:relative}
.cac-native-text-unit.scramble .cac-native-text-actual {animation:cac-native-reveal 240ms steps(1,end) both;animation-delay:inherit}
.cac-native-text-decoy {position:absolute;inset-inline-start:0;top:0;pointer-events:none;animation-delay:inherit!important}
.cac-native-text-decoy::before {content:attr(data-cac-decoy)}
.cac-native-text-decoy.a {animation:cac-native-deco-a 240ms steps(1,end) both}
.cac-native-text-decoy.b {animation:cac-native-deco-b 240ms steps(1,end) both}
@media(prefers-reduced-motion:reduce) {
 .cac-native-text-unit,.cac-native-text-unit .cac-native-text-actual {animation:none!important;opacity:1!important}
 .cac-native-text-decoy {display:none!important}
}
`;
