export type VisitOutcome = 'somente_visita' | 'visita_cancelada'
export type HistoryCategory = 'servico_aprovado' | VisitOutcome

export const historyCategories = {
  servico_aprovado: 'Serviço aprovado',
  somente_visita: 'Somente visita',
  visita_cancelada: 'Visita cancelada',
} satisfies Record<HistoryCategory, string>

export type HistoryRecord = {
  id: string
  descricao: string
  cliente_nome: string
  ocorrido_em: string
  tipo: 'atendimento' | 'ordem'
}

export type VisitResult = {
  resultado_visita: VisitOutcome | null
  pode_registrar: boolean
}
