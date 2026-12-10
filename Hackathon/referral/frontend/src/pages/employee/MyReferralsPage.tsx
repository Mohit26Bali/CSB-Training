import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { referralApi } from '../../api/endpoints'
import type { ReferralStatus } from '../../api/types'
import { Pager, SearchBox } from '../../components/parts'
import { EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { cleanFilter, countOf, formatDay, STATUSES, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10

export function MyReferralsPage() {
  const [status, setStatus] = useState<'' | ReferralStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['mine', filter], queryFn: () => referralApi.mine(filter), placeholderData: (previous) => previous })
  const summary = useQuery({ queryKey: ['summary'], queryFn: referralApi.summary })
  const filtered = status !== '' || term !== ''
  const tabs = (['', ...STATUSES] as const).map((s) => {
    const n = countOf(summary.data, s)
    return { value: s, label: `${s ? statusLabel(s) : 'All'}${n === undefined ? '' : ` (${n})`}` }
  })
  return (
    <>
      <PageHeader title="My referrals" subtitle="Where each person you put forward stands." />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={status}
          options={tabs}
          onChange={(v) => {
            setStatus(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search your referrals"
          value={search}
          placeholder="Name, role or REF-1042"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your referrals…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title={filtered ? 'Nothing matches' : 'No referrals yet'} hint={filtered ? 'Try another tab or word.' : 'Pick a role and put someone forward.'} />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((r) => (
            <li key={r.id}>
              <article className="card space-y-2 p-4 sm:p-5" aria-label={`${r.number}, ${r.candidateName}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={r.status} />
                  <span className="text-sm text-muted">
                    {r.number} · {formatDay(r.submittedAt)}
                  </span>
                </div>
                <h2 className="break-words font-display text-xl font-semibold">{r.candidateName}</h2>
                <p className="text-muted">{r.jobTitle}</p>
                {r.statusNote && <p className="line-clamp-2">{r.statusNote}</p>}
                <Link to={`/referrals/${r.id}`} className="btn btn-secondary btn-compact" aria-label={`Open ${r.number}`}>
                  Open
                </Link>
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
    </>
  )
}
