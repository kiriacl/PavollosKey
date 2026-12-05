import { useCallback } from 'react'
import { DashboardCharts } from '../../components/dashboard/DashboardCharts'
import { RecentRequests } from '../../components/dashboard/RecentRequests'
import { RequestStatusBadge } from '../../components/requests/RequestStatusBadge'
import { DataState } from '../../components/ui/DataState'
import { Icon, type IconName } from '../../components/ui/Icon'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useDashboard } from '../../hooks/useDashboard'
import { useProfile } from '../../hooks/useProfile'
import { workActions, type WorkLink } from '../../routes/panelNavigation'
import { panelHref, requestHref } from '../../routes/routes'
import { budgetQuoteLimit, budgetRequestLimit, listPendingDecisions } from '../../services/dashboard'
import { usingMocks } from '../../services/http'
import { orderStatusLabels, type Order } from '../../services/operations'
import type { DashboardRequest } from '../../types/dashboard'
import { formatCivilDate } from '../../utils/dates'
import './dashboard.css'
import './workbench.css'

type Snapshot = Extract<ReturnType<typeof useDashboard>['result'], { status: 'ready' }>['data']
const currentDate = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo',
})
const numberFormat = new Intl.NumberFormat('pt-BR')

function QuickActions({ links }: { links: WorkLink[] }) {
  return (
    <section className="dashboard-card work-actions" aria-labelledby="work-actions-title">
      <h2 id="work-actions-title">Ações rápidas</h2>
      <ul>
        {links.map(({ title, href, icon }) => (
          <li key={href}><a href={href}>
            <span className="work-list-icon"><Icon name={icon} size={17} /></span>
            <span>{title}</span><Icon name="arrow" size={16} />
          </a></li>
        ))}
      </ul>
    </section>
  )
}

function OverviewSummary({ snapshot, technical }: { snapshot: Snapshot; technical: boolean }) {
  const metrics: { title: string; value: number; icon: IconName; tone: string }[] = [
    technical
      ? { title: 'Aguardando início', value: snapshot.waiting, icon: 'clock', tone: 'pending' }
      : { title: 'Atendimentos em aberto', value: snapshot.byStatus.pendente, icon: 'requests', tone: 'pending' },
    { title: 'Serviços em execução', value: snapshot.inProgress, icon: 'tools', tone: 'active' },
    { title: 'Serviços concluídos', value: snapshot.completed, icon: 'check', tone: 'complete' },
  ]
  if (!technical) metrics.push({ title: 'Solicitações registradas', value: snapshot.requests.length, icon: 'grid', tone: 'total' })

  return (
    <dl className="work-metrics" data-technical={technical}>
      {metrics.map(({ value, title, icon, tone }) => (
        <div key={title} className="dashboard-card work-metric" data-tone={tone}>
          <dt><span className="work-metric-icon"><Icon name={icon} size={19} /></span>{title}</dt>
          <dd>{numberFormat.format(value)}</dd>
        </div>
      ))}
    </dl>
  )
}

