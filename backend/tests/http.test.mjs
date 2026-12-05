import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { URL } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const host = "127.0.0.1";
const root = new URL("../../", import.meta.url);
const id = (suffix) => "8e3d0000-0000-4000-8000-00000000000" + suffix;
const user = {
  proprietario: { id: id(1), email: "owner@example.invalid", nome: "Proprietário sintético", papel: "proprietario", ativo: true },
  tecnico: { id: id(2), email: "tech@example.invalid", nome: "Técnico sintético", papel: "tecnico", ativo: true },
  inativo: { id: id(3), email: "inactive@example.invalid", nome: "Perfil sintético", papel: "tecnico", ativo: false },
  outroTecnico: { id: id(4), email: "other-tech@example.invalid", nome: "Outro técnico sintético", papel: "tecnico", ativo: true },
  auxiliar: { id: id(5), email: "aux@example.invalid", nome: "Auxiliar sintético" },
};
const expiresAt = Math.floor(Date.now() / 1000) + 3600;
const integrationToken = "synthetic-telegram-token-for-http-test";
const integrationKey = "sb_secret_telegram_test_fixture";
const encode = (object) => Buffer.from(JSON.stringify(object)).toString("base64url");
const sessions = Object.values(user).map((row) => ({
  identity: { id: row.id, email: row.email, aud: "authenticated", app_metadata: {}, user_metadata: {} },
  token: [encode({ alg: "HS256", typ: "JWT" }), encode({ sub: row.id, exp: expiresAt }), "c2ln"].join("."),
}));

const rpcQueries = new Map([
  ["mvp_operacoes", "SELECT public.mvp_operacoes($1, $2::jsonb) AS value"],
  ["mvp_orcamentos", "SELECT public.mvp_orcamentos($1, $2::jsonb) AS value"],
  ["mvp_ordens", "SELECT public.mvp_ordens($1, $2::jsonb) AS value"],
  ["mvp_oficina", "SELECT public.mvp_oficina($1, $2::jsonb) AS value"],
  ["mvp_historico", "SELECT public.mvp_historico($1, $2::jsonb) AS value"],
  ["vincular_colaborador", "SELECT public.vincular_colaborador($1, $2, $3::public.papel_usuario) AS value"],
]);

async function prepareDatabase(db) {
  await db.exec("CREATE ROLE service_role NOLOGIN BYPASSRLS");
  for (const path of [
    "supabase/tests/fixtures/001_schema_historico.sql",
    "supabase/migrations/002_usuarios_permissoes.sql",
    "supabase/migrations/003_clientes_atendimentos.sql",
    "supabase/migrations/004_cotacoes_orcamentos.sql",
    "supabase/migrations/005_ordens_servico.sql",
    "supabase/migrations/006_historico_categorias.sql",
    "supabase/migrations/007_visitas_estoque.sql",
    "supabase/deploy/telegram_triagem.sql",
  ]) {
    await db.exec(await readFile(new URL(path, root), "utf8"));
  }
  for (const { id, email, nome, papel, ativo } of Object.values(user)) {
    await db.query(
      "INSERT INTO auth.users (id, email, invited_at, email_confirmed_at) VALUES ($1, $2, now(), now())",
      [id, email],
    );
    if (papel) {
      await db.query("INSERT INTO public.usuarios (id, nome, papel, ativo) VALUES ($1, $2, $3, $4)", [id, nome, papel, ativo]);
    }
  }
}

function asSession(db, session, query, params) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE authenticated");
    const sub = session.identity.id;
    await tx.query(
      "SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
      [sub, JSON.stringify({ sub, role: "authenticated" })],
    );
    return tx.query(query, params);
  });
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

async function input(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  return JSON.parse(body);
}

