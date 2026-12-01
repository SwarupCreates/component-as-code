import { renderExport } from './render';
import type { PreviewSource } from './compile';

const root = document.getElementById('preview')!;

function status(message: string) {
  root.setAttribute('role', 'alert');
  root.textContent = message;
}

function start() {
  if (window.origin !== 'null' || window.top !== window.self || !/^https?:$/.test(location.protocol)) {
    status('Preview is unavailable. Serve this page with its required HTTP sandbox header.');
    return;
  }
  const editor = window.opener;
  const id = location.hash.slice(1);
  window.opener = null;
  if (!editor || !id || window.opener !== null) {
    status('Open a fresh preview from the Playground export dialog.');
    return;
  }

  const channel = new MessageChannel();
  const timeout = window.setTimeout(() => {
    channel.port1.close();
    status('Preview expired. Open a fresh preview from the Playground.');
  }, 25_000);
  channel.port1.onmessage = async (event: MessageEvent<PreviewSource>) => {
    clearTimeout(timeout);
    channel.port1.close();
    try {
      const source = event.data;
      if (typeof source?.code !== 'string' || typeof source.componentName !== 'string') {
        throw new Error('The export is incomplete. Open a fresh preview.');
      }
      document.title = source.componentName + ' · Component preview';
      await renderExport(root, source);
    } catch (error) {
      status(error instanceof Error ? error.message : 'Preview failed to start.');
    }
  };
  // location.origin identifies the hosting URL. window.origin above verifies
  // the opaque security origin assigned by the browser's HTTP sandbox.
  editor.postMessage({ previewReady: id }, new URL(location.href).origin, [channel.port2]);
}

start();
