import { useState } from 'react'
import { OperationForm } from '../../components/ui/OperationForm'
import { ReadResult } from '../../components/ui/ReadResult'
import { useAsyncData } from '../../hooks/useAsyncData'
import { requestHref } from '../../routes/routes'
import { listClients } from '../../services/clients'
import { listRequests } from '../../services/requests'
import { closeVisit, createVisit, listVisits, rescheduleVisit, type Visit } from '../../services/workshop'
import { formatTimestamp } from '../../utils/dates'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const statuses = { agendada: 'Agendada', realizada: 'Realizada', cancelada: 'Cancelada' } as const
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone

async function openRequests(signal: AbortSignal) {
  const [requests, clients] = await Promise.all([listRequests(signal), listClients(signal)])
  const names = new Map(clients.map((client) => [client.id, client.nome]))
  return requests.filter((request) => request.status === 'pendente' || request.status === 'em_atendimento')
    .map((request) => ({ ...request, cliente: names.get(request.clienteId) ?? 'Cliente' }))
}

function scheduleFrom(data: FormData) {
  const date = new Date(String(data.get('agendada_para')))
  if (!Number.isFinite(date.getTime())) throw new Error('Data inválida.')
  return { agendada_para: date.toISOString(), endereco: String(data.get('endereco')), taxa: Number(data.get('taxa')) }
}

function ScheduleFields({ visit }: { visit?: Visit }) {
  const date = visit && new Date(visit.agendada_para)
  const local = date && new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
  return <>
    <label>Data e hora ({localZone})<input name="agendada_para" type="datetime-local" defaultValue={local} required /></label>
    <label>Endereço<input name="endereco" maxLength={500} defaultValue={visit?.endereco} required /></label>
    <label>Taxa de deslocamento (R$)<input name="taxa" type="number" min={0} max={9999999999.99}
      step="0.01" defaultValue={visit?.taxa ?? 0} required /></label>
  </>
}

export function VisitsPage() {
  const visits = useAsyncData(listVisits)
  const requests = useAsyncData(openRequests)
  const [filter, setFilter] = useState<'agendada' | 'todas'>('agendada')
  const [notice, setNotice] = useState('')

  function saved(message: string) {
    setNotice(message)
    visits.retry()
  }

  return <div className="operation-grid">
    <section className="dashboard-card operation-card">
      <h2>Agendar visita</h2>
      <ReadResult query={requests} name="os atendimentos em aberto">
        {(options) => options.length === 0 ? <p>Registre um atendimento em aberto para agendar uma visita.</p> : (
          <OperationForm label="Agendar visita" run={async (data) => {
            await createVisit(String(data.get('atendimento_id')), scheduleFrom(data))
            saved('Visita agendada.')
          }}>
            <label>Atendimento<select name="atendimento_id" defaultValue="" required>
              <option value="" disabled>Selecione um atendimento</option>
              {options.map((request) => <option key={request.id} value={request.id}>{request.cliente} · {request.descricao.slice(0, 100)}</option>)}
            </select></label>
            <ScheduleFields />
          </OperationForm>
        )}
      </ReadResult>
    </section>
    <section className="dashboard-card operation-card">
      <h2>Agenda de visitas</h2>
      <p role="status">{notice}</p>
      <label className="operation-select">Exibir<select value={filter} onChange={(event) => setFilter(event.target.value === 'todas' ? 'todas' : 'agendada')}>
        <option value="agendada">Agendadas</option><option value="todas">Todas</option>
      </select></label>
      <ReadResult query={visits} name="as visitas">
        {(records) => {
          const visible = records.filter((visit) => filter === 'todas' || visit.status === filter)
          if (!visible.length) return <p>Nenhuma visita nesta seleção.</p>
          return <ul className="operation-list">
            {visible.map((visit) => <li key={visit.id}>
              <h3>{visit.cliente} · {statuses[visit.status]}</h3>
              <p>{formatTimestamp(visit.agendada_para)} (São Paulo) · {visit.endereco}</p>
              <p>Taxa de deslocamento: {currency.format(visit.taxa)}</p>
              <a className="text-link" href={requestHref(visit.atendimento_id)}>Abrir atendimento</a>
              {visit.status === 'agendada' && <>
                <details><summary>Reagendar</summary>
                  <OperationForm label="Salvar agendamento" run={async (data) => {
                    await rescheduleVisit(visit.id, scheduleFrom(data))
                    saved('Visita reagendada.')
                  }}><ScheduleFields visit={visit} /></OperationForm>
                </details>
                <details><summary>Atualizar situação</summary>
                  <OperationForm label="Confirmar situação" run={async (data) => {
                    const status = data.get('status') === 'cancelada' ? 'cancelada' : 'realizada'
                    await closeVisit(visit.id, status)
                    saved(status === 'cancelada' ? 'Visita cancelada.' : 'Visita marcada como realizada.')
                  }}>
                    <label>Situação<select name="status"><option value="realizada">Realizada</option><option value="cancelada">Cancelada</option></select></label>
                  </OperationForm>
                </details>
              </>}
            </li>)}
          </ul>
        }}
      </ReadResult>
    </section>
  </div>
}
