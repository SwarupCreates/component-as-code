import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { build } from 'vite';

export async function buildStarter(archive, engine, format) {
  const cache = path.resolve('node_modules/.cache');
  await mkdir(cache, { recursive: true });
  const root = await mkdtemp(path.join(cache, 'cac-vector-' + engine + '-' + format + '-'));
  await extractStarter(archive, root);
  await build({ root, logLevel: 'error' });
  return root;
}

export async function extractStarter(archive, root) {
  let entries = 0;
  for (let offset = 0; archive.readUInt32LE(offset) === 0x04034b50;) {
    const size = archive.readUInt32LE(offset + 18);
    const nameLength = archive.readUInt16LE(offset + 26);
    const extraLength = archive.readUInt16LE(offset + 28);
    const name = archive.toString('utf8', offset + 30, offset + 30 + nameLength);
    const data = offset + 30 + nameLength + extraLength;
    const target = path.resolve(root, name);
    assert.ok(target.startsWith(root + path.sep), 'ZIP entry outside the target directory');
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, archive.subarray(data, data + size));
    offset = data + size;
    entries++;
  }
  assert.ok(entries >= 6);
}
