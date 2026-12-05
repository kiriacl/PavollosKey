import type { VisitOutcome, VisitResult } from '../types/history'
import { apiRoutes, getJson, recordPath, usingMocks, writeJson } from './http'
import { getRequest, saveMockVisitOutcome } from './requests'

const outcomePath = (id: string) => recordPath(apiRoutes.requests, id) + '/resultado-visita'

export async function getVisitOutcome(id: string, signal: AbortSignal): Promise<VisitResult> {
  if (!usingMocks) return getJson<VisitResult>(outcomePath(id), signal)

  const request = await getRequest(id, signal)
  return {
    resultado_visita: request.resultadoVisita ?? null,
    pode_registrar: !request.servicoAprovado && (request.status === 'resolvida' || request.status === 'cancelada'),
  }
}

export async function saveVisitOutcome(id: string, outcome: VisitOutcome | null): Promise<VisitResult> {
  if (!usingMocks) return writeJson<VisitResult>(outcomePath(id), 'POST', { resultado_visita: outcome })

  const request = saveMockVisitOutcome(id, outcome)
  return { resultado_visita: request.resultadoVisita ?? null, pode_registrar: true }
}
