import { listAll, recordPath, writeJson } from './http'

export type VisitStatus = 'agendada' | 'realizada' | 'cancelada'
export type VisitSchedule = { agendada_para: string; endereco: string; taxa: number }
export type Visit = VisitSchedule & { id: string; atendimento_id: string; cliente: string; status: VisitStatus }
type MaterialInput = { codigo: string; nome: string; unidade: string; minimo: number }
export type Material = MaterialInput & { id: string; quantidade: number }
type MovementInput = { tipo: 'entrada' | 'saida'; quantidade: number; motivo: string }
export type Movement = MovementInput & { id: string; saldo: number; criado_em: string }

const visitsPath = '/visitas'
const materialsPath = '/estoque/materiais'
const movementPath = (id: string) => recordPath(materialsPath, id) + '/movimentacoes'

export const listVisits = (signal: AbortSignal) => listAll<Visit>(visitsPath, signal)
export const createVisit = (atendimento_id: string, schedule: VisitSchedule) =>
  writeJson<{ id: string }>(visitsPath, 'POST', { atendimento_id, ...schedule })
export const rescheduleVisit = (id: string, schedule: VisitSchedule) =>
  writeJson<{ id: string }>(recordPath(visitsPath, id), 'PATCH', schedule)
export const closeVisit = (id: string, status: Exclude<VisitStatus, 'agendada'>) =>
  writeJson<{ id: string }>(recordPath(visitsPath, id) + '/status', 'POST', { status })
export const listMaterials = (signal: AbortSignal) => listAll<Material>(materialsPath, signal)
export const createMaterial = (input: MaterialInput) =>
  writeJson<{ id: string }>(materialsPath, 'POST', input)
export const listMovements = (id: string, signal: AbortSignal) => listAll<Movement>(movementPath(id), signal)
export const createMovement = (id: string, input: MovementInput) =>
  writeJson<{ id: string; saldo: number }>(movementPath(id), 'POST', input)
