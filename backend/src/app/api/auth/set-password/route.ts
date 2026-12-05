import { ApiError, readJson } from "../../../../lib/api/http";
import { withServerClient } from "../../../../lib/api/session";

export function POST(request: Request) {
  return withServerClient(async (client, headers) => {
    const { token_hash: tokenHash, access_token: accessToken, refresh_token: refreshToken, password, type } = await readJson(request);
    const validHash = typeof tokenHash === "string" && /^[A-Za-z0-9_-]{16,256}$/.test(tokenHash);
    const validSession = typeof accessToken === "string" && accessToken.length > 0 && accessToken.length <= 8192
      && typeof refreshToken === "string" && refreshToken.length > 0 && refreshToken.length <= 1024;
    if ((!validHash && !validSession) || (type !== "invite" && type !== "recovery")
      || typeof password !== "string" || password.length < 12 || password.length > 72
      || new TextEncoder().encode(password).length > 72) {
      throw new ApiError(400, "invalid_input", "Confira o link e use uma senha de pelo menos 12 caracteres (até 72 bytes).");
    }

    const { data, error: verificationError } = validHash
      ? await client.auth.verifyOtp({ token_hash: tokenHash, type })
      : await client.auth.setSession({ access_token: accessToken as string, refresh_token: refreshToken as string });
    if (verificationError || !data.session) {
      if (verificationError?.status === 429 || (verificationError?.status ?? 0) >= 500) {
        throw new ApiError(503, "authentication_unavailable", "A autenticação está temporariamente indisponível. Tente novamente.");
      }
      throw new ApiError(400, "invalid_link", "Este link é inválido ou expirou. Solicite um novo.");
    }

    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) {
        throw new ApiError(422, "password_update_failed", "Não foi possível definir a senha. Solicite um link de redefinição e escolha outra senha.");
      }
      return new Response(null, { status: 204, headers });
    } finally {
      await client.auth.signOut({ scope: "local" });
    }
  }, { isolated: true });
}
