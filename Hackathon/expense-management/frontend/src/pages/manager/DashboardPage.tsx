import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { managerApi } from '../../api/endpoints'
import { useToast } from '../../components/Toast'
import { Button, ErrorState, Field, LoadingState, PageHeader } from '../../components/ui'
import { formatDay, formatMoney, isoDay, plural } from '../../format'

function Tile({ label, value, hint, to }: { label: string; value: string | number; hint?: string; to?: string }) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="break-words font-display text-2xl font-semibold">{value}</p>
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

function Export() {
  const toast = useToast()
  const [now] = useState(() => new Date())
  const [from, setFrom] = useState(isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)))
  const [to, setTo] = useState(isoDay(now))
  const download = useMutation({
    mutationFn: () => managerApi.export(from, to),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `expenses-${from}-to-${to}.csv`
      a.click()
      URL.revokeObjectURL(url)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <section aria-labelledby="export" className="card mt-8 p-5">
      <h2 id="export" className="font-display text-xl font-semibold">
        Export for accounts
      </h2>
      <p className="text-sm text-muted">Approved and paid claims, by the date of the expense, as a CSV file.</p>
      <form
        className="mt-3 grid items-end gap-3 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault()
          download.mutate()
        }}
      >
        <Field label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button type="submit" loading={download.isPending} disabled={!from || !to}>
          Download CSV
        </Button>
      </form>
    </section>
  )
}

export function DashboardPage() {
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: managerApi.dashboard, refetchInterval: 30_000 })
  if (dashboard.isLoading) return <LoadingState label="Loading the overview…" />
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
  const d = dashboard.data
  const s = d.summary
  const max = Math.max(1, ...d.approvedByCategory.map((c) => c.amount))
  return (
    <>
      <PageHeader title="Overview" subtitle="What is waiting for a decision, and what is waiting to be paid." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Waiting for a decision" value={s.pendingCount} hint={formatMoney(s.pendingAmount)} to="/manager/review?status=PENDING" />
        <Tile label="Needing a second approval" value={d.awaitingSecondCount} to="/manager/review?status=AWAITING_SECOND" />
        <Tile label="To pay" value={d.toPayCount} hint={formatMoney(d.toPayAmount)} to="/manager/review?status=APPROVED" />
        <Tile label="Paid" value={s.paidCount} hint={formatMoney(s.paidAmount)} to="/manager/review?status=PAID" />
        <Tile label="Approved in all" value={formatMoney(s.approvedAmount)} hint={plural(s.approvedCount, 'claim')} />
        <Tile label="Rejected" value={s.rejectedCount} hint={formatMoney(s.rejectedAmount)} to="/manager/review?status=REJECTED" />
        <Tile label="Returned for changes" value={s.returnedCount} to="/manager/review?status=RETURNED" />
        <Tile label="Oldest waiting since" value={d.oldestPendingAt ? formatDay(d.oldestPendingAt) : '—'} />
      </div>
      <section aria-labelledby="by-category" className="mt-8">
        <h2 id="by-category" className="font-display text-xl font-semibold">
          Approved spend by category
        </h2>
        <ul className="mt-2 divide-y divide-line">
          {d.approvedByCategory.map((c) => (
            <li key={c.category} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{c.categoryLabel}</span>
                <span className="text-sm text-muted">
                  <span className="font-semibold text-ink">{formatMoney(c.amount)}</span> · {plural(c.count, 'claim')}
                </span>
              </div>
              <div aria-hidden="true" className="bar mt-1">
                <span style={{ width: `${Math.round((c.amount / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <Export />
    </>
  )
}
