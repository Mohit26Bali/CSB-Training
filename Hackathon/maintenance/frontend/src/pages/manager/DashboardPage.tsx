import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { managerApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { categoryLabel, hoursText, plural, statusLabel } from '../../format'

function Tile({ label, value, hint, to, tone }: { label: string; value: ReactNode; hint?: string; to?: string; tone?: 'bad' }) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={`font-display text-4xl font-semibold ${tone === 'bad' ? 'text-bad' : 'text-ink'}`}>{value}</p>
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

/** A row with a number, a bar and a link to the matching part of the queue. The bar is decoration: the number is always written. */
function BarRow({ label, value, max, to, bad }: { label: string; value: number; max: number; to?: string; bad?: boolean }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  const text = (
    <span className="flex items-baseline justify-between gap-3">
      <span>{label}</span>
      <span className="font-semibold">{value}</span>
    </span>
  )
  return (
    <li className="py-1.5">
      {to ? (
        <Link to={to} className="block min-h-11 py-1 hover:bg-sunken">
          {text}
        </Link>
      ) : (
        <div className="py-1">{text}</div>
      )}
      <div aria-hidden="true" className={`bar ${bad ? 'bar-bad' : ''}`}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </li>
  )
}

export function DashboardPage() {
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: managerApi.dashboard, refetchInterval: 30_000 })
  if (dashboard.isLoading) return <LoadingState label="Loading the overview…" />
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
  const d = dashboard.data
  const attention = d.open + d.assigned + d.inProgress
  const statuses = [
    { id: 'OPEN', value: d.open },
    { id: 'ASSIGNED', value: d.assigned },
    { id: 'IN_PROGRESS', value: d.inProgress },
    { id: 'RESOLVED', value: d.resolved },
    { id: 'CLOSED', value: d.closed },
    { id: 'CANCELLED', value: d.cancelled },
  ]
  const maxStatus = Math.max(1, ...statuses.map((s) => s.value))
  const maxCategory = Math.max(1, ...d.byCategory.map((c) => c.total))
  const maxLoad = Math.max(1, ...d.technicianLoad.map((t) => t.activeJobs))

  return (
    <>
      <PageHeader title="Overview" subtitle="Where requests stand, what is late, and who is busy." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Need attention" value={attention} hint="Open, assigned and in progress" to="/manager/requests?tab=attention" />
        <Tile label="Overdue" value={d.overdue} hint="Past their target time" to="/manager/requests?tab=attention&overdue=true" tone={d.overdue > 0 ? 'bad' : undefined} />
        <Tile label="Emergencies" value={d.emergencies} hint="Still being dealt with" to="/manager/requests?tab=attention&priority=EMERGENCY" tone={d.emergencies > 0 ? 'bad' : undefined} />
        <Tile label="Average time to resolve" value={d.averageResolutionHours > 0 ? hoursText(d.averageResolutionHours) : '—'} hint="Across everything resolved so far" />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="where">
          <h2 id="where" className="font-display text-xl font-semibold">
            Where requests are
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {statuses.map((s) => (
              <BarRow key={s.id} label={statusLabel(s.id)} value={s.value} max={maxStatus} to={`/manager/requests?tab=${s.id}`} />
            ))}
          </ul>
        </section>

        <section aria-labelledby="waiting">
          <h2 id="waiting" className="font-display text-xl font-semibold">
            How long active requests have waited
          </h2>
          <ul className="mt-2 divide-y divide-line">
            <BarRow label="Under 2 days" value={d.fresh} max={Math.max(1, d.fresh, d.aging, d.stale)} to="/manager/requests?tab=attention&aging=FRESH" />
            <BarRow label="2 to 4 days" value={d.aging} max={Math.max(1, d.fresh, d.aging, d.stale)} to="/manager/requests?tab=attention&aging=AGING" />
            <BarRow label="5 days or more" value={d.stale} max={Math.max(1, d.fresh, d.aging, d.stale)} to="/manager/requests?tab=attention&aging=STALE" bad />
          </ul>
        </section>

        <section aria-labelledby="kinds">
          <h2 id="kinds" className="font-display text-xl font-semibold">
            By kind of problem
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {d.byCategory.map((c) => (
              <li key={c.category} className="py-1.5">
                <div className="flex items-baseline justify-between gap-3 py-1">
                  <span>{categoryLabel(c.category)}</span>
                  <span className="text-sm text-muted">
                    <span className="font-semibold text-ink">{c.total}</span> in all · {c.active} active · {c.resolved} resolved
                  </span>
                </div>
                <div aria-hidden="true" className="bar">
                  <span style={{ width: `${Math.round((c.total / maxCategory) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="load">
          <h2 id="load" className="font-display text-xl font-semibold">
            Technician workload
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {d.technicianLoad.map((t) => (
              <li key={t.id} className="py-1.5">
                <div className="flex items-baseline justify-between gap-3 py-1">
                  <span>
                    {t.name}
                    <span className="text-sm text-muted">
                      {' '}
                      · {categoryLabel(t.trade)}
                      {!t.active && ' · unavailable'}
                    </span>
                  </span>
                  <span className="font-semibold">{plural(t.activeJobs, 'job')}</span>
                </div>
                <div aria-hidden="true" className="bar">
                  <span style={{ width: `${Math.round((t.activeJobs / maxLoad) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3">
            <Link to="/manager/technicians" className="link">
              Manage technicians
            </Link>
          </p>
        </section>
      </div>
    </>
  )
}
