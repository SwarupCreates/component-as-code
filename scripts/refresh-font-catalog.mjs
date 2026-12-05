import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const url = 'https://fonts.google.com/metadata/fonts';
const input = process.argv[2];
const raw = input ? await readFile(input, 'utf8') : await fetch(url, { signal: AbortSignal.timeout(30000) }).then(response => {
  if (!response.ok) throw new Error('Google Fonts metadata request failed: ' + response.status);
  return response.text();
});
const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
try {
  const { googleDirectory } = await vite.ssrLoadModule('/src/playground/fontMetadata.ts');
  const families = googleDirectory(JSON.parse(raw.replace(/^\)\]\}'\s*/, '')));
  if (families.length < 1000) throw new Error('Expected the complete Google Fonts directory');
  families.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  await writeFile(new URL('../public/font-catalog.v1.json', import.meta.url), JSON.stringify({
    version: 1,
    source: url,
    families,
  }) + '\n');
  console.log('Wrote ' + families.length + ' Google Fonts family records');
} finally {
  await vite.close();
}
