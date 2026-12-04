import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
const envFile = new URL('../.env.local', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(fileURLToPath(envFile));
try {
  const url = new URL(process.env.SUPABASE_URL || '');
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('SUPABASE_URL deve ser a URL base HTTP(S) do projeto.');
  if (!key?.startsWith('sb_publishable_')) throw new Error('Preencha SUPABASE_PUBLISHABLE_KEY com a chave pública sb_publishable_.');
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const auth = await fetch(new URL('/auth/v1/settings', url), { headers, signal: AbortSignal.timeout(15000) });
  if (!auth.ok) throw new Error(`Supabase Auth recusou a configuração (HTTP ${auth.status}). Confira URL e chave pública.`);
  console.log('Supabase Auth conectado; chave pública aceita.');
  // A raiz OpenAPI exige chave secreta no gateway atual; não a solicite.
  // limit=0 verifica o transporte sem obter dados de colaboradores.
  const schema = await fetch(new URL('/rest/v1/usuarios?select=id&limit=0', url), { headers, signal: AbortSignal.timeout(15000) });
  if (!schema.ok) {
    const detail = await schema.json().catch(() => ({}));
    if (detail.code === '42501') {
      console.log('Data API respondeu com acesso anônimo restrito (42501), compatível com as políticas existentes. Confirme as migrations e teste o login com perfil ativo.');
      process.exit(0);
    }
    throw new Error(`Data API recusou a consulta (HTTP ${schema.status}, código ${detail.code ?? 'não informado'}). Confira schemas expostos, grants e chave no Dashboard.`);
  }
  console.log('Data API acessível. A consulta não buscou registros. RLS, RPCs e fluxo autenticado exigem conta e perfil ativos; a chave pública não permite auditar o esquema completo. Nenhuma alteração foi aplicada.');
} catch (error) {
  console.error(error instanceof TypeError ? 'Confira SUPABASE_URL em .env.local e a conexão de rede.' : error.message);
  process.exitCode = 1;
}
