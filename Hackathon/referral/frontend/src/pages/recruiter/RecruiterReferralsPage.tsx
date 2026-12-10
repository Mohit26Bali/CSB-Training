import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { recruiterApi } from '../../api/endpoints'
import type { Referral, ReferralStatus } from '../../api/types'
import { MoveDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, SelectField, StatusBadge } from '../../components/ui'
import { cleanFilter, countOf, formatDay, moveLabel, STATUSES, statusLabel } from '../../format'
import { useDebounced, useMediaQuery } from '../../hooks'

function OpenLink({ r }: { r: Referral }) {
  return (
    <Link to={`/recruiter/referrals/${r.id}`} className="link inline-flex min-h-11 items-center font-semibold" aria-label={`Open ${r.number}, ${r.candidateName}`}>
      {r.number}
    </Link>
  )
}

function Moves({ r, onMove }: { r: Referral; onMove: (r: Referral, to: ReferralStatus) => void }) {
  if (r.allowedNext.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={`Actions for ${r.number}`}>
      {r.allowedNext.map((to, i) => (
        <Button key={to} compact variant={i === 0 ? 'primary' : 'secondary'} onClick={() => onMove(r, to)} aria-label={`${moveLabel(to)} ${r.number}`}>
          {moveLabel(to)}
        </Button>
      ))}
    </div>
  )
}

export function RecruiterReferralsPage() {
  const [params] = useSearchParams()
  const [status, setStatus] = useState<'' | ReferralStatus>((params.get('status') as ReferralStatus | null) ?? '')
  const [jobId, setJobId] = useState(params.get('jobId') ?? '')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [moving, setMoving] = useState<{ referral: Referral; to: ReferralStatus } | null>(null)
  const wide = useMediaQuery('(min-width: 1280px)')
  const roomy = useMediaQuery('(min-width: 640px)')
  const size = roomy ? 20 : 10
  const term = useDebounced(search.trim())

  const filter = cleanFilter({ status: status || undefined, jobId: jobId ? Number(jobId) : undefined, search: term, page, size })
  const list = useQuery({ queryKey: ['referrals', filter], queryFn: () => recruiterApi.referrals(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: recruiterApi.dashboard, refetchInterval: 30_000 })

  const reset = (fn: () => void) => {
    fn()
    setPage(0)
  }
  const tabs = (['', ...STATUSES] as const).map((s) => {
    const n = countOf(dashboard.data?.byStatus, s)
    return { value: s, label: `${s ? statusLabel(s) : 'Everything'}${n === undefined ? '' : ` (${n})`}` }
  })
  const move = (referral: Referral, to: ReferralStatus) => setMoving({ referral, to })

  return (
    <>
      <PageHeader title="Referrals" subtitle="One stage at a time, newest first." />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented label="Show" value={status} options={tabs} onChange={(v) => reset(() => setStatus(v))} />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SearchBox label="Search" value={search} placeholder="Candidate, role, referrer or REF-1042" onChange={(v) => reset(() => setSearch(v))} />
        <SelectField label="Job" value={jobId} onChange={(e) => reset(() => setJobId(e.target.value))}>
          <option value="">Any job</option>
          {dashboard.data?.byJob.map((j) => (
            <option key={j.jobId} value={j.jobId}>
              {j.title}
            </option>
          ))}
        </SelectField>
      </div>

      {list.isLoading && <LoadingState label="Loading referrals…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title="Nothing here" hint="Try another tab or fewer filters." />}

      {list.data && list.data.length > 0 && wide && (
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">Candidate</th>
                <th scope="col" className="px-3 py-3 font-semibold">Stage</th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-b-0">
                  <td className="max-w-lg px-4 py-2">
                    <OpenLink r={r} /> <span className="break-words font-medium">{r.candidateName}</span>
                    <p className="text-sm text-muted">
                      {r.jobTitle} · from {r.referrerName} · {formatDay(r.submittedAt)}
                    </p>
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex justify-end">
                      <Moves r={r} onMove={move} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {list.data && list.data.length > 0 && !wide && (
        <ul className="space-y-3">
          {list.data.map((r) => (
            <li key={r.id}>
              <article className="card space-y-2 p-4" aria-label={`${r.number}, ${r.candidateName}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <OpenLink r={r} />
                  <StatusBadge status={r.status} />
                </div>
                <h2 className="break-words font-display text-lg font-semibold">{r.candidateName}</h2>
                <p className="text-sm text-muted">
                  {r.jobTitle} · from {r.referrerName} · {formatDay(r.submittedAt)}
                </p>
                <Moves r={r} onMove={move} />
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={size} />}
      {moving && <MoveDialog referral={moving.referral} to={moving.to} onClose={() => setMoving(null)} />}
    </>
  )
}
