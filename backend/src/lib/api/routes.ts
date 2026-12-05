import type { Role } from "./session";
import {
  choice, dateTime, email, itemFields, items, money, nullable, optional, wholeNumber,
  pagination, required, text, uuid,
} from "./validation";
import type { Fields } from "./validation";

type Method = "GET" | "POST" | "PATCH";
type Target = "mvp_operacoes" | "mvp_orcamentos" | "mvp_ordens" | "mvp_oficina" | "mvp_historico" | "vincular_colaborador" | "perfil" | "painel";

type Route = {
  method: Method;
  path: string;
  target: Target;
  action?: string;
  fields?: Fields;
  roles: readonly Role[];
  status?: number;
};

const comercial = ["proprietario", "auxiliar"] as const;
const proprietario = ["proprietario"] as const;
const tecnico = ["tecnico"] as const;
const equipe = ["proprietario", "auxiliar", "tecnico"] as const;
const canal = choice("presencial", "whatsapp");
const contato = { telefone: optional(nullable(text(40))), email: optional(nullable(email)) };
const motivo = { motivo: required(text(1000)) };
const decisao = { canal_aceite: required(canal), evidencia_aceite: required(text(2000)) };
const agenda = { agendada_para: required(dateTime), endereco: required(text(500)), taxa: required(money) };
const resultadosVisita = ["somente_visita", "visita_cancelada"] as const;

function routesFor(target: Target, entries: Omit<Route, "target">[]): Route[] {
  return entries.map((entry) => ({ target, ...entry }));
}

