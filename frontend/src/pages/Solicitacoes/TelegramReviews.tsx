import { useEffect, useState } from 'react'
import { getJson } from '../../services/http'
import { formatTimestamp, isTimestamp } from '../../utils/dates'

type Review = {
  id: string
  received_at: string
  tipo: string | null
  categoria: string
  tem_foto: boolean
  revisao_pendente: boolean
}

const categories: Record<string, string> = {
  copia_chave: 'Cópia de chave', troca_fechadura: 'Troca de fechadura',
  abertura_residencial: 'Abertura residencial', abertura_automotiva: 'Abertura de veículo',
  cadeado: 'Cadeado', outro: 'Serviço a identificar',
}
const types: Record<string, string> = {
  duvida: 'Dúvida', reclamacao: 'Reclamação', solicitacao: 'Solicitação', urgencia: 'Urgência',
}

function isReview(value: unknown): value is Review {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<Review>
  return typeof row.id === 'string' && isTimestamp(row.received_at) && typeof row.categoria === 'string' &&
    (row.tipo === null || typeof row.tipo === 'string') && typeof row.tem_foto === 'boolean' &&
    typeof row.revisao_pendente === 'boolean'
}

export function TelegramReviews() {
  const [reviews, setReviews] = useState<Review[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const unmount = new AbortController()
    let timer: number | undefined

    async function refresh() {
      try {
        if (document.visibilityState !== 'visible') return
        const signal = AbortSignal.any([unmount.signal, AbortSignal.timeout(8000)])
        const data = await getJson('/triagens/telegram', signal)
        if (!Array.isArray(data) || !data.every(isReview)) throw new Error('Triagens inválidas.')
        if (!unmount.signal.aborted) {
          setReviews(data)
          setFailed(false)
        }
      } catch {
        if (!unmount.signal.aborted) setFailed(true)
      } finally {
        if (!unmount.signal.aborted) timer = window.setTimeout(refresh, 5000)
      }
    }

    void refresh()
    return () => {
      unmount.abort()
      window.clearTimeout(timer)
    }
  }, [])

  return (
    <section className="requests-list module-surface" aria-labelledby="telegram-reviews-title">
      <div className="request-list-tools">
        <div className="module-list-heading">
          <h2 id="telegram-reviews-title">Triagens do Telegram</h2>
        </div>
        {failed && <p className="request-note" role="status">A atualização das triagens falhou. Tentando novamente.</p>}
        {!failed && !reviews && <p className="request-note" role="status">Carregando triagens…</p>}
        {reviews?.length === 0 && <p className="request-note">Nenhuma triagem recebida.</p>}
        {reviews && reviews.length > 0 && (
          <ul>
            {reviews.map(row => (
              <li key={row.id}>
                <strong>{Object.hasOwn(categories, row.categoria) ? categories[row.categoria] : categories.outro}</strong>
                {' · '}{row.tipo && Object.hasOwn(types, row.tipo) ? types[row.tipo] : 'A classificar'}
                {row.tem_foto ? ' · Com foto' : ''}
                {row.revisao_pendente ? ' · Revisão pendente' : ''}
                {' · '}<time dateTime={row.received_at}>{formatTimestamp(row.received_at)}</time>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
