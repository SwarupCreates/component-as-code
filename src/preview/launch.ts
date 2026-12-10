import type { PreviewSource } from './compile';

// Keep the export in memory. Only the one-time request ID travels in the URL.
export function launchPreview(source: PreviewSource, onError: (message: string) => void, fontPayload?: Promise<PreviewSource['fonts']>) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  const url = new URL(import.meta.env.BASE_URL + 'export-preview.html', location.origin);
  url.hash = id;
  const tab = window.open(url, '_blank');
  if (!tab) {
    onError('Allow a new tab for Component as Code, then try Preview again.');
    return;
  }

  async function receive(event: MessageEvent) {
    if (event.source !== tab || event.origin !== 'null' ||
        event.data?.previewReady !== id || event.ports.length !== 1) return;
    cleanup();
    const [port] = event.ports;
    try {
      const fonts = await fontPayload;
      port.postMessage({ componentName: source.componentName, code: source.code, fonts },
        fonts?.map(font => font.bytes) ?? []);
    } catch { onError('Could not open the preview with its local fonts.'); }
    finally { port.close(); }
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
