// Test-only launch of the real opaque-origin page. The app has no launch action.
export async function launchExportFixture(page) {
  const source = page.locator('.export-code-box code');
  await source.waitFor();
  const legacy = page.getByRole('button', { name: 'Preview in New Tab', exact: true });
  if (await legacy.isVisible()) {
    await legacy.click();
    return;
  }
  await page.evaluate(async () => {
    const code = document.querySelector('.export-code-box code').textContent;
    const title = document.querySelector('#export-modal-title').textContent;
    const componentName = /^Export (?:— )?(.+)\.(?:tsx|jsx)$/.exec(title)?.[1];
    if (!componentName) throw new Error('The generated source needs an export filename.');
    const ids = [...new Set([...code.matchAll(/CAC Local ([a-f0-9]{32})/g)].map(match => match[1]))].slice(0, 8);
    const fonts = [];
    if (ids.length) {
      const assets = await new Promise((resolve, reject) => {
        const request = indexedDB.open('cac-local-fonts', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('faces', { keyPath: 'id' });
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const read = db.transaction('faces').objectStore('faces').getAll();
          read.onerror = () => { db.close(); reject(read.error); };
          read.onsuccess = () => { db.close(); resolve(read.result); };
        };
      });
      for (const { id, bytes, font } of assets) {
        if (!ids.includes(id)) continue;
        const axis = font.metadata?.axes.find(item => item.tag === 'wght');
        const weight = axis && axis.min >= 1 && axis.max <= 1000 ? `${axis.min} ${axis.max}` : String(font.weight);
        fonts.push({ bytes, font: { ...font.localAsset, family: font.family, alias: 'CAC Local ' + id,
          fileName: `cac-${id}.${font.localAsset.format}`, style: font.style, weight } });
      }
    }
    const id = crypto.randomUUID();
    const url = new URL('export-preview.html', location.href);
    url.hash = id;
    const tab = window.open(url, '_blank');
    if (!tab) throw new Error('Fixture could not open the isolated preview.');
    function receive(event) {
      if (event.source !== tab || event.origin !== 'null' || event.data?.previewReady !== id || event.ports.length !== 1) return;
      window.removeEventListener('message', receive);
      clearTimeout(timeout);
      const [port] = event.ports;
      port.postMessage({ componentName, code, fonts }, fonts.map(font => font.bytes));
      port.close();
    }
    window.addEventListener('message', receive);
    const timeout = setTimeout(() => window.removeEventListener('message', receive), 25000);
  });
}
