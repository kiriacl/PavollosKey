import { Icon } from '../../components/ui/Icon'
import { ModuleHeading } from '../../components/ui/ModuleHeading'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { modules, panelHref } from '../../routes/routes'
import { usingMocks } from '../../services/http'
import type { ModuleId } from '../../types/panel'
import { ClientsPage } from '../Clientes/ClientsPage'
import { RequestsPage } from '../Solicitacoes/RequestsPage'
import { BudgetsPage } from './BudgetsPage'
import { HistoryPage } from './HistoryPage'
import { OrdersPage } from './OrdersPage'
import { SettingsPage } from './SettingsPage'

export function ModulePage({ id, requestId, query }: { id: ModuleId; requestId?: string; query: URLSearchParams }) {
  const create = query.get('acao') === 'novo'
  if (id === 'clientes') return <ClientsPage create={create} />
  if (id === 'solicitacoes') return <RequestsPage requestId={requestId} create={create} />

  const info = modules[id]
  const waitingForApi = id === 'visitas' || id === 'estoque'
  const livePage = !usingMocks && {
    orcamentos: <BudgetsPage key={query.toString()} selection={{
      atendimento: query.get('atendimento') ?? undefined,
      cotacao: query.get('cotacao') ?? undefined,
      orcamento: query.get('orcamento') ?? undefined,
    }} />,
    servicos: <OrdersPage key={query.toString()} initialOrder={query.get('ordem') ?? undefined} />,
    historico: <HistoryPage />,
    configuracoes: <SettingsPage />,
    visitas: null,
    estoque: null,
  }[id]
  return (
    <>
      <ModuleHeading title={info.title} description={info.description} icon={info.icon} />
      {livePage || <section className="operation-card module-scope" aria-labelledby="escopo-titulo">
        <div className="scope-heading">
          <h2 id="escopo-titulo">{waitingForApi ? 'Funcionalidades previstas' : 'Funcionalidades do módulo'}</h2>
          <StatusLabel proposal={waitingForApi}>{waitingForApi ? 'Aguardando API' : 'Disponível com a API'}</StatusLabel>
        </div>
        <p>{id === 'visitas' ? 'A API ainda não disponibiliza agenda de visitas.'
          : id === 'estoque' ? 'A API ainda não disponibiliza cadastro e movimentações de estoque.'
          : 'Acesse este módulo com uma sessão autenticada no modo API.'}</p>
        <ul>
          {info.scope.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <a href={panelHref()} className="button button-secondary">Voltar à visão geral <Icon name="arrow" size={17} /></a>
      </section>}
    </>
  )
}
