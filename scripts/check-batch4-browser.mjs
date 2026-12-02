import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';
import { checkNativePaths } from './check-native-path-browser.mjs';
import { checkStrokeTrim } from './check-stroke-trim-browser.mjs';
import { checkPathMorph } from './check-path-morph-browser.mjs';
import { checkNativePaint } from './check-native-paint-browser.mjs';

const site = await preview({ preview: { host: '127.0.0.1', port: 0 } });
try {
  const origin = 'http://127.0.0.1:' + site.httpServer.address().port;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      await checkNativePaths(browser, origin, { layerTiming: true });
      console.log('Passed Batch 4A timing controls, persisted overrides and independent opacity in ' + engine.name());
      await checkStrokeTrim(browser, origin);
      await checkPathMorph(browser, origin);
      await checkNativePaint(browser, origin);
    } finally {
      await browser.close();
    }
  }
} finally {
  await site.close();
}
