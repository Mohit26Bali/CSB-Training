import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { agentApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatDay, hoursText, plural, statusLabel } from '../../format'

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

/** A number, a decorative bar and a link to the matching part of the queue: the number is always written. */
function BarRow({ label, value, max, to }: { label: string; value: number; max: number; to: string }) {
  return (
    <li className="py-1.5">
      <Link to={to} className="block min-h-11 py-1 hover:bg-sunken">
        <span className="flex items-baseline justify-between gap-3">
          <span>{label}</span>
          <span className="font-semibold">{value}</span>
        </span>
      </Link>
      <div aria-hidden="true" className="bar">
        <span style={{ width: `${max > 0 ? Math.round((value / max) * 100) : 0}%` }} />
      </div>
    </li>
  )
}

export function StatisticsPage() {
  const stats = useQuery({ queryKey: ['statistics'], queryFn: agentApi.statistics, refetchInterval: 30_000 })
  if (stats.isLoading) return <LoadingState label="Loading the figures…" />
  if (stats.isError || !stats.data) return <ErrorState message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} />
  const s = stats.data
  const active = s.open + s.inProgress + s.waitingOnCustomer
  const maxPriority = Math.max(1, ...s.activeByPriority.map((x) => x.count))
  const maxCategory = Math.max(1, ...s.byCategory.map((x) => x.count))
  return (
    <>
      <PageHeader title="Statistics" subtitle="What is waiting, what is late, and how customers rate the answers." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Needs attention" value={active} hint={`${s.waitingOnCustomer} waiting for the customer`} to="/agent/queue?tab=active" />
        <Tile label="Overdue" value={s.overdue} hint="Past a reply or resolution target" to="/agent/queue?overdue=true" tone={s.overdue > 0 ? 'bad' : undefined} />
        <Tile label="Unassigned" value={s.unassigned} to="/agent/queue?assignee=unassigned" />
        <Tile label="Yours" value={s.mine} to="/agent/queue?assignee=me" />
        <Tile label="Resolved or closed" value={`${s.resolutionRatePercent}%`} hint={`of ${s.total} complaints`} />
        <Tile label="Average time to resolve" value={s.averageResolutionHours > 0 ? hoursText(s.averageResolutionHours) : '—'} />
        <Tile label="Average rating" value={s.ratings > 0 ? `${s.averageRating} of 5` : '—'} hint={plural(s.ratings, 'rating')} />
        <Tile label="Waiting 3 days or more" value={s.waitingOverThreeDays} />
      </div>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="by-priority">
          <h2 id="by-priority" className="font-display text-xl font-semibold">
            Unfinished, by priority
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {s.activeByPriority.map((p) => (
              <BarRow key={p.name} label={statusLabel(p.name)} value={p.count} max={maxPriority} to={`/agent/queue?priority=${p.name}`} />
            ))}
          </ul>
        </section>
        <section aria-labelledby="by-category">
          <h2 id="by-category" className="font-display text-xl font-semibold">
            All complaints, by category
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {s.byCategory.map((c) => (
              <BarRow key={c.name} label={statusLabel(c.name)} value={c.count} max={maxCategory} to={`/agent/queue?tab=all&category=${c.name}`} />
            ))}
          </ul>
        </section>
        <section aria-labelledby="week" className="lg:col-span-2">
          <h2 id="week" className="font-display text-xl font-semibold">
            The last seven days
          </h2>
          <table className="mt-2 w-full max-w-xl text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="py-2 font-semibold">Day</th>
                <th scope="col" className="py-2 font-semibold">Filed</th>
                <th scope="col" className="py-2 font-semibold">Resolved</th>
              </tr>
            </thead>
            <tbody>
              {s.lastSevenDays.map((d) => (
                <tr key={d.date} className="border-b border-line">
                  <th scope="row" className="py-2 font-normal">{formatDay(d.date)}</th>
                  <td className="py-2">{d.filed}</td>
                  <td className="py-2">{d.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}
