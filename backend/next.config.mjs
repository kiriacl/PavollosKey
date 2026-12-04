import process from 'node:process';
import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
const central = new URL('../.env.local', import.meta.url);
if (existsSync(central)) process.loadEnvFile(fileURLToPath(central));
export default {
  turbopack: { root: fileURLToPath(new URL('./', import.meta.url)) },
};
