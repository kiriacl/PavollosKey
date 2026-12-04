import { existsSync, copyFileSync, readFileSync, appendFileSync } from 'node:fs';
const target = new URL('../.env.local', import.meta.url);
const example = new URL('../.env.example', import.meta.url);
if (!existsSync(target)) copyFileSync(example, target);
const current = readFileSync(target, 'utf8');
for (const line of readFileSync(example, 'utf8').split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line))) {
  const key = line.split('=')[0];
  if (!new RegExp(`^${key}=`, 'm').test(current)) {
    const legacy = key.startsWith('SUPABASE_') && current.match(new RegExp(`^NEXT_PUBLIC_${key}=(.*)$`, 'm'));
    appendFileSync(target, `\n${legacy ? key + '=' + legacy[1] : line}\n`);
  }
}
console.log('Ambiente preparado em .env.local na raiz; valores existentes preservados.');