// Simula Auth e o transporte HTTP da Data API. Perfis, regras, RLS e auditoria são do PostgreSQL.
function createUpstream(db) {
  let inviteUsed = false;
  const passwords = new Map();
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://" + host);
      const path = url.pathname;

      if (path === "/rest/v1/rpc/registrar_triagem_telegram" && request.method === "POST") {
        if (request.headers.apikey !== integrationKey) return json(response, 403, { code: "42501" });
        const body = await input(request);
        const { rows } = await db.transaction(async (tx) => {
          await tx.exec("SET LOCAL ROLE service_role");
          return tx.query("SELECT public.registrar_triagem_telegram($1::jsonb) AS value", [JSON.stringify(body.p_evento)]);
        });
        return json(response, 200, rows[0].value);
      }

      if (path === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
        const body = await input(request);
        const session = sessions.find((fixture) => fixture.identity.email === body.email
          && body.password === (passwords.get(fixture.identity.id) ?? "in-memory-test"));
        if (!session) return json(response, 400, { error_code: "invalid_credentials", message: "Synthetic refusal" });
        return json(response, 200, {
          user: session.identity, access_token: session.token,
          refresh_token: "fixture-refresh", token_type: "bearer", expires_in: 3600,
        });
      }

      if (path === "/auth/v1/verify" && request.method === "POST") {
        const body = await input(request);
        if (inviteUsed || body.type !== "invite" || body.token_hash !== "synthetic-invite-token") {
          return json(response, 403, { error_code: "otp_expired", message: "Synthetic expired link" });
        }
        inviteUsed = true;
        const fixture = sessions.find(({ identity }) => identity.id === user.auxiliar.id);
        return json(response, 200, {
          user: fixture.identity, access_token: fixture.token,
          refresh_token: "fixture-refresh", token_type: "bearer", expires_in: 3600,
        });
      }

      const session = sessions.find((fixture) => request.headers.authorization === "Bearer " + fixture.token);
      if (!session) return json(response, 401, { error_code: "bad_jwt", message: "Synthetic missing session" });
      if (path === "/auth/v1/user" && request.method === "PUT") {
        const body = await input(request);
        passwords.set(session.identity.id, body.password);
        return json(response, 200, session.identity);
      }
      if (path === "/auth/v1/user") return json(response, 200, session.identity);
      if (path === "/auth/v1/logout") {
        response.writeHead(204);
        response.end();
        return;
      }

      const userFilter = url.searchParams.get("id");
      if (request.method === "GET" && path === "/rest/v1/usuarios" && userFilter?.startsWith("eq.")) {
        const { rows } = await asSession(db, session,
          "SELECT id, nome, papel, ativo FROM public.usuarios WHERE id = $1", [userFilter.slice(3)]);
        return json(response, 200, rows);
      }

      if (request.method === "GET" && path === "/rest/v1/triagens_telegram") {
        const { rows } = await asSession(db, session,
          "SELECT id, received_at, tipo, categoria, tem_foto, revisao_pendente FROM public.triagens_telegram ORDER BY received_at DESC, id DESC LIMIT 50", []);
        return json(response, 200, rows);
      }

      if (request.method === "POST" && path.startsWith("/rest/v1/rpc/")) {
        const name = path.slice("/rest/v1/rpc/".length);
        const query = rpcQueries.get(name);
        if (query) {
          const body = await input(request);
          const params = name === "vincular_colaborador"
            ? [body.p_usuario_id, body.p_nome, body.p_papel]
            : [body.p_acao, JSON.stringify(body.p_dados)];
          const { rows } = await asSession(db, session, query, params);
          return json(response, 200, rows[0].value);
        }
      }
      return json(response, 404, { message: "Bridge not configured for this test request" });
    } catch (error) {
      const code = error?.code;
      if (typeof code === "string" && /^[A-Z0-9]{5}$/.test(code)) {
        const status = code === "42501" ? 403 : code === "P0002" ? 404 : 400;
        return json(response, status, { code, message: "Internal database fixture detail" });
      }
      return json(response, 500, { message: "Invalid test request" });
    }
  });
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => resolve(server.address().port));
  });
}

async function close(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
}

async function expectedJson(response, status) {
  assert.equal(response.status, status);
  return response.json();
}

