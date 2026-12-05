import { useCallback, useState } from 'react'
import { RecordHistory } from '../../components/requests/RecordHistory'
import { Icon } from '../../components/ui/Icon'
import { OperationHeading } from '../../components/ui/ModuleHeading'
import { OperationForm } from '../../components/ui/OperationForm'
import { ReadResult } from '../../components/ui/ReadResult'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useProfile } from '../../hooks/useProfile'
import {
  getOrder, listOrders, listTechnicians, orderStatusLabels, updateOrder, updateOrderStatus, type Order,
} from '../../services/operations'
import { formatTimestamp } from '../../utils/dates'

export function OrdersPage({ initialOrder = '' }: { initialOrder?: string }) {
  const query = useAsyncData(listOrders)
  const [orderId, setOrderId] = useState(initialOrder)
  const hasOrders = query.result.status === 'ready' && query.result.data.length > 0
  return (
    <div className="operation-grid order-workspace">
      <section className="operation-card order-queue">
        <OperationHeading title="Fila de serviços" icon="tools" />
        <ReadResult query={query} name="as ordens de serviço">
          {(orders) => orders.length ? (
            <ul className="order-queue-list">
              {orders.map((order) => (
                <li key={order.id}>
                  <button type="button" aria-pressed={order.id === orderId}
                    onClick={() => setOrderId((selected) => selected === order.id ? '' : order.id)}>
                    <span className="order-queue-label"><strong>{order.escopo}</strong><span>{order.cliente.nome}</span></span>
                    <Icon name="arrow" size={16} />
                    <OrderStatus status={order.status} />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p>Nenhuma ordem de serviço disponível.</p>}
        </ReadResult>
      </section>
      {orderId ? <OrderDetails key={orderId} id={orderId} onChange={(saved) =>
        query.updateData((orders) => orders.map((order) => order.id === saved.id ? saved : order))
      } /> : hasOrders && (
        <p className="operation-card operation-empty"><Icon name="tools" size={25} />Selecione uma ordem para ver os detalhes e acompanhar a execução.</p>
      )}
    </div>
  )
}

function OrderStatus({ status }: { status: Order['status'] }) {
  return <span className="operation-status" data-status={status}>{orderStatusLabels[status]}</span>
}

function OrderDetails({ id, onChange }: { id: string; onChange: (order: Order) => void }) {
  const profile = useProfile()
  const load = useCallback((signal: AbortSignal) => getOrder(id, signal), [id])
  const query = useAsyncData(load)
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)

  function save(order: Order) {
    query.updateData(() => order)
    onChange(order)
    setRevision((current) => current + 1)
    setNotice('Ordem atualizada.')
  }

  return (
    <section className="operation-card">
      <OperationHeading title="Detalhes da ordem" icon="requests" />
      <p className={notice ? 'form-notice' : 'sr-only'} role="status">{notice}</p>
      <ReadResult query={query} name="a ordem">
        {(order) => (
          <>
            <dl className="operation-details-grid">
              <div><dt>Cliente</dt><dd>{order.cliente.nome}</dd></div>
              <div><dt>Telefone</dt><dd>{order.cliente.telefone || 'Não informado'}</dd></div>
              <div><dt>Status</dt><dd><OrderStatus status={order.status} /></dd></div>
              <div><dt>Criação</dt><dd>{formatTimestamp(order.criado_em)}</dd></div>
              <div><dt>Local de execução</dt><dd>{order.local_execucao || 'Não informado'}</dd></div>
              <div><dt>Técnico atribuído</dt><dd>{order.tecnico_id || 'Aguardando atribuição'}</dd></div>
              <div className="operation-detail-wide"><dt>Escopo</dt><dd>{order.escopo}</dd></div>
              {order.observacao_execucao && <div className="operation-detail-wide"><dt>Observação de execução</dt><dd>{order.observacao_execucao}</dd></div>}
              {order.motivo_cancelamento && <div className="operation-detail-wide"><dt>Motivo do cancelamento</dt><dd>{order.motivo_cancelamento}</dd></div>}
            </dl>
            <div key={revision}>
              {profile?.papel === 'proprietario' && !['concluida', 'cancelada'].includes(order.status) && (
                <>
                  <AssignTechnician order={order} onSave={save} />
                  <details>
                    <summary>Cancelar ordem</summary>
                    <OperationForm label="Confirmar cancelamento" run={async (data) => {
                      save(await updateOrderStatus(id, 'cancelar', { motivo: String(data.get('motivo')).trim() }))
                    }}>
                      <label>Motivo<textarea name="motivo" maxLength={1000} required /></label>
                    </OperationForm>
                  </details>
                </>
              )}
              {profile?.papel === 'tecnico' && profile.id === order.tecnico_id && (
                <>
                  {order.status === 'atribuida' && <OperationForm label="Iniciar serviço" run={async () => {
                    save(await updateOrderStatus(id, 'iniciar'))
                  }} />}
                  {(order.status === 'atribuida' || order.status === 'em_execucao') && (
                    <OperationForm label="Salvar observação" run={async (data) => {
                      save(await updateOrder(id, String(data.get('observacao')).trim()))
                    }}>
                      <label>Observação de execução<textarea name="observacao" maxLength={2000} required defaultValue={order.observacao_execucao ?? ''} /></label>
                    </OperationForm>
                  )}
                  {order.status === 'em_execucao' && <OperationForm label="Concluir serviço" run={async () => {
                    save(await updateOrderStatus(id, 'concluir'))
                  }} />}
                </>
              )}
              <details>
                <summary>Histórico da ordem</summary>
                <RecordHistory recordId={id} order />
              </details>
            </div>
            <button className="text-link" type="button" onClick={query.retry}>Atualizar ordem</button>
          </>
        )}
      </ReadResult>
    </section>
  )
}

function AssignTechnician({ order, onSave }: { order: Order; onSave: (order: Order) => void }) {
  const query = useAsyncData(listTechnicians)
  return (
    <details>
      <summary>Atribuir técnico</summary>
      <ReadResult query={query} name="os técnicos">
        {(technicians) => technicians.length ? (
          <OperationForm label="Salvar atribuição" run={async (data) => {
            onSave(await updateOrderStatus(order.id, 'atribuir', { tecnico_id: String(data.get('tecnico')) }))
          }}>
            <label>Técnico
              <select name="tecnico" required defaultValue="">
                <option value="">Selecione um técnico</option>
                {technicians.filter(({ id }) => id !== order.tecnico_id).map(({ id, nome }) => <option key={id} value={id}>{nome}</option>)}
              </select>
            </label>
          </OperationForm>
        ) : <p>Nenhum técnico ativo cadastrado.</p>}
      </ReadResult>
    </details>
  )
}