export const routes: Route[] = [
  { method: "GET", path: "perfil", target: "perfil", roles: equipe },
  { method: "GET", path: "painel/contexto", target: "painel", roles: equipe },
  {
    method: "POST", path: "usuarios/vincular", target: "vincular_colaborador", roles: proprietario, status: 201,
    fields: { usuario_id: required(uuid), nome: required(text(120)), papel: required(choice("auxiliar", "tecnico")) },
  },
  ...routesFor("mvp_operacoes", [
    { method: "GET", path: "usuarios/tecnicos", action: "listar_tecnicos", roles: proprietario, fields: pagination },
    { method: "GET", path: "clientes", action: "listar_clientes", roles: comercial, fields: pagination },
    { method: "POST", path: "clientes", action: "criar_cliente", roles: comercial, status: 201,
      fields: { nome: required(text(120)), ...contato } },
    { method: "GET", path: "clientes/:id", action: "obter_cliente", roles: comercial },
    { method: "PATCH", path: "clientes/:id", action: "atualizar_cliente", roles: comercial,
      fields: { nome: optional(text(120)), ...contato } },
    { method: "GET", path: "atendimentos", action: "listar_atendimentos", roles: comercial,
      fields: { ...pagination, cliente_id: optional(uuid) } },
    { method: "POST", path: "atendimentos", action: "criar_atendimento", roles: comercial, status: 201,
      fields: { cliente_id: required(uuid), canal_entrada: required(canal), descricao: required(text(2000)) } },
    { method: "GET", path: "atendimentos/:id", action: "obter_atendimento", roles: comercial },
    { method: "GET", path: "atendimentos/:id/historico", action: "historico_atendimento", roles: comercial, fields: pagination },
    { method: "POST", path: "atendimentos/:id/encerrar", action: "encerrar_atendimento", roles: comercial,
      fields: { motivo: optional(text(1000)) } },
    { method: "POST", path: "atendimentos/:id/cancelar", action: "cancelar_atendimento", roles: proprietario, fields: motivo },
  ]),
  ...routesFor("mvp_orcamentos", [
    { method: "GET", path: "atendimentos/:atendimento_id/cotacoes", action: "listar_cotacoes", roles: comercial, fields: pagination },
    { method: "POST", path: "atendimentos/:atendimento_id/cotacoes", action: "criar_cotacao", roles: comercial, status: 201,
      fields: { tipo: required(choice("inicial", "complementar")) } },
    { method: "GET", path: "cotacoes/:cotacao_id/orcamentos", action: "listar_orcamentos", roles: comercial, fields: pagination },
    { method: "POST", path: "cotacoes/:cotacao_id/orcamentos", action: "criar_orcamento", roles: comercial, status: 201,
      fields: { validade_ate: optional(nullable(dateTime)), itens: optional(items) } },
    { method: "GET", path: "orcamentos/:id", action: "obter_orcamento", roles: comercial },
    { method: "POST", path: "orcamentos/:id/itens", action: "adicionar_item", roles: comercial, fields: itemFields, status: 201 },
    { method: "POST", path: "orcamentos/:id/enviar", action: "enviar_orcamento", roles: comercial },
    { method: "POST", path: "orcamentos/:id/aprovar", action: "aprovar_orcamento", roles: comercial, fields: decisao },
    { method: "POST", path: "orcamentos/:id/recusar", action: "recusar_orcamento", roles: comercial, fields: decisao },
    { method: "POST", path: "orcamentos/:id/expirar", action: "expirar_orcamento", roles: comercial },
  ]),
  ...routesFor("mvp_ordens", [
    { method: "GET", path: "ordens-servico", action: "listar_ordens", roles: equipe, fields: pagination },
    { method: "POST", path: "ordens-servico", action: "criar_ordem", roles: comercial,
      fields: { item_orcamento_id: required(uuid), local_execucao: optional(nullable(text(500))) } },
    { method: "GET", path: "ordens-servico/:id", action: "obter_ordem", roles: equipe },
    { method: "PATCH", path: "ordens-servico/:id", action: "atualizar_ordem", roles: tecnico,
      fields: { observacao_execucao: required(text(2000)) } },
    { method: "POST", path: "ordens-servico/:id/atribuir", action: "atribuir_ordem", roles: proprietario,
      fields: { tecnico_id: required(uuid) } },
    { method: "POST", path: "ordens-servico/:id/iniciar", action: "iniciar_ordem", roles: tecnico },
    { method: "POST", path: "ordens-servico/:id/concluir", action: "concluir_ordem", roles: tecnico },
    { method: "POST", path: "ordens-servico/:id/cancelar", action: "cancelar_ordem", roles: proprietario, fields: motivo },
    { method: "GET", path: "ordens-servico/:id/historico", action: "historico_ordem", roles: equipe, fields: pagination },
  ]),
  ...routesFor("mvp_oficina", [
    { method: "GET", path: "visitas", action: "listar_visitas", roles: comercial, fields: pagination },
    { method: "POST", path: "visitas", action: "agendar_visita", roles: comercial, status: 201,
      fields: { atendimento_id: required(uuid), ...agenda } },
    { method: "PATCH", path: "visitas/:id", action: "reagendar_visita", roles: comercial, fields: agenda },
    { method: "POST", path: "visitas/:id/status", action: "alterar_visita", roles: comercial,
      fields: { status: required(choice("realizada", "cancelada")) } },
    { method: "GET", path: "estoque/materiais", action: "listar_materiais", roles: comercial, fields: pagination },
    { method: "POST", path: "estoque/materiais", action: "cadastrar_material", roles: comercial, status: 201,
      fields: { codigo: required(text(40)), nome: required(text(120)), unidade: required(text(30)),
        minimo: required(wholeNumber(0, 1_000_000_000)) } },
    { method: "GET", path: "estoque/materiais/:id/movimentacoes", action: "listar_movimentos", roles: comercial,
      fields: pagination },
    { method: "POST", path: "estoque/materiais/:id/movimentacoes", action: "movimentar_material", roles: comercial,
      status: 201, fields: { tipo: required(choice("entrada", "saida")), quantidade: required(wholeNumber(1, 1_000_000_000)),
        motivo: required(text(500)) } },
  ]),
  ...routesFor("mvp_historico", [
    { method: "GET", path: "historico", action: "listar_historico", roles: equipe,
      fields: { ...pagination, categoria: required(choice("servico_aprovado", ...resultadosVisita)) } },
    { method: "GET", path: "atendimentos/:id/resultado-visita", action: "obter_resultado_visita", roles: comercial },
    { method: "POST", path: "atendimentos/:id/resultado-visita", action: "registrar_resultado_visita", roles: comercial,
      fields: { resultado_visita: required(nullable(choice(...resultadosVisita))) } },
  ]),
];

export function matchRoute(method: string, segments: string[]) {
  for (const route of routes) {
    const parts = route.path.split("/");
    if (method !== route.method || parts.length !== segments.length) continue;
    if (!parts.every((part, i) => part.startsWith(":") || part === segments[i])) continue;
    const params = Object.fromEntries(parts.flatMap((part, i) =>
      part.startsWith(":") ? [[part.slice(1), segments[i]]] : [],
    ));
    return { route, params };
  }
  return null;
}