function WorkBanner({ technical, firstName, actions }: { technical: boolean; firstName?: string; actions: WorkLink[] }) {
  return (
    <section className="work-hero" aria-labelledby="work-hero-title">
      <div className="work-hero-art" aria-hidden="true"><span /></div>
      <div className="work-hero-copy">
        <h2 id="work-hero-title">{firstName ? `Olá, ${firstName}!` : 'Operação da oficina'}</h2>
        <p>{technical ? 'Consulte as ordens atribuídas a você e retome os serviços em execução.'
          : 'Registre um chamado ou cadastre um cliente para iniciar o atendimento.'}</p>
        <div className="work-hero-actions">
          {actions.map(({ title, href, icon }, index) => (
            <a key={href} href={href} className="work-hero-action" data-primary={index === 0}>
              <Icon name={icon} size={17} />{title}
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

function OpenRequests({ requests }: { requests: DashboardRequest[] }) {
  return (
    <section className="dashboard-card work-surface" aria-labelledby="work-open-title">
      <header className="work-section-header">
        <div><h2 id="work-open-title">Atendimentos em aberto</h2><p>Solicitações mais recentes que precisam de atenção.</p></div>
        <span className="work-count" aria-label={`${requests.length} em aberto`}>{requests.length}</span>
      </header>
      {requests.length === 0 ? <p className="work-empty">Nenhum atendimento em aberto.</p> : (
        <ul className="work-list">
          {requests.slice(0, 4).map((request) => (
            <li key={request.id}><a href={requestHref(request.id)}>
              <span className="work-list-icon"><Icon name="requests" size={18} /></span>
              <span className="work-list-copy">
                <strong>{request.descricao}</strong>
                <span>{request.cliente} · <time dateTime={request.dataSolicitacao}>{formatCivilDate(request.dataSolicitacao)}</time></span>
              </span>
              <RequestStatusBadge status={request.status} />
              <Icon className="work-row-arrow" name="diagonal" size={15} />
            </a></li>
          ))}
        </ul>
      )}
      <a className="work-section-link" href={panelHref('solicitacoes')}>Consultar atendimentos <Icon name="arrow" size={15} /></a>
    </section>
  )
}

function OrderQueue({ orders, technical, inProgress }: { orders?: Order[]; technical: boolean; inProgress: number }) {
  const active = orders?.filter(({ status }) => ['em_execucao', 'atribuida', 'aguardando_atribuicao'].includes(status))
  const ordered = active?.toSorted((first, second) => Number(second.status === 'em_execucao') - Number(first.status === 'em_execucao'))
  return (
    <section className="dashboard-card work-surface" aria-labelledby="work-orders-title">
      <header className="work-section-header">
        <div><h2 id="work-orders-title">{technical ? 'Minhas ordens' : 'Fila de serviços'}</h2><p>Ordens em execução ou aguardando início.</p></div>
        <span className="work-list-icon"><Icon name="tools" size={18} /></span>
      </header>
      {!ordered ? (
        <div className="work-empty"><p><strong>{inProgress} serviços em execução na amostra.</strong></p>
          <p>O detalhe das ordens está disponível com a API.</p>
          <a className="text-link" href="#projeto">Explorar a prévia</a>
        </div>
      ) : ordered.length === 0 ? <p className="work-empty">Nenhuma ordem em andamento ou aguardando ação.</p> : (
        <ul className="work-list">
          {ordered.slice(0, 4).map((order) => (
            <li key={order.id}><a href={panelHref('servicos', { ordem: order.id })}>
              <span className="work-list-icon"><Icon name="tools" size={18} /></span>
              <span className="work-list-copy"><strong>{order.escopo}</strong><span>{order.cliente.nome}</span></span>
              <span className="work-order-status" data-running={order.status === 'em_execucao'}>{orderStatusLabels[order.status]}</span>
              <Icon className="work-row-arrow" name="diagonal" size={15} />
            </a></li>
          ))}
        </ul>
      )}
      {ordered && <a className="work-section-link" href={panelHref('servicos')}>Consultar ordens <Icon name="arrow" size={15} /></a>}
    </section>
  )
}

function BudgetDecisions({ requests }: { requests: DashboardRequest[] }) {
  const load = useCallback((signal: AbortSignal) => listPendingDecisions(requests, signal), [requests])
  const { result, retry } = useAsyncData(load)
  return (
    <section className="dashboard-card work-surface" aria-labelledby="work-budget-title">
      <header className="work-section-header">
        <div><h2 id="work-budget-title">Orçamentos aguardando decisão</h2>
          <p>Até {budgetQuoteLimit} cotações por atendimento, entre os {budgetRequestLimit} atendimentos em aberto mais recentes.</p></div>
        <span className="work-list-icon"><Icon name="quote" size={18} /></span>
      </header>
      {result.status === 'loading' && <DataState status="loading" message="Consultando orçamentos…" />}
      {result.status === 'error' && <DataState status="error" message="Não foi possível consultar os orçamentos." onRetry={retry} />}
      {result.status === 'ready' && (result.data.length === 0
        ? <p className="work-empty">Nenhum orçamento enviado nas cotações consultadas.</p>
        : <ul className="work-list">
          {result.data.slice(0, 4).map(({ budget, quote, request }) => (
            <li key={budget.id}><a href={panelHref('orcamentos', { atendimento: request.id, cotacao: quote.id, orcamento: budget.id })}>
              <span className="work-list-icon"><Icon name="quote" size={18} /></span>
              <span className="work-list-copy"><strong>{request.cliente}</strong><span>{request.descricao} · Versão {budget.versao}</span></span>
              <span className="work-order-status">Enviado</span>
              <Icon className="work-row-arrow" name="diagonal" size={15} />
            </a></li>
          ))}
        </ul>)}
      <a href={panelHref('orcamentos')} className="work-section-link">Consultar todos os atendimentos para orçamento <Icon name="arrow" size={15} /></a>
    </section>
  )
}

export function OperationsOverview() {
  const profile = useProfile()
  const role = profile?.papel
  const technical = role === 'tecnico'
  const firstName = profile?.nome.trim().split(/\s+/)[0]
  const { result, retry } = useDashboard()
  const snapshot = result.status === 'ready' ? result.data : undefined
  const open = snapshot?.requests.filter(({ status }) => status === 'pendente') ?? []
  const actions = workActions(role)
  const primaryAction = actions.find(({ icon }) => icon === (technical ? 'tools' : 'plus'))
  const secondaryAction = actions.find(({ icon }) => icon === 'users')
  const heroActions = [primaryAction, secondaryAction].filter((action) => action !== undefined)
  const quickActions = actions.filter(({ href }) => !heroActions.some((action) => action.href === href))

  return (
    <div className="operations-overview">
      <header className="work-intro">
        <div>
          <h1>Visão geral</h1>
          <p>{technical ? 'Acompanhe os serviços da sua fila de trabalho.'
            : 'Acompanhe as atividades do seu chaveiro.'}</p>
        </div>
        <div className="work-date"><Icon name="calendar" size={17} /><span>{currentDate.format(new Date())}</span></div>
      </header>

      <WorkBanner technical={technical} firstName={firstName} actions={heroActions} />

      {result.status === 'loading' && <DataState status="loading" message="Carregando os dados da operação…" />}
      {result.status === 'error' && <DataState status="error" message="Não foi possível carregar a operação." onRetry={retry} />}
      {!snapshot && quickActions.length > 0 && <QuickActions links={quickActions} />}

      {snapshot && (
        <>
          <OverviewSummary snapshot={snapshot} technical={technical} />
          {!technical && <DashboardCharts byStatus={snapshot.byStatus} monthly={snapshot.monthly} />}
          <div className="work-queue">
            <div className="work-queue-column">
              {technical
                ? <OrderQueue orders={snapshot.ordens} technical={technical} inProgress={snapshot.inProgress} />
                : <OpenRequests requests={open} />}
              {!technical && quickActions.length > 0 && <QuickActions links={quickActions} />}
            </div>
            <div className="work-queue-column">
              {technical
                ? quickActions.length > 0 && <QuickActions links={quickActions} />
                : <>
                  <OrderQueue orders={snapshot.ordens} technical={technical} inProgress={snapshot.inProgress} />
                  {usingMocks ? (
                    <section className="dashboard-card work-surface" aria-labelledby="work-demo-budget-title">
                      <header className="work-section-header">
                        <div><h2 id="work-demo-budget-title">Orçamentos aguardando decisão</h2>
                          <p>As versões enviadas são consultadas na API.</p></div>
                        <span className="work-list-icon"><Icon name="quote" size={18} /></span>
                      </header>
                      <a href="#projeto" className="work-section-link">Abrir prévia dos módulos <Icon name="arrow" size={15} /></a>
                    </section>
                  ) : <BudgetDecisions requests={open} />}
                  {snapshot.scheduled !== undefined && (
                    <div className="dashboard-card work-agenda">
                      <span className="work-list-icon"><Icon name="calendar" size={18} /></span>
                      <span>Visitas agendadas</span><strong>{numberFormat.format(snapshot.scheduled)}</strong>
                    </div>
                  )}
                </>}
            </div>
          </div>
          {!technical && <RecentRequests requests={snapshot.requests} />}
        </>
      )}
    </div>
  )
}
