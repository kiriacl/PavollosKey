import "server-only";
import { createClient } from "@supabase/supabase-js";
import { ApiError } from "./http";

export function telegramServerClient() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.PAVOLLOS_SUPABASE_SERVER_KEY?.trim();
  if (!url || !key?.startsWith("sb_secret_")) {
    throw new ApiError(503, "integration_unavailable", "Integração Telegram indisponível.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }) },
  });
}
