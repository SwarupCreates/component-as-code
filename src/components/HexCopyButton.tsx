import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

export function HexCopyButton({ label, value, compact }: { label: string; value?: string; compact?: boolean }) {
  const [status, setStatus] = useState<'copied' | 'error'>();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const message = status === 'copied' ? 'HEX copied' : status === 'error'
    ? 'Clipboard access is unavailable. Select and copy the HEX value manually.' : '';

  async function copy() {
    if (!value) return;
    window.clearTimeout(timer.current);
    setStatus(undefined);
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus(undefined), 1800);
  }

  return <>
    <button type="button" className={'hex-copy-btn' + (compact ? ' is-compact' : '')}
      aria-label={`Copy ${label} HEX`} title={message || 'Copy HEX'} disabled={!value}
      data-copy-status={status} onPointerDown={event => event.preventDefault()} onClick={copy}>
      <Icon name={status === 'copied' ? 'check' : status === 'error' ? 'error' : 'copy'} size="compact" />
    </button>
    <span className="sr-only" role="status">{message}</span>
  </>;
}
