import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { agentApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { plural, statusLabel } from '../../format'

function Tile({ label, value, hint, to, tone }: { label: string; value: ReactNode; hint?: string; to?: string; tone?: 'bad' }) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={`font-display text-3xl font-semibold ${tone === 'bad' ? 'text-bad' : 'text-ink'}`}>{value}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </>
  )
  return to ? (
    <Link to={to} className="card block p-5 transition-colors hover:bg-sunken">
      {body}
    </Link>
  ) : (
    <div className="card p-5">{body}</div>
  )
}

export function AgentDashboardPage() {
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: agentApi.dashboard, refetchInterval: 30_000 })
  if (dashboard.isLoading) return <LoadingState label="Loading the figures…" />
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
  const d = dashboard.data
  const maxPriority = Math.max(1, ...d.activeByPriority.map((x) => x.count))
  const maxCategory = Math.max(1, ...d.byCategory.map((x) => x.count))
  return (
    <>
      <PageHeader title="Dashboard" subtitle="What is open, what is late, and what is yours." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Overdue" value={d.breached} to="/agent/queue?overdue=true" tone={d.breached > 0 ? 'bad' : undefined} />
        <Tile label="At risk" value={d.atRisk} hint="Under a quarter of the time left" to="/agent/queue" />
        <Tile label="Unassigned" value={d.unassigned} to="/agent/queue?assignee=unassigned" />
        <Tile label="Yours" value={d.mine} to="/agent/queue?assignee=me" />
        <Tile label="Open" value={d.open} to="/agent/queue?tab=OPEN" />
        <Tile label="In progress" value={d.inProgress} to="/agent/queue?tab=IN_PROGRESS" />
        <Tile label="Resolved" value={d.resolved} to="/agent/queue?tab=RESOLVED" />
        <Tile label="Average time to resolve" value={d.averageResolutionHours > 0 ? plural(Math.round(d.averageResolutionHours), 'hour') : '—'} />
      </div>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="by-priority">
          <h2 id="by-priority" className="font-display text-xl font-semibold">
            Unfinished, by priority
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {d.activeByPriority.map((p) => (
              <li key={p.name} className="py-1.5">
                <Link to={`/agent/queue?priority=${p.name}`} className="block min-h-11 py-1 hover:bg-sunken">
                  <span className="flex items-baseline justify-between gap-3">
                    <span>{statusLabel(p.name)}</span>
                    <span className="font-semibold">{p.count}</span>
                  </span>
                </Link>
                <div aria-hidden="true" className="bar">
                  <span style={{ width: `${Math.round((p.count / maxPriority) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="by-category">
          <h2 id="by-category" className="font-display text-xl font-semibold">
            All tickets, by category
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {d.byCategory.map((c) => (
              <li key={c.name} className="py-2">
                <div className="flex items-baseline justify-between gap-3 py-1">
                  <span>{statusLabel(c.name)}</span>
                  <span className="font-semibold">{c.count}</span>
                </div>
                <div aria-hidden="true" className="bar">
                  <span style={{ width: `${Math.round((c.count / maxCategory) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
