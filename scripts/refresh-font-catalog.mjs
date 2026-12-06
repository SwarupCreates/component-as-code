import { createHash, randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const source = 'https://fonts.google.com/metadata/fonts';
const [input, output] = process.argv.slice(2);
const destination = output
  ? resolve(output)
  : fileURLToPath(new URL('../public/font-catalog.v1.json', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function refresh() {
  const response = input ? null : await fetch(source, { signal: AbortSignal.timeout(30000) });
  if (response && !response.ok) throw new Error('Google Fonts metadata returned HTTP ' + response.status);
  const raw = response ? await response.text() : await readFile(input, 'utf8');
  const metadata = JSON.parse(raw.replace(/^\uFEFF/, '').replace(/^\)\]\}'\s*/, ''));
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  let families;
  let sourceCount;
  try {
    const { googleDirectory, googleDirectoryRows } = await vite.ssrLoadModule('/src/playground/fontMetadata.ts');
    families = googleDirectory(metadata);
    sourceCount = googleDirectoryRows(metadata).length;
  } finally {
    await vite.close();
  }

  if (families.length < 1000 || families.length !== sourceCount ||
    new Set(families.map(family => family.name.toLowerCase())).size !== families.length) {
    throw new Error('Expected the complete Google Fonts directory with uniquely identifiable families');
  }
  families.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const retrievedAt = response ? new Date().toISOString() : undefined;
  const bytes = Buffer.from(JSON.stringify({
    version: 1,
    source,
    revision: sha256(raw),
    ...(retrievedAt ? { retrievedAt } : {}),
    families,
  }) + '\n');
  const temporary = destination + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, destination);
  } finally {
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
  console.log(JSON.stringify({
    destination,
    source,
    sourceRevision: sha256(raw),
    ...(retrievedAt ? { retrievedAt } : { importedAt: new Date().toISOString() }),
    families: families.length,
    variableFamilies: families.filter(family => family.axes.length).length,
    bytes: bytes.length,
    gzipBytes: gzipSync(bytes).length,
    sha256: sha256(bytes),
  }, null, 2));
}

refresh().catch(error => {
  console.error('Font catalog refresh failed: ' + (error.cause?.message ?? error.message));
  process.exitCode = 1;
});
