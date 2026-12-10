import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { claimApi } from '../../api/endpoints'
import type { ClaimStatus } from '../../api/types'
import { Pager, SearchBox } from '../../components/parts'
import { EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { cleanFilter, countOf, formatDay, STATUSES, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10

export function MyClaimsPage() {
  const [status, setStatus] = useState<'' | ClaimStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['mine', filter], queryFn: () => claimApi.mine(filter), placeholderData: (previous) => previous })
  const summary = useQuery({ queryKey: ['summary'], queryFn: claimApi.summary })
  const filtered = status !== '' || term !== ''
  const tabs = (['', ...STATUSES] as const).map((s) => {
    const n = countOf(summary.data, s)
    return { value: s, label: `${s ? statusLabel(s) : 'All'}${n === undefined ? '' : ` (${n})`}` }
  })
  return (
    <>
      <PageHeader title="My claims" subtitle="Where each repair stands, and what we need from you." />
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
          label="Search your claims"
          value={search}
          placeholder="Product, problem or WC-1042"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your claims…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title={filtered ? 'Nothing matches' : 'No claims yet'} hint="If something under warranty breaks, file a claim from My products." />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((c) => (
            <li key={c.id}>
              <article className={`card space-y-2 p-4 sm:p-5 ${c.status === 'NEEDS_INFO' ? 'border-accent' : ''}`} aria-label={`${c.number}, ${c.productName}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={c.status} label={statusLabel(c.status)} />
                  <span className="text-sm text-muted">
                    {c.number} · {formatDay(c.createdAt)}
                  </span>
                </div>
                <h2 className="break-words font-display text-lg font-semibold">
                  {c.brand} {c.productName}
                </h2>
                <p className="line-clamp-2">{c.issueDescription}</p>
                {c.status === 'NEEDS_INFO' && <p className="font-semibold text-accent">We have a question for you.</p>}
                {!c.receiptFile && c.status === 'PENDING' && <p className="font-semibold text-[var(--asked)]">Add the receipt so this can be approved.</p>}
                <Link to={`/claims/${c.id}`} className="btn btn-secondary btn-compact" aria-label={`Open ${c.number}`}>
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
