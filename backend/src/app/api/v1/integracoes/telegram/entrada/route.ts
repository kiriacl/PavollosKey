import { ApiError, databaseError, jsonError } from "../../../../../../lib/api/http";
import { telegramEnvelope } from "../../../../../../lib/api/telegram";

import { telegramServerClient } from "../../../../../../lib/api/telegram-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const envelope = await telegramEnvelope(request, process.env.PAVOLLOS_N8N_TOKEN?.trim());
    const { data, error } = await telegramServerClient().rpc("registrar_triagem_telegram", { p_evento: envelope });
    if (error) throw databaseError(error.code);
    if (!data || data.resultado !== "registrado" || typeof data.triagem_id !== "string") {
      throw new ApiError(503, "invalid_receipt", "Recibo indisponível.");
    }
    return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
