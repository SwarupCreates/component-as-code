import type { PreviewSource } from './compile';

// Keep the export in memory. Only the one-time request ID travels in the URL.
export function launchPreview(source: PreviewSource, onError: (message: string) => void) {
  const id = crypto.randomUUID();
  const url = new URL(import.meta.env.BASE_URL + 'export-preview.html', location.origin);
  url.hash = id;
  const tab = window.open(url, '_blank');
  if (!tab) {
    onError('Allow a new tab for Component as Code, then try Preview again.');
    return;
  }

  function receive(event: MessageEvent) {
    if (event.source !== tab || event.origin !== 'null' ||
        event.data?.previewReady !== id || event.ports.length !== 1) return;
    cleanup();
    const [port] = event.ports;
    port.postMessage(source);
    port.close();
  }
  function cleanup() {
    window.removeEventListener('message', receive);
    window.clearTimeout(timeout);
  }
  window.addEventListener('message', receive);
  const timeout = window.setTimeout(() => {
    cleanup();
    onError('The preview could not start. Check the new tab for details and try again.');
  }, 30_000);
}
