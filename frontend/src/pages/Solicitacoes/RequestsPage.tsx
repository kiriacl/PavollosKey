import { useRef, useState } from 'react'
import { RequestDialog, type RequestSelection } from '../../components/requests/RequestDialog'
import { RequestFilters } from '../../components/requests/RequestFilters'
import { RequestTable } from '../../components/requests/RequestTable'
import { DataState } from '../../components/ui/DataState'
import { Icon } from '../../components/ui/Icon'
import { ModuleHeading } from '../../components/ui/ModuleHeading'
import { useProfile } from '../../hooks/useProfile'
import { useRequests } from '../../hooks/useRequests'
import { panelHref, parseRoute } from '../../routes/routes'
import { usingMocks } from '../../services/http'
import type { ServiceRequest } from '../../types/request'
import { TelegramReviews } from './TelegramReviews'
import './requests.css'

function linkedSelection(id?: string, create = false): RequestSelection | null {
  return id ? { mode: 'view', id } : create ? { mode: 'create' } : null
}

export function RequestsPage({ requestId, create = false }: { requestId?: string; create?: boolean }) {
  const list = useRequests()
  const profile = useProfile()
  const [selection, setSelection] = useState<RequestSelection | null>(() => linkedSelection(requestId, create))
  const [previous, setPrevious] = useState({ requestId, create })
  const [notice, setNotice] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const listHeadingRef = useRef<HTMLHeadingElement>(null)
  const newRequestRef = useRef<HTMLButtonElement>(null)

  if (requestId !== previous.requestId || create !== previous.create) {
    setPrevious({ requestId, create })
    setSelection(linkedSelection(requestId, create))
  }

  const data = list.result.status === 'ready' ? list.result.data : undefined
  const total = data?.requests.length ?? 0
  const heading = total === 1 ? '1 solicitação cadastrada' : `${total} solicitações cadastradas`
  let summary = list.matchedTotal === 1 ? '1 resultado' : `${list.matchedTotal} resultados`
  if (total === 0) summary = 'Nenhuma solicitação cadastrada.'
  else if (list.matchedTotal === 0) summary = 'Nenhuma solicitação corresponde aos filtros.'
  else if (list.lastPage > 1) summary += ` · Página ${list.page} de ${list.lastPage}`

  function open(next: RequestSelection) {
    setNotice('')
    setSelection(next)
  }

  function dismiss() {
    setSelection(null)
    const route = parseRoute(window.location.hash)
    if (route.page === 'module' && route.id === 'solicitacoes'
      && ((requestId && route.requestId === requestId) || route.query.get('acao') === 'novo')) {
      window.location.replace(panelHref('solicitacoes'))
    }
  }

  function saved(request: ServiceRequest, message: string) {
    list.saveToList(request)
    setNotice(message)
    dismiss()
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        const target = newRequestRef.current?.disabled ? headingRef.current : newRequestRef.current
        target?.focus({ preventScroll: true })
      }
    })
  }

  function changePage(page: number) {
    if (list.goToPage(page)) listHeadingRef.current?.focus()
  }

  return (
    <div className="requests-page">
      <ModuleHeading title="Solicitações" icon="requests" headingRef={headingRef}
        description="Registre pedidos de serviço e acompanhe cada atendimento.">
        <button type="button" className="button button-primary" ref={newRequestRef}
          disabled={!data?.clients.size} onClick={() => open({ mode: 'create' })}>
          <Icon name="plus" size={19} /> Nova solicitação
        </button>
      </ModuleHeading>
      <p className={notice ? 'form-notice' : 'sr-only'} role="status">{notice}</p>
      {!usingMocks && (profile?.papel === 'proprietario' || profile?.papel === 'auxiliar') && <TelegramReviews />}
      {list.result.status === 'loading' && <DataState status="loading" message="Carregando as solicitações e os clientes…" />}
      {list.result.status === 'error' && (
        <DataState status="error" message="Não foi possível carregar as solicitações ou os clientes. Confira a conexão."
          onRetry={() => { headingRef.current?.focus(); list.retry() }} />
      )}
      {data && (
        <section className="requests-list module-surface" aria-labelledby="request-list-title">
          <div className="request-list-tools">
            <div className="module-list-heading">
              <h2 id="request-list-title" ref={listHeadingRef} tabIndex={-1}>Atendimentos</h2>
              <span className="module-count">{heading}</span>
            </div>
            {data.clients.size === 0 && (
              <p className="request-note">
                <a className="text-link" href={panelHref('clientes', { acao: 'novo' })}>Cadastre um cliente</a> para registrar uma solicitação.
              </p>
            )}
            {total > 0 && (
              <RequestFilters filters={list.filters} onChange={list.changeFilters} hasFilters={list.hasFilters}
                onClear={() => { list.clearFilters(); document.getElementById('request-list-search')?.focus() }} />
            )}
          </div>
          {list.items.length > 0 && (
            <RequestTable requests={list.items} clients={data.clients}
              onView={(id) => open({ mode: 'view', id })} onEdit={(id) => open({ mode: 'edit', id })} />
          )}
          <div className="module-list-footer">
            <p className="request-note" role="status">{summary}</p>
            {list.lastPage > 1 && (
              <nav className="module-pagination" aria-label="Páginas de solicitações">
                <button type="button" aria-disabled={list.page === 1} onClick={() => changePage(list.page - 1)}>Anterior</button>
                <button type="button" aria-disabled={list.page === list.lastPage} onClick={() => changePage(list.page + 1)}>Próxima</button>
              </nav>
            )}
          </div>
        </section>
      )}
      {usingMocks && <p className="module-mode-note">As alterações da demonstração são descartadas ao recarregar a página.</p>}
      {selection && data && (selection.mode !== 'create' || data.clients.size > 0) && (
        <RequestDialog selection={selection} clients={data.clients} onDismiss={dismiss}
          onEdit={(id) => setSelection({ mode: 'edit', id })}
          onSaved={(request) => saved(request, selection.mode === 'create'
            ? `Solicitação ${request.id} cadastrada com sucesso.` : `Solicitação ${request.id} atualizada com sucesso.`)}
          onStatusSaved={(request) => saved(request, `Status de ${request.id} atualizado com sucesso.`)} />
      )}
    </div>
  )
}
