import { useLayoutEffect, useRef, useState } from 'react';
import { useAuthoredFontCss } from './authoredFontFace';
import { NativeTextProbe } from './NativeTextLayout';
import { nativeTextPaintStyle, nativeTypographyCss, normalizeNativeText, type resolveTextFill, type TextDimensions } from './nativeTextModel';
import { rebaseNativeTextRuns, type NativeTextRange } from './nativeTextRuns';
import { NativeTextSpans } from './NativeTextSpans';
import { overlayTextRuns, rebaseStateTextRuns, type TextEditStep } from './stateTypography';
import type { NativeTextLayer } from './types';

type SelectionOffsets = NativeTextRange & { backwards?: boolean };
type DraftContent = { text: string; runs: NativeTextLayer['runs']; edits: TextEditStep[] };
export type RichTextDraft = DraftContent & { selection: NativeTextRange | null };

function inInspector(node: EventTarget | null) {
  return node instanceof Element && Boolean(node.closest('.inspector, .typography-popover, .material-select-menu'));
}

function selectionOffsets(editor: HTMLElement): SelectionOffsets | null {
  const selection = editor.ownerDocument.getSelection();
  if (!selection?.anchorNode || !selection.focusNode || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return null;
  const measure = (node: Node, offset: number) => {
    const range = editor.ownerDocument.createRange();
    range.selectNodeContents(editor);
    range.setEnd(node, offset);
    return range.toString().length;
  };
  const anchor = measure(selection.anchorNode, selection.anchorOffset);
  const focus = measure(selection.focusNode, selection.focusOffset);
  return { start: Math.min(anchor, focus), end: Math.max(anchor, focus), backwards: anchor > focus };
}

function domPoint(editor: HTMLElement, offset: number): [Node, number] {
  const walker = editor.ownerDocument.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const length = current.textContent?.length ?? 0;
    if (offset <= length) return [current, offset];
    offset -= length;
    current = walker.nextNode();
  }
  return [editor, editor.childNodes.length];
}

function restoreSelection(editor: HTMLElement, offsets: SelectionOffsets) {
  const start = domPoint(editor, offsets.start);
  const end = domPoint(editor, offsets.end);
  editor.ownerDocument.getSelection()?.setBaseAndExtent(...(offsets.backwards ? end : start), ...(offsets.backwards ? start : end));
}

function editableText(editor: HTMLElement) {
  return editor.querySelector('br, div, p') ? editor.innerText : editor.textContent ?? '';
}

