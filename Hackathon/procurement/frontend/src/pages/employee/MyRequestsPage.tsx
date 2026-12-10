import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { requestApi } from '../../api/endpoints'
import type { RequestStatus } from '../../api/types'
import { NewRequestDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { amountOf, cleanFilter, countOf, formatDay, formatMoney, STATUSES, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10

export function MyRequestsPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<'' | RequestStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [adding, setAdding] = useState(false)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['mine', filter], queryFn: () => requestApi.mine(filter), placeholderData: (previous) => previous })
  const summary = useQuery({ queryKey: ['summary'], queryFn: requestApi.summary })
  const filtered = status !== '' || term !== ''
  const tabs = (['', ...STATUSES] as const).map((s) => {
    const n = countOf(summary.data, s)
    return { value: s, label: `${s ? statusLabel(s) : 'All'}${n === undefined ? '' : ` (${n})`}` }
  })
  return (
    <>
      <PageHeader title="My requests" subtitle="What you asked for, and where each one stands." actions={<Button onClick={() => setAdding(true)}>New request</Button>} />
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
          label="Search your requests"
          value={search}
          placeholder="Item, reason or PR-1042"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your requests…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title={filtered ? 'Nothing matches' : 'No requests yet'} hint={filtered ? 'Try another tab or word.' : 'Ask for the first thing your team needs.'} />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((r) => (
            <li key={r.id}>
              <article className="card space-y-2 p-4 sm:p-5" aria-label={`${r.number}, ${r.itemName}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={r.status} />
                  <span className="text-sm text-muted">
                    {r.number} · {r.categoryLabel} · {formatDay(r.submittedAt)}
                  </span>
                </div>
                <h2 className="break-words font-display text-xl font-semibold">{r.itemName}</h2>
                <p>
                  {r.quantity} × {formatMoney(r.estimatedUnitCost)} · <strong>{formatMoney(amountOf(r))}</strong>
                  {r.actualTotal !== null && <span className="text-muted"> paid</span>}
                </p>
                {(r.rejectionReason || r.closeReason) && <p className="line-clamp-2 text-muted">{r.rejectionReason ?? r.closeReason}</p>}
                {r.status === 'ORDERED' && <p className="font-semibold text-accent">Has it arrived? Open it to confirm.</p>}
                <Link to={`/requests/${r.id}`} className="btn btn-secondary btn-compact" aria-label={`Open ${r.number}`}>
                  Open
                </Link>
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {adding && <NewRequestDialog onClose={() => setAdding(false)} onSent={(r) => navigate(`/requests/${r.id}`)} />}
    </>
  )
}
