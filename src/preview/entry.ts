import { renderExport } from './render';
import type { PreviewSource } from './compile';
import { validLocalFontPayload } from '../playground/localFontExport';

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
      let size = 0;
      const fonts = Array.isArray(source.fonts) ? source.fonts.slice(0, 8) : [];
      for (const payload of fonts) {
        const bytes = payload?.bytes;
        if (!(bytes instanceof ArrayBuffer) || size + bytes.byteLength > 32 * 1024 * 1024 ||
          !validLocalFontPayload(payload) || !source.code.includes(payload.font.alias)) continue;
        size += bytes.byteLength;
        const { alias, style, weight } = payload.font;
        try { document.fonts.add(await new FontFace(alias, bytes, { style, weight }).load()); }
        catch { /* A malformed or unsupported face leaves the generated fallback in place. */ }
      }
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
