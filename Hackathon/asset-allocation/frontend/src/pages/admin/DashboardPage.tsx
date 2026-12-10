import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatDay, formatMoney, plural, statusLabel } from '../../format'

function Tile({ label, value, hint, to, tone }: { label: string; value: ReactNode; hint?: string; to?: string; tone?: 'bad' }) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={`break-words font-display text-3xl font-semibold ${tone === 'bad' ? 'text-bad' : 'text-ink'}`}>{value}</p>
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

/** A number, a decorative bar and a link to the matching part of the register: the number is always written. */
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

export function DashboardPage() {
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: adminApi.dashboard, refetchInterval: 30_000 })
  if (dashboard.isLoading) return <LoadingState label="Loading the overview…" />
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
  const d = dashboard.data
  const maxStatus = Math.max(1, ...d.byStatus.map((c) => c.count))
  const maxCategory = Math.max(1, ...d.byCategory.map((c) => c.count))

  return (
    <>
      <PageHeader title="Overview" subtitle="What is out, what is waiting, and what needs attention." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Waiting to be checked in" value={d.returnRequests} to="/admin/returns?view=asked" />
        <Tile label="Overdue" value={d.overdue} hint="Past their due date" to="/admin/returns?view=overdue" tone={d.overdue > 0 ? 'bad' : undefined} />
        <Tile label="Available" value={d.available} hint={`of ${d.totalAssets} in the register`} to="/admin/assets?status=AVAILABLE" />
        <Tile label="Value in use" value={formatMoney(d.assetValue)} hint="Excludes retired and lost" />
        <Tile label="Lost or stolen" value={d.lost} to="/admin/assets?status=LOST" tone={d.lost > 0 ? 'bad' : undefined} />
        <Tile label="In repair" value={d.inRepair} to="/admin/assets?status=IN_REPAIR" />
        <Tile label="Poor condition" value={d.poorCondition} hint="Still in stock or in use" />
        <Tile label="Left, still holding" value={d.leaversHolding} to="/admin/people?view=leavers" tone={d.leaversHolding > 0 ? 'bad' : undefined} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="by-status">
          <h2 id="by-status" className="font-display text-xl font-semibold">
            By status
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {d.byStatus.map((s) => (
              <BarRow key={s.key} label={statusLabel(s.key)} value={s.count} max={maxStatus} to={`/admin/assets?status=${s.key}`} />
            ))}
          </ul>
        </section>
        <section aria-labelledby="by-category">
          <h2 id="by-category" className="font-display text-xl font-semibold">
            By category
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {d.byCategory.map((c) => (
              <BarRow key={c.key} label={statusLabel(c.key)} value={c.count} max={maxCategory} to={`/admin/assets?category=${c.key}`} />
            ))}
          </ul>
        </section>
        <section aria-labelledby="oldest" className="lg:col-span-2">
          <h2 id="oldest" className="font-display text-xl font-semibold">
            Longest waiting to be checked in
          </h2>
          {d.oldestRequests.length === 0 && <p className="mt-2 text-muted">Nothing is waiting.</p>}
          <ul className="mt-2 divide-y divide-line">
            {d.oldestRequests.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                <span>
                  <span className="font-semibold">{a.assetTag}</span> · {a.assetName}
                </span>
                <span className="text-sm text-muted">
                  {a.employeeName}, asked {formatDay(a.returnRequestedAt)}
                </span>
              </li>
            ))}
          </ul>
          {d.returnRequests > d.oldestRequests.length && (
            <p className="mt-2 text-muted">And {plural(d.returnRequests - d.oldestRequests.length, 'more')}.</p>
          )}
        </section>
      </div>
    </>
  )
}
