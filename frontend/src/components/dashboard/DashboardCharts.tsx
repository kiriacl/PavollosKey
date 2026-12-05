import type { MonthlyRequestCount, RequestCounts } from '../../types/dashboard'
import { requestStatusLabels, visibleRequestStatuses } from '../requests/requestStatusLabels'
import { Icon } from '../ui/Icon'

const shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
const fullMonth = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const numbers = new Intl.NumberFormat('pt-BR')
const statusColors: Record<keyof RequestCounts, string> = {
  pendente: 'var(--chart-status-pending)',
  em_atendimento: 'var(--chart-status-active)',
  resolvida: 'var(--chart-status-complete)',
  cancelada: 'var(--chart-status-cancelled)',
}

interface DashboardChartsProps {
  byStatus: RequestCounts
  monthly: MonthlyRequestCount[]
}

export function DashboardCharts({ byStatus, monthly }: DashboardChartsProps) {
  const largestMonth = Math.max(1, ...monthly.map(({ count }) => count))
  const step = Math.ceil(largestMonth / 4)
  const axis = [4, 3, 2, 1, 0].map((multiple) => step * multiple)
  const firstMonth = monthly.at(0)?.month
  const lastMonth = monthly.at(-1)?.month
  const total = visibleRequestStatuses.reduce((count, status) => count + byStatus[status], 0)
  const segments: string[] = []
  let offset = 0
  for (const status of visibleRequestStatuses) {
    if (byStatus[status] === 0) continue
    const end = offset + (byStatus[status] / total) * 100
    segments.push(`${statusColors[status]} ${offset}% ${end}%`)
    offset = end
  }

  return (
    <div className="dashboard-charts">
      <section className="dashboard-card dashboard-chart" aria-labelledby="dashboard-trend-title">
        <header className="dashboard-chart-header">
          <h2 id="dashboard-trend-title">Atendimentos por mês</h2>
          {firstMonth && lastMonth && (
            <p className="dashboard-period"><Icon name="calendar" size={15} />{fullMonth.formatRange(firstMonth, lastMonth)}</p>
          )}
        </header>
        {firstMonth && lastMonth ? (
          <div className="trend-chart-body">
            <ol className="trend-chart-axis" aria-hidden="true">
              {axis.map((value) => <li key={value}>{numbers.format(value)}</li>)}
            </ol>
            <ol className="trend-chart" role="list">
              {monthly.map(({ month, count }, index) => {
                const label = month.toISOString().slice(0, 7)
                return (
                  <li key={label}>
                    <span className="sr-only">{fullMonth.format(month)} · {count} {count === 1 ? 'solicitação' : 'solicitações'}</span>
                    <div className="trend-chart-column">
                      <div className="trend-chart-bar" data-latest={index === monthly.length - 1} aria-hidden="true" style={{ height: `${(count / (step * 4)) * 100}%` }}>
                        <strong>{numbers.format(count)}</strong>
                      </div>
                    </div>
                    <time dateTime={label} aria-hidden="true">{shortMonth.format(month).replace(/\.$/, '')}</time>
                  </li>
                )
              })}
            </ol>
          </div>
        ) : (
          <p className="dashboard-note">Nenhuma solicitação para montar a série mensal.</p>
        )}
      </section>
      <section className="dashboard-card dashboard-chart" aria-labelledby="dashboard-status-title">
        <header className="dashboard-chart-header">
          <h2 id="dashboard-status-title">Solicitações por status</h2>
        </header>
        {total === 0 ? (
          <p className="dashboard-note">Nenhuma solicitação para agrupar por status.</p>
        ) : (
          <div className="status-chart">
            <div className="status-chart-ring" style={{ backgroundImage: `conic-gradient(${segments.join(', ')}, var(--surface-subtle) 100%)` }}>
              <p><strong>{numbers.format(total)}</strong><span>no total</span></p>
            </div>
            <ul className="status-chart-legend" role="list">
              {visibleRequestStatuses.map((status) => (
                <li key={status}>
                  <span><i aria-hidden="true" style={{ backgroundColor: statusColors[status] }} />{requestStatusLabels[status]}</span>
                  <strong>{numbers.format(byStatus[status])}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}
