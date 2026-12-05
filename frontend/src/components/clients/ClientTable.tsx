import type { Client } from '../../types/client'
import { usingMocks } from '../../services/http'
import { Icon } from '../ui/Icon'
import { formatClientDate, formatPhone } from './clientFormat'

interface ClientTableProps {
  clients: Client[]
  onView: (id: string) => void
  onEdit: (id: string) => void
}

export function ClientTable({ clients, onView, onEdit }: ClientTableProps) {
  return (
    <table className="client-table module-table" role="table">
      <caption className="sr-only">Clientes cadastrados</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">Nome</th>
          <th role="columnheader" scope="col">Telefone</th>
          {usingMocks && <th role="columnheader" scope="col">WhatsApp</th>}
          <th className="client-email-column" role="columnheader" scope="col">E-mail</th>
          <th role="columnheader" scope="col">Data de cadastro</th>
          <th role="columnheader" scope="col">Ações</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {clients.map((client) => (
          <tr key={client.id} role="row">
            <th role="rowheader" scope="row">
              <div className="module-record">
                <span className="module-record-icon" aria-hidden="true">
                  {client.nome.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toLocaleUpperCase('pt-BR')}
                </span>
                <span>{client.nome}</span>
              </div>
            </th>
            <td role="cell">
              <span className="client-mobile-label" aria-hidden="true">Telefone</span>
              {formatPhone(client.telefone) || <MissingValue />}
            </td>
            {usingMocks && <td role="cell">
              <span className="client-mobile-label" aria-hidden="true">WhatsApp</span>
              {formatPhone(client.whatsapp) || <MissingValue />}
            </td>}
            <td role="cell" className="client-email-column">
              <span className="client-mobile-label" aria-hidden="true">E-mail</span>
              {client.email || <MissingValue />}
            </td>
            <td role="cell">
              <span className="client-mobile-label" aria-hidden="true">Data de cadastro</span>
              <time dateTime={client.criadoEm}>{formatClientDate(client.criadoEm)}</time>
            </td>
            <td role="cell" className="module-table-actions">
              <div>
                <button type="button" aria-label={`Ver cadastro de ${client.nome}`} onClick={() => onView(client.id)}>
                  Ver <Icon name="arrow" size={14} />
                </button>
                <button type="button" aria-label={`Editar ${client.nome}`} onClick={() => onEdit(client.id)}>
                  Editar
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function MissingValue() {
  return <><span aria-hidden="true">—</span><span className="sr-only">Não informado</span></>
}
