import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { managerApi } from '../../api/endpoints'
import type { RequestStatus } from '../../api/types'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatDay, formatMoney, plural, statusLabel } from '../../format'

function Tile({ label, value, hint, to }: { label: string; value: ReactNode; hint?: string; to?: string }) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="break-words font-display text-3xl font-semibold text-ink">{value}</p>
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

export function DashboardPage() {
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: managerApi.dashboard, refetchInterval: 30_000 })
  if (dashboard.isLoading) return <LoadingState label="Loading the figures…" />
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
  const d = dashboard.data
  const of = (status: RequestStatus) => d.byStatus.find((s) => s.status === status) ?? { status, count: 0, amount: 0 }
  const used = d.monthlyBudget > 0 ? Math.min(100, Math.round((d.spentThisMonth / d.monthlyBudget) * 100)) : 0
  const tile = (status: RequestStatus, label: string) => (
    <Tile label={label} value={of(status).count} hint={formatMoney(of(status).amount)} to={`/manager/review?status=${status}`} />
  )
  return (
    <>
      <PageHeader title="Dashboard" subtitle="This month’s budget, and what is waiting." />
      <section aria-label="Budget" className="card p-5">
        <p className="text-sm font-medium text-muted">Still free this month</p>
        <p className="break-words font-display text-4xl font-semibold">{formatMoney(d.remainingThisMonth)}</p>
        <p className="mt-1 text-muted">
          {formatMoney(d.spentThisMonth)} of {formatMoney(d.monthlyBudget)} committed ({used}%)
        </p>
        <div aria-hidden="true" className="bar mt-3">
          <span style={{ width: `${used}%` }} />
        </div>
      </section>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {tile('PENDING', 'Waiting for a decision')}
        {tile('APPROVED', 'To be ordered')}
        {tile('ORDERED', 'On the way')}
      </div>
      {d.oldestPendingAt && <p className="mt-3 text-muted">The oldest undecided request is from {formatDay(d.oldestPendingAt)}.</p>}
      <section aria-labelledby="by-category" className="mt-8">
        <h2 id="by-category" className="font-display text-xl font-semibold">
          Committed this month, by category
        </h2>
        {d.spendByCategory.length === 0 && <p className="mt-2 text-muted">Nothing approved yet this month.</p>}
        <ul className="mt-2 divide-y divide-line">
          {d.spendByCategory.map((c) => (
            <li key={c.category} className="py-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-1">
                <span>
                  {c.categoryLabel} <span className="text-sm text-muted">({plural(c.count, 'request')})</span>
                </span>
                <span className="font-semibold">{formatMoney(c.amount)}</span>
              </div>
              <div aria-hidden="true" className="bar">
                <span style={{ width: `${Math.round((c.amount / Math.max(1, d.spentThisMonth)) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-muted">
          Also: {d.byStatus.filter((s) => !['PENDING', 'APPROVED', 'ORDERED'].includes(s.status)).map((s) => `${s.count} ${statusLabel(s.status).toLowerCase()}`).join(', ')}.
        </p>
      </section>
    </>
  )
}
