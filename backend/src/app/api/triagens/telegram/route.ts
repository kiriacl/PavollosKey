import { activeProfile, requireUser, withServerClient } from "../../../../lib/api/session";
import { databaseError } from "../../../../lib/api/http";

export async function GET() {
  return withServerClient(async (client, headers) => {
    const user = await requireUser(client);
    await activeProfile(client, user.id, ["proprietario", "auxiliar"]);
    const { data, error } = await client.from("triagens_telegram")
      .select("id,received_at,tipo,categoria,tem_foto,revisao_pendente")
      .order("received_at", { ascending: false }).order("id", { ascending: false }).limit(50);
    if (error) throw databaseError(error.code);
    return Response.json(data, { headers });
  });
}
