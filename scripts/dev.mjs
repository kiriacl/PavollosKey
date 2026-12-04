import './setup.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
for (const port of [3001, 5173]) {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', () => reject(new Error(`Porta ${port} ocupada. Encerre o serviço que a utiliza e tente novamente.`)));
    probe.listen(port, () => probe.close(resolve));
  });
}
const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.exitCode !== null || !child.pid) continue;
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } else child.kill();
  }
}
for (const [folder, executable, args] of [
  ['backend', 'next/dist/bin/next', ['dev', '--port', '3001']],
  ['frontend', 'vite/bin/vite.js', ['--host', 'localhost', '--port', '5173', '--strictPort']],
]) {
  const child = spawn(process.execPath, [fileURLToPath(new URL(`${folder}/node_modules/${executable}`, root)), ...args], {
    cwd: fileURLToPath(new URL(folder + '/', root)), stdio: 'inherit',
  });
  children.push(child);
  child.on('error', error => { console.error(error.message); stop(1); });
  child.on('exit', code => { if (!stopping) stop(code ?? 1); });
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
