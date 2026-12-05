import { createHash, timingSafeEqual } from "node:crypto";
import { ApiError, asObject, readJson } from "./http";
import { dateTime } from "./validation";

const invalid = () => new ApiError(400, "invalid_input", "Evento de Telegram inválido.");
const auditTypes = new Set(["duvida", "reclamacao", "solicitacao", "urgencia"]);
const services = new Set(["copia_chave", "troca_fechadura", "abertura_residencial", "abertura_automotiva", "cadeado", "outro"]);
const digest = (value: string) => createHash("sha256").update(value).digest();

async function readTelegramEnvelope(request: Request, configuredToken?: string) {
  if (!configuredToken || configuredToken.length < 32) {
    throw new ApiError(503, "integration_unavailable", "Integração Telegram indisponível.");
  }
  const supplied = request.headers.get("authorization")?.match(/^Bearer (\S+)$/u)?.[1] ?? "";
  if (!timingSafeEqual(digest(supplied), digest(configuredToken))) {
    throw new ApiError(401, "unauthorized", "Credencial de integração inválida.");
  }

  const raw = await readJson(request);
  const eventId = raw.event_id;
  if (raw.schema_version !== "1.0" || raw.channel !== "telegram" ||
      typeof eventId !== "string" || !/^telegram:demo:[1-9]\d{0,15}:[1-9]\d{0,15}$/u.test(eventId) ||
      eventId !== request.headers.get("x-idempotency-key")) throw invalid();

  return { raw, eventId };
}

export async function telegramEnvelope(request: Request, configuredToken?: string) {
  const { raw, eventId } = await readTelegramEnvelope(request, configuredToken);
  const contact = asObject(raw.contact);
  const message = asObject(raw.message);
  const suggestion = asObject(raw.ai_suggestion);
  if (typeof raw.received_at !== "string" || !Number.isFinite(Date.parse(raw.received_at)) ||
      contact.telegram_id !== eventId.split(":")[2] ||
      (message.kind !== "text" && message.kind !== "photo") ||
      (suggestion.tipo !== null && (typeof suggestion.tipo !== "string" || !auditTypes.has(suggestion.tipo))) ||
      typeof suggestion.category !== "string" || !services.has(suggestion.category)) throw invalid();

  let receivedAt;
  try { receivedAt = dateTime(raw.received_at); } catch { throw invalid(); }
  const photo = message.kind === "photo";
  if (photo && (typeof message.media_ref !== "string" ||
      !/^[A-Za-z0-9_-]{10,512}$/u.test(message.media_ref))) throw invalid();
  if (!photo && message.media_ref !== null) throw invalid();

  return {
    schema_version: "1.0",
    event_id: eventId,
    received_at: receivedAt,
    channel: "telegram",
    contact: { telegram_id: contact.telegram_id },
    message: { kind: photo ? "photo" : "text", media_ref: photo ? message.media_ref : null },
    ai_suggestion: { tipo: suggestion.tipo, category: suggestion.category, requires_human_review: photo || suggestion.tipo === "urgencia" || suggestion.tipo === "reclamacao" },
  };
}
