import { ApiError } from '../api/http';

export function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const fail = (message: string): never => { throw new ApiError(503, 'supabase_configuration', message); };
  if (!url) fail('Preencha SUPABASE_URL em .env.local na raiz e reinicie o servidor.');
  try {
    const parsed = new URL(url!);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error();
  } catch { fail('SUPABASE_URL deve ser a URL base HTTP(S) do projeto Supabase.'); }
  if (!key?.startsWith('sb_publishable_')) fail('Preencha SUPABASE_PUBLISHABLE_KEY com a chave pública sb_publishable_ em .env.local na raiz.');
  return { url: url!, key: key! };
}
