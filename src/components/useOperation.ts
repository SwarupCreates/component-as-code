import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export const MAJOR_LOADING_MS = 1000;

type Status = 'idle' | 'loading' | 'completing' | 'success' | 'error' | 'cancelled';
type State = { status: Status; error?: string };

// Wait from the first frame, concurrently with the work. Aborting clears both
// scheduling handles even when the underlying browser API cannot be cancelled.
function presentation(signal: AbortSignal, ms: number) {
  if (!ms) return Promise.resolve();
  return new Promise<void>(resolve => {
    let timer: number | undefined;
    const frame = requestAnimationFrame(() => { timer = window.setTimeout(resolve, ms); });
    signal.addEventListener('abort', () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

export function useOperation(exclusive = false) {
  const [state, setState] = useState<State>({ status: 'idle' });
  const current = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => current.current?.abort(), []);
  const cancel = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setState({ status: 'cancelled' });
  }, []);
  const run = useCallback(async <T,>(work: (signal: AbortSignal) => T | Promise<T>,
    reveal: (value: T) => void, minimum = 0, completion = 0) => {
    if (exclusive && current.current && !current.current.signal.aborted) return;
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    setState({ status: 'loading' });
    const visible = presentation(signal, Math.max(0, minimum-completion));
    try {
      const aborted = new Promise<never>((_,reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      const value = await Promise.race([work(signal), aborted]);
      await visible;
      if (signal.aborted) return;
      if (completion) {
        setState({ status: 'completing' });
        await presentation(signal, completion);
        if (signal.aborted) return;
      }
      reveal(value);
      setState({ status: 'success' });
    } catch (cause) {
      if (signal.aborted) return;
      controller.abort();
      setState({ status: 'error', error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      if (current.current === controller) current.current = null;
    }
  }, [exclusive]);
  return { ...state, busy: state.status === 'loading' || state.status === 'completing', run, cancel };
}