test("fluxo HTTP Next.js com Auth/Data API em loopback e migrações reais no PostgreSQL em memória", { timeout: 70_000 }, async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await prepareDatabase(db);
  const upstream = createUpstream(db);
  const upstreamPort = await listen(upstream);
  let app;
  let stopped;
  try {
    const probe = createServer();
    const port = await listen(probe);
    await close(probe);
    const base = "http://" + host + ":" + port;
    app = spawn(process.execPath, [join(process.cwd(), "node_modules/next/dist/bin/next"), "start", "--hostname", host, "--port", String(port)], {
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...process.env, NEXT_TELEMETRY_DISABLED: "1", PAVOLLOS_APP_ORIGIN: base,
        SUPABASE_URL: "http://" + host + ":" + upstreamPort,
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_fixture",
        PAVOLLOS_N8N_TOKEN: integrationToken, PAVOLLOS_SUPABASE_SERVER_KEY: integrationKey,
      },
    });
    let spawnError;
    app.once("error", (error) => { spawnError = error; });
    stopped = new Promise((resolve) => app.once("close", resolve));

    const request = (path, init) => globalThis.fetch(base + "/api" + path, { ...init, signal: globalThis.AbortSignal.timeout(5000) });
    let health;
    const deadline = Date.now() + 25_000;
    while (!health && !spawnError && app.exitCode === null && Date.now() < deadline) {
      try {
        const candidate = await request("/health");
        if (candidate.ok) health = candidate;
      } catch { /* Aguarda o servidor de teste. */ }
      if (!health) await delay(150);
    }
    assert.ok(health, "O servidor Next.js não iniciou para o teste.");
    assert.deepEqual(await health.json(), { status: "ok" });

    const call = (path, method = "GET", data, cookie = "", origin = base) => request(path, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(method !== "GET" ? { "content-type": "application/json", origin } : {}),
      },
      ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
    });
    const login = (address, secret = "in-memory-test") => call("/auth/login", "POST", { email: address, password: secret });
    const assertPrivate = (res) => {
      assert.match(res.headers.get("cache-control") ?? "", /private/);
      assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    };
    const getCookies = (response) => {
      const cookies = response.headers.getSetCookie();
      assert.ok(cookies.some((cookie) => /;\s*httponly\b/i.test(cookie)), "Cookie de sessão HttpOnly ausente.");
      return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
    };

    assert.equal((await call("/auth/me")).status, 401);
    assert.equal((await call("/painel/contexto")).status, 401);
    assert.equal((await call("/auth/login", "POST", { email: user.proprietario.email, password: "x" }, "", "http://example.invalid")).status, 403);
    assert.equal((await login(user.proprietario.email, "senha-incorreta-sintetica")).status, 401);
    assert.equal((await login(user.inativo.email)).status, 403);
    assert.equal((await login(user.auxiliar.email)).status, 403);

    const invite = { type: "invite", token_hash: "synthetic-invite-token", password: "synthetic-new-password" };
    assert.equal((await call("/auth/set-password", "POST", invite, "", "http://example.invalid")).status, 403);
    const passwordSet = await call("/auth/set-password", "POST", invite);
    assert.equal(passwordSet.status, 204);
    assert.equal(passwordSet.headers.has("set-cookie"), false);
    assert.equal((await call("/auth/set-password", "POST", invite)).status, 400);
    assert.equal((await login(user.auxiliar.email, invite.password)).status, 403);

    const recovery = {
      type: "recovery",
      access_token: sessions.find(({ identity }) => identity.id === user.outroTecnico.id).token,
      refresh_token: "fixture-refresh",
      password: "synthetic-recovery-password",
    };
    const recovered = await call("/auth/set-password", "POST", recovery);
    assert.equal(recovered.status, 204);
    assert.equal(recovered.headers.has("set-cookie"), false);
    assert.equal((await login(user.outroTecnico.email, recovery.password)).status, 200);

    const signedIn = await login(user.proprietario.email);
    assert.equal(signedIn.status, 200);
    assertPrivate(signedIn);
    const cookie = getCookies(signedIn);
    assert.equal((await signedIn.json()).perfil.papel, "proprietario");
    const profile = await expectedJson(await call("/perfil", "GET", undefined, cookie), 200);
    assert.equal(profile.papel, "proprietario");
    const panel = await expectedJson(await call("/painel/contexto", "GET", undefined, cookie), 200);
    assert.equal(typeof panel.estabelecimento, "string");
    assert.ok(panel.atalhos.includes("clientes"));

    assert.equal((await call("/clientes", "POST", { nome: "" }, cookie)).status, 400);
    assert.equal((await call("/clientes/not-uuid", "GET", undefined, cookie)).status, 400);
    const link = { usuario_id: user.auxiliar.id, nome: user.auxiliar.nome, papel: "auxiliar" };
    assert.equal((await call("/usuarios/vincular", "POST", { ...link, papel: "proprietario" }, cookie)).status, 400);
    assert.equal((await expectedJson(await call("/usuarios/vincular", "POST", link, cookie), 201)).id, user.auxiliar.id);

    const assistant = await login(user.auxiliar.email, invite.password);
    assert.equal(assistant.status, 200);
    const assistantCookie = getCookies(assistant);
    assert.equal((await assistant.json()).perfil.papel, "auxiliar");

    const event = {
      schema_version: "1.0", channel: "telegram", event_id: "telegram:demo:1234:5678", received_at: "2026-12-04T20:30:00Z",
      contact: { telegram_id: "1234" }, message: { kind: "photo", media_ref: "synthetic-photo-file-id" },
      ai_suggestion: { tipo: "urgencia", category: "abertura_residencial" },
    };
    const sendTriage = (body, token = integrationToken) => request("/v1/integracoes/telegram/entrada", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + token, "x-idempotency-key": event.event_id },
      body: JSON.stringify(body),
    });
    assert.equal((await sendTriage(event, "invalid")).status, 401);
    const triage = await expectedJson(await sendTriage(event), 200);
    assert.equal(triage.resultado, "registrado");
    assert.equal(triage.revisao_pendente, true);
    assert.deepEqual(await expectedJson(await sendTriage(event), 200), triage);
    assert.equal((await sendTriage({ ...event, ai_suggestion: { ...event.ai_suggestion, tipo: "duvida" } })).status, 409);
    assert.equal((await call("/triagens/telegram")).status, 401);
    for (const commercialCookie of [cookie, assistantCookie]) {
      const rows = await expectedJson(await call("/triagens/telegram", "GET", undefined, commercialCookie), 200);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].id, triage.triagem_id);
      assert.equal(rows[0].tem_foto, true);
      assert.deepEqual(Object.keys(rows[0]).sort(), ["categoria", "id", "received_at", "revisao_pendente", "tem_foto", "tipo"]);
    }

    const customer = await expectedJson(await call("/clientes", "POST", { nome: "Cliente sintético" }, assistantCookie), 201);
    assert.equal(customer.nome, "Cliente sintético");
    const service = await expectedJson(await call("/atendimentos", "POST", {
      cliente_id: customer.id, canal_entrada: "whatsapp", descricao: "Atendimento de teste",
    }, assistantCookie), 201);
    assert.equal(service.status, "aberto");
    const schedule = { agendada_para: "2026-12-08T10:00:00-03:00", endereco: "Endereço sintético", taxa: 35.5 };
    const visit = await expectedJson(await call("/visitas", "POST",
      { atendimento_id: service.id, ...schedule }, assistantCookie), 201);
    const rescheduled = { ...schedule, agendada_para: "2026-12-09T10:00:00-03:00", taxa: 40 };
    await expectedJson(await call("/visitas/" + visit.id, "PATCH", rescheduled, cookie), 200);
    const visits = await expectedJson(await call("/visitas", "GET", undefined, cookie), 200);
    assert.equal(visits[0].id, visit.id);
    assert.equal(visits[0].atendimento_id, service.id);
    assert.equal(visits[0].taxa, 40);
    await expectedJson(await call("/visitas/" + visit.id + "/status", "POST", { status: "realizada" }, cookie), 200);
    assert.equal((await call("/visitas/" + visit.id, "PATCH", schedule, cookie)).status, 409);
    const updatedVisits = await expectedJson(await call("/visitas", "GET", undefined, cookie), 200);
    assert.equal(updatedVisits[0].status, "realizada");

    const materialPayload = { codigo: "test-01", nome: "Material sintético", unidade: "un", minimo: 2 };
    const material = await expectedJson(await call("/estoque/materiais", "POST", materialPayload, cookie), 201);
    assert.equal((await call("/estoque/materiais", "POST", { ...materialPayload, codigo: "TEST-01" }, cookie)).status, 409);
    const movementPath = "/estoque/materiais/" + material.id + "/movimentacoes";
    const entry = await expectedJson(await call(movementPath, "POST", { tipo: "entrada", quantidade: 8, motivo: "Compra" }, cookie), 201);
    assert.equal(entry.saldo, 8);
    const outputs = await Promise.all([1, 2].map(() =>
      call(movementPath, "POST", { tipo: "saida", quantidade: 6, motivo: "Uso" }, assistantCookie)));
    assert.deepEqual(outputs.map((response) => response.status).sort(), [201, 409]);
    const materials = await expectedJson(await call("/estoque/materiais", "GET", undefined, cookie), 200);
    assert.equal(materials[0].quantidade, 2);
    const movements = await expectedJson(await call(movementPath, "GET", undefined, cookie), 200);
    assert.deepEqual(movements.map((movement) => movement.saldo), [2, 8]);
    const quote = await expectedJson(await call("/atendimentos/" + service.id + "/cotacoes", "POST", {
      tipo: "inicial",
    }, assistantCookie), 201);
    const budget = await expectedJson(await call("/cotacoes/" + quote.id + "/orcamentos", "POST", {
      itens: [{ escopo: "Serviço sintético", valor: 120.50 }],
    }, assistantCookie), 201);
    assert.equal(budget.total, 120.50);

    const budgetPath = "/orcamentos/" + budget.id;
    const sent = await expectedJson(await call(budgetPath + "/enviar", "POST", {}, assistantCookie), 200);
    assert.equal(sent.status, "enviado");
    assert.equal(sent.aprovado_em, null);
    const orderPayload = { item_orcamento_id: budget.itens[0].id };
    const rejected = await call("/ordens-servico", "POST", orderPayload, assistantCookie);
    assertPrivate(rejected);
    const conflict = await expectedJson(rejected, 409);
    assert.equal(conflict.error, "conflict");
    assert.doesNotMatch(JSON.stringify(conflict), /Internal database fixture detail/);

    const approved = await expectedJson(await call(budgetPath + "/aprovar", "POST", {
      canal_aceite: "whatsapp", evidencia_aceite: "Aceite explícito sintético",
    }, assistantCookie), 200);
    assert.equal(approved.status, "aprovado");
    const approvedHistoryPath = "/historico?categoria=servico_aprovado";
    const approvedHistory = await expectedJson(await call(approvedHistoryPath, "GET", undefined, assistantCookie), 200);
    assert.deepEqual(approvedHistory.map(({ id, tipo }) => ({ id, tipo })), [{ id: service.id, tipo: "atendimento" }]);

    const order = await expectedJson(await call("/ordens-servico", "POST", orderPayload, assistantCookie), 200);
    assert.equal(order.status, "aguardando_atribuicao");
    const repeat = await expectedJson(await call("/ordens-servico", "POST", orderPayload, assistantCookie), 200);
    assert.equal(repeat.id, order.id);

    const orderPath = "/ordens-servico/" + order.id;
    const assignment = { tecnico_id: user.tecnico.id };
    assert.equal((await call(orderPath + "/atribuir", "POST", assignment, assistantCookie)).status, 403);
    const assigned = await expectedJson(await call(orderPath + "/atribuir", "POST", assignment, cookie), 200);
    assert.equal(assigned.status, "atribuida");
    assert.equal(assigned.tecnico_id, user.tecnico.id);

    const otherTech = await login(user.outroTecnico.email, recovery.password);
    assert.equal(otherTech.status, 200);
    const otherTechCookie = getCookies(otherTech);
    assert.equal((await call(orderPath, "GET", undefined, otherTechCookie)).status, 404);
    assert.equal((await call(orderPath + "/iniciar", "POST", {}, otherTechCookie)).status, 403);

    const tech = await login(user.tecnico.email);
    assert.equal(tech.status, 200);
    const techCookie = getCookies(tech);
    assert.equal((await call("/triagens/telegram", "GET", undefined, techCookie)).status, 403);
    assert.equal((await call("/clientes", "GET", undefined, techCookie)).status, 403);
    assert.equal((await call("/visitas", "GET", undefined, techCookie)).status, 403);
    assert.equal((await call("/estoque/materiais", "GET", undefined, techCookie)).status, 403);
    const technician = sessions.find(({ identity }) => identity.id === user.tecnico.id);
    await assert.rejects(asSession(db, technician, "SELECT public.mvp_oficina('listar_materiais', '{}'::jsonb)", []), { code: "42501" });
    await assert.rejects(asSession(db, technician, "SELECT * FROM pavollos_admin.materiais", []), { code: "42501" });
    assert.equal((await call(orderPath + "/atribuir", "POST", assignment, techCookie)).status, 403);
    const ownOrders = await expectedJson(await call("/ordens-servico", "GET", undefined, techCookie), 200);
    assert.deepEqual(ownOrders.map((entry) => entry.id), [order.id]);
    const started = await expectedJson(await call(orderPath + "/iniciar", "POST", {}, techCookie), 200);
    assert.equal(started.status, "em_execucao");
    const completed = await expectedJson(await call(orderPath + "/concluir", "POST", {}, techCookie), 200);
    assert.equal(completed.status, "concluida");

    const history = await expectedJson(await call(orderPath + "/historico", "GET", undefined, techCookie), 200);
    assert.equal(history.filter((event) => event.status_novo === "aguardando_atribuicao").length, 1);
    assert.ok(history.some((event) => event.tipo_evento === "atribuicao" && event.tecnico_novo_id === user.tecnico.id));
    assert.ok(history.some((event) => event.status_novo === "concluida" && event.ator_id === user.tecnico.id));
    const merged = await expectedJson(await call("/atendimentos/" + service.id + "/historico", "GET", undefined, cookie), 200);
    assert.ok(merged.some((event) => event.status_novo === "aprovado" && event.orcamento_id === budget.id));
    assert.ok(merged.some((event) => event.status_novo === "concluida" && event.ordem_servico_id === order.id));

    const techHistory = await expectedJson(await call(approvedHistoryPath, "GET", undefined, techCookie), 200);
    assert.deepEqual(techHistory.map(({ id, tipo }) => ({ id, tipo })), [{ id: order.id, tipo: "ordem" }]);
    assert.deepEqual(await expectedJson(await call(approvedHistoryPath, "GET", undefined, otherTechCookie), 200), []);
    assert.equal((await call("/historico?categoria=encerrado", "GET", undefined, cookie)).status, 400);

    const createVisit = async (descricao) => expectedJson(await call("/atendimentos", "POST", {
      cliente_id: customer.id, canal_entrada: "presencial", descricao,
    }, assistantCookie), 201);
    const doneVisit = await createVisit("Visita sem serviço aprovado");
    const donePath = "/atendimentos/" + doneVisit.id;
    const doneResult = donePath + "/resultado-visita";
    const onlyVisitPath = "/historico?categoria=somente_visita";
    assert.equal((await call(donePath + "/encerrar", "POST", {}, assistantCookie)).status, 200);
    assert.deepEqual(await expectedJson(await call(onlyVisitPath, "GET", undefined, assistantCookie), 200), []);
    assert.deepEqual(await expectedJson(await call(doneResult, "GET", undefined, assistantCookie), 200),
      { resultado_visita: null, pode_registrar: true });
    assert.equal((await call(doneResult, "POST", {}, assistantCookie)).status, 400);
    const onlyVisit = { resultado_visita: "somente_visita" };
    assert.deepEqual(await expectedJson(await call(doneResult, "POST", onlyVisit, assistantCookie), 200),
      { ...onlyVisit, pode_registrar: true });
    assert.deepEqual((await expectedJson(await call(onlyVisitPath, "GET", undefined, assistantCookie), 200))
      .map(({ id }) => id), [doneVisit.id]);
    assert.deepEqual(await expectedJson(await call(onlyVisitPath, "GET", undefined, techCookie), 200), []);
    assert.equal((await call(doneResult, "GET", undefined, techCookie)).status, 403);

    const cancelledVisit = await createVisit("Visita cancelada pelo cliente");
    const cancellationPath = "/atendimentos/" + cancelledVisit.id;
    const cancellationResult = cancellationPath + "/resultado-visita";
    assert.equal((await call(cancellationPath + "/cancelar", "POST", { motivo: "Cliente cancelou a visita" }, cookie)).status, 200);
    const cancelled = { resultado_visita: "visita_cancelada" };
    assert.equal((await call(cancellationResult, "POST", cancelled, assistantCookie)).status, 403);
    assert.equal((await call(cancellationResult, "POST", cancelled, cookie)).status, 200);
    assert.deepEqual((await expectedJson(await call("/historico?categoria=visita_cancelada", "GET", undefined, cookie), 200))
      .map(({ id }) => id), [cancelledVisit.id]);
    assert.equal((await call(doneResult, "POST", { resultado_visita: null }, assistantCookie)).status, 200);
    assert.deepEqual(await expectedJson(await call(onlyVisitPath, "GET", undefined, assistantCookie), 200), []);

    assert.equal((await call("/auth/logout", "POST", {}, cookie)).status, 204);
  } finally {
    if (app && app.exitCode === null) app.kill();
    if (stopped) await stopped;
    await close(upstream);
  }
});
