import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, webkit } from 'playwright-core';
import { preview } from 'vite';

const base = process.env.CAC_QA_BUILD_BASE || '/';
const server = await preview({
  base,
  build: { outDir: process.env.CAC_QA_BUILD_DIR || 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
const manifestUrl = origin + base + 'version.json';
const savedKey = 'cac.saved-components.v1';

try {
  const manifest = await fetch(manifestUrl).then(response => response.json());
  assert.match(manifest.buildId, /^[a-f0-9-]{36}$/);
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(10000);
      let buildId = manifest.buildId;
      await page.route(/^https?:\/\//, route => route.request().url().startsWith(origin + '/') ? route.fallback() : route.abort());
      await page.route(manifestUrl, route => route.fulfill({ json: { buildId } }));
      const matched = page.waitForResponse(manifestUrl);
      await page.goto(origin + base + '#playground');
      await matched;
      await page.locator('.cac-startup').waitFor({state:'hidden'});
      await page.locator('.artboard').waitFor();
      const update = page.getByRole('complementary', { name: 'App update' });
      assert.equal(await update.count(), 0);
      const rename = async name => {
        await page.getByRole('button', { name: /File name:/ }).click();
        const title = page.getByRole('textbox', { name: 'Component file name' });
        await title.fill(name);
        await title.press('Enter');
      };
      const detect = async () => {
        buildId = randomUUID();
        await page.evaluate(() => window.dispatchEvent(new Event('online')));
        await update.waitFor();
      };
      await page.getByRole('button', { name: /File name:/ }).click();
      const draft=page.getByRole('textbox',{name:'Component file name'});
      await draft.fill('Before update');
      const started=await page.evaluate(()=>performance.timeOrigin);
      await detect();
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      assert.equal(await draft.inputValue(),'Before update');
      assert.equal(await page.evaluate(()=>performance.timeOrigin),started);
      await draft.press('Enter');
      await page.locator('.save-status[data-save-status="saved"]').waitFor();
      await update.getByRole('button', { name: 'Later' }).click();
      await update.waitFor({ state: 'detached' });
      await detect();
      await page.evaluate(async key => {
        localStorage.setItem('cac-update-preservation-test', 'preferences');
        await new Promise((resolve, reject) => {
          const request = indexedDB.open('cac-update-preservation-test', 1);
          request.onupgradeneeded = () => request.result.createObjectStore('assets');
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction('assets', 'readwrite');
            transaction.objectStore('assets').put(new Uint8Array([1, 2, 3]), 'bytes');
            transaction.oncomplete = () => { db.close(); resolve(); };
            transaction.onerror = () => reject(transaction.error);
          };
        });
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(name, value) {
          if (name === key) throw new DOMException('Full', 'QuotaExceededError');
          return write.call(this, name, value);
        };
        window.restoreWorkspaceWrite = () => { Storage.prototype.setItem = write; };
      }, savedKey);
      await rename('Preserved edit');
      await page.locator('.save-status[data-save-status="error"]').waitFor();
      const reload = update.getByRole('button', { name: 'Save and reload' });
      await reload.click();
      await update.getByRole('alert').filter({ hasText: 'could not be saved' }).waitFor();
      await page.evaluate(() => window.restoreWorkspaceWrite());
      buildId = manifest.buildId;
      await Promise.all([page.waitForEvent('load'), reload.click()]);
      await page.getByRole('button', { name: /File name: Preserved edit/ }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('cac-update-preservation-test')), 'preferences');
      assert.deepEqual(await page.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('cac-update-preservation-test', 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const access = db.transaction('assets').objectStore('assets').get('bytes');
          access.onerror = () => reject(access.error);
          access.onsuccess = () => { db.close(); resolve(Array.from(access.result)); };
        };
      })), [1, 2, 3]);
      console.log(engine.name() + ': deployment notice, dismiss, blocked reload, saved project and storage preservation passed');
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