export function NativeRichTextEditor({ layer, stateRuns, paint, width, height, onMeasure, onDraft, onFinish, onHistory }: {
  layer: NativeTextLayer;
  stateRuns?: NativeTextLayer['runs'];
  paint: ReturnType<typeof resolveTextFill>;
  width: number;
  height: number;
  onMeasure: (size: TextDimensions) => void;
  onDraft: (draft: RichTextDraft) => void;
  onFinish: (draft: RichTextDraft) => void;
  onHistory?: (forward: boolean) => void;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLSpanElement>(null);
  const [draft, setDraft] = useState<DraftContent>({ text: layer.text, runs: layer.runs, edits: [] });
  const live = useRef(draft);
  const selected = useRef<SelectionOffsets | null>(null);
  const composition = useRef(false);
  const composingFinish = useRef(false);
  const finished = useRef(false);
  const undo = useRef<(typeof draft)[]>([]);
  const redo = useRef<(typeof draft)[]>([]);
  const handlers = useRef({ onDraft, onFinish, onHistory });
  handlers.current = { onDraft, onFinish, onHistory };
  const previousLayer = useRef(draft);
  const painted = useRef<{ draft: typeof draft; markup: string } | null>(null);
  const [measured, setMeasured] = useState<TextDimensions>();
  const autoWidth = layer.typography?.sizing === 'auto-width';
  const autoHeight = autoWidth || layer.typography?.sizing === 'auto-height';
  const vertical = !autoHeight && layer.typography?.verticalAlign;
  const displayRuns = overlayTextRuns(draft.text, draft.runs, rebaseStateTextRuns(layer.text, draft.text, stateRuns, draft.edits), layer.font);
  const style = { ...nativeTypographyCss(layer.typography), ...useAuthoredFontCss(layer.font, draft.text),
    ...nativeTextPaintStyle(paint), ...(displayRuns?.length ? { textDecorationLine: undefined } : {}) };

  function paintSelection() {
    if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined') return;
    const field = editor.current;
    const offsets = selected.current;
    if (!field || !offsets || offsets.start === offsets.end || field.ownerDocument.activeElement === field) {
      CSS.highlights.delete('cac-text-target');
      return;
    }
    const range = field.ownerDocument.createRange();
    range.setStart(...domPoint(field, offsets.start));
    range.setEnd(...domPoint(field, offsets.end));
    CSS.highlights.set('cac-text-target', new Highlight(range));
  }

  function publish() {
    const offsets = selected.current;
    handlers.current.onDraft({ ...live.current, selection: offsets && offsets.start !== offsets.end ? offsets : null });
    paintSelection();
  }

  function update(next: typeof draft) {
    live.current = next;
    setDraft(next);
    publish();
  }

  function edit(content: string, range: NativeTextRange | undefined, caret: SelectionOffsets | null) {
    const text = normalizeNativeText(content);
    selected.current = caret;
    const before = live.current;
    if (text === before.text) { publish(); return; }
    undo.current = [...undo.current.slice(-99), before];
    redo.current = [];
    update({ text, runs: rebaseNativeTextRuns(before.text, text, before.runs, range), edits: [...before.edits, { text, range }] });
  }

  function replaceSelection(insert: string) {
    const range = (editor.current && selectionOffsets(editor.current)) ?? selected.current;
    const { text } = live.current;
    const start = range?.start ?? text.length;
    const end = range?.end ?? start;
    const caret = Math.min(normalizeNativeText(text.slice(0, start) + insert).length, 10_000);
    edit(text.slice(0, start) + insert + text.slice(end), { start, end }, { start: caret, end: caret });
  }

  function finish() {
    if (finished.current) return;
    if (composition.current) { composingFinish.current = true; return; }
    finished.current = true;
    handlers.current.onFinish({ ...live.current, selection: null });
  }

  function stepHistory(forward: boolean) {
    const next = (forward ? redo : undo).current.pop();
    if (!next) {
      handlers.current.onHistory?.(forward);
      return;
    }
    (forward ? undo : redo).current.push(live.current);
    const caret = Math.min(selected.current?.end ?? next.text.length, next.text.length);
    selected.current = { start: caret, end: caret };
    update(next);
  }

  // Project transactions such as range formatting and scrubbing update the authoritative runs.
  useLayoutEffect(() => {
    const previous = previousLayer.current;
    if (previous.text === layer.text && previous.runs === layer.runs) return;
    previousLayer.current = { text: layer.text, runs: layer.runs, edits: [] };
    undo.current = [];
    redo.current = [];
    if (layer.text !== live.current.text && selected.current) {
      const caret = Math.min(selected.current.end, layer.text.length);
      selected.current = { start: caret, end: caret };
    }
    update(previousLayer.current);
  }, [layer.text, layer.runs]);

  useLayoutEffect(() => {
    const field = editor.current;
    const sample = source.current;
    if (!field || !sample || composition.current) return;
    const markup = sample.innerHTML;
    if (painted.current?.draft === draft && painted.current.markup === markup) return;
    painted.current = { draft, markup };
    const focused = field === field.ownerDocument.activeElement;
    field.replaceChildren(...Array.from(sample.childNodes, node => node.cloneNode(true)));
    const offsets = selected.current;
    if (offsets && focused) restoreSelection(field, offsets);
    paintSelection();
  });

  useLayoutEffect(() => {
    const field = editor.current;
    if (!field) return;
    const doc = field.ownerDocument;
    let replacement: SelectionOffsets | null = null;
    const beforeInput = (event: InputEvent) => {
      if (composition.current || event.isComposing) return;
      if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
        event.preventDefault();
        stepHistory(event.inputType === 'historyRedo');
      } else if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
        event.preventDefault();
        replaceSelection('\n');
      } else replacement = selectionOffsets(field);
    };
    const input = (event: Event) => {
      if (composition.current) return;
      const content = editableText(field);
      const delta = live.current.text.length - content.length;
      if (replacement && delta > 0 && replacement.start === replacement.end && event instanceof InputEvent) {
        if (event.inputType === 'deleteContentBackward') replacement.start -= delta;
        if (event.inputType === 'deleteContentForward') replacement.end += delta;
      }
      const caret = selectionOffsets(field);
      if (caret && caret.start === caret.end && caret.end === field.textContent?.length) caret.start = caret.end = content.length;
      edit(content, replacement ?? undefined, caret);
      replacement = null;
    };
    const readSelection = () => {
      if (finished.current || composition.current || doc.activeElement !== field) return;
      const offsets = selectionOffsets(field);
      if (!offsets || offsets.start === selected.current?.start && offsets.end === selected.current?.end &&
        offsets.backwards === selected.current?.backwards) return;
      selected.current = offsets;
      publish();
    };
    const clickAway = (event: PointerEvent) => {
      if (event.target instanceof Node && !field.contains(event.target) && !inInspector(event.target)) finish();
    };
    field.addEventListener('beforeinput', beforeInput);
    field.addEventListener('input', input);
    doc.addEventListener('selectionchange', readSelection);
    doc.addEventListener('pointerdown', clickAway, true);
    field.focus({ preventScroll: true });
    return () => {
      if (typeof CSS !== 'undefined') CSS.highlights?.delete('cac-text-target');
      field.removeEventListener('beforeinput', beforeInput);
      field.removeEventListener('input', input);
      doc.removeEventListener('selectionchange', readSelection);
      doc.removeEventListener('pointerdown', clickAway, true);
    };
  }, []);

  const offset = vertical && measured ? Math.max(0, height - measured.height) / (vertical === 'middle' ? 2 : 1) : 0;
  return <>
    <span ref={source} hidden aria-hidden="true"><NativeTextSpans text={draft.text} runs={displayRuns} typography={layer.typography} /></span>
    {(autoHeight || vertical) && <NativeTextProbe text={draft.text} runs={displayRuns} typography={layer.typography}
      style={style} width={autoWidth ? undefined : width} onMeasure={size => {
        setMeasured(previous => previous?.width === size.width && previous.height === size.height ? previous : size);
        if (autoHeight) onMeasure({ width: autoWidth ? Math.max(24, size.width) : width, height: size.height });
      }} />}
    <div ref={editor} className="native-text-input" role="textbox" aria-multiline="true" aria-label="Canvas text"
      contentEditable="plaintext-only" dir="auto" style={{ ...style, alignContent: 'start', paddingBlockStart: offset }}
      onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
      onFocus={event => {
        if (selected.current && inInspector(event.relatedTarget)) restoreSelection(event.currentTarget, selected.current);
        paintSelection();
      }}
      onBlur={() => queueMicrotask(paintSelection)}
      onDragOver={event => event.preventDefault()} onDrop={event => event.preventDefault()}
      onPaste={event => { event.preventDefault(); replaceSelection(event.clipboardData.getData('text/plain')); }}
      onCompositionStart={() => { composition.current = true; }}
      onCompositionEnd={event => {
        composition.current = false;
        edit(editableText(event.currentTarget), selected.current ?? undefined, selectionOffsets(event.currentTarget));
        if (composingFinish.current) finish();
      }}
      onKeyDown={event => {
        event.stopPropagation();
        if (composition.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        const modifier = event.ctrlKey || event.metaKey;
        if (event.key === 'Escape' || modifier && event.key === 'Enter') { event.preventDefault(); finish(); }
        if (modifier && (event.key.toLowerCase() === 'z' || event.key.toLowerCase() === 'y')) {
          event.preventDefault();
          stepHistory(event.key.toLowerCase() === 'y' || event.shiftKey);
        }
      }} />
  </>;
}
