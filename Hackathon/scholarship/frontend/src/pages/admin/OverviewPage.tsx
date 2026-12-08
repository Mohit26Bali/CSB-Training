import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatMoney, percent, plural, waited } from '../../format'
import { useNow } from '../../hooks'

export function OverviewPage() {
  const now = useNow()
  const stats = useQuery({ queryKey: ['admin', 'statistics'], queryFn: adminApi.statistics, refetchInterval: 30_000 })
  if (stats.isPending) return <LoadingState />
  if (stats.isError) return <ErrorState message={errorMessage(stats.error)} onRetry={() => stats.refetch()} />
  const s = stats.data

  return (
    <>
      <PageHeader title="Overview" subtitle="Where the applications stand, and what has been awarded." />
      <dl className="mb-8 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
        <div className="bg-surface p-4">
          <dt className="text-sm text-muted">Waiting for a decision</dt>
          <dd className="mt-1 font-display text-3xl font-medium">{s.submitted}</dd>
          <dd className="mt-1 text-sm text-muted">
            {s.oldestWaitingAt ? `Oldest has waited ${waited(s.oldestWaitingAt, now)}. ` : 'Nothing is waiting. '}
            {s.submitted > 0 && (
              <Link to="/admin/applications" className="link inline-flex min-h-11 items-center">
                Open the review
              </Link>
            )}
          </dd>
        </div>
        <Stat label="Approved" value={String(s.approved)} note={`${percent(s.approvalRate)}% of those decided`} />
        <Stat label="Rejected" value={String(s.rejected)} note={s.withdrawn > 0 ? `${plural(s.withdrawn, 'application')} withdrawn` : 'None withdrawn'} />
        <Stat label="Awarded so far" value={formatMoney(s.totalAwarded)} note="What each approval promised" />
      </dl>

      <section aria-labelledby="by">
        <h2 id="by" className="mb-2 font-display text-xl font-medium">
          By scholarship
        </h2>
        <ul className="space-y-2">
          {s.byProgram.map((p) => (
            <li key={p.programId} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="text-base font-semibold">{p.name}</h3>
                <p className="mt-1 text-muted">
                  {plural(p.total, 'application')}: {p.submitted} waiting, {p.approved} approved, {p.rejected} rejected
                  {p.withdrawn > 0 ? `, ${p.withdrawn} withdrawn` : ''}. Average score {p.averageScore}.
                </p>
                <p className="text-muted">
                  {p.awards === null ? `${p.approved} awards given, no limit` : `${p.approved} of ${plural(p.awards, 'award')} given`} · {formatMoney(p.awardedAmount)} awarded
                </p>
              </div>
              {p.submitted > 0 && (
                <Link to={`/admin/applications?program=${p.programId}`} className="btn btn-secondary btn-compact">
                  Review {p.submitted} waiting<span className="sr-only"> for {p.name}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-medium">{value}</dd>
      <dd className="mt-1 text-sm text-muted">{note}</dd>
    </div>
  )
}
