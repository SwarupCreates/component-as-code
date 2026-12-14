import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const command = process.argv[2];
if (!['dev', 'build'].includes(command)) throw Error('Expected dev or build');
const root = fileURLToPath(new URL('../', import.meta.url));
const cargo = process.env.CARGO_HOME ?? join(homedir(), '.cargo');
process.env.PATH += delimiter + join(cargo, 'bin');
const args = [join(root, 'node_modules/@tauri-apps/cli/tauri.js'), command];
let server;
if (command === 'dev') {
  const origin = 'http://127.0.0.1:4317';
  const response = await fetch(origin, { redirect: 'manual' }).catch(() => null);
  if (response) {
    if (!response.ok || !(await response.text()).includes('data-cac-theme-init')) {
      throw Error('Port 4317 is occupied by a different application');
    }
  } else {
    const { createServer } = await import('vite');
    server = await createServer({ server: { host: '127.0.0.1', port: 4317, strictPort: true } });
    await server.listen();
  }
} else {
  args.push('--', '--locked');
}
try {
  const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' });
  process.exitCode = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', code => resolve(code ?? 1));
  });
} finally {
  await server?.close();
}
