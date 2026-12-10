import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { complaintApi } from '../../api/endpoints'
import type { ComplaintStatus } from '../../api/types'
import { NewComplaintDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, PriorityBadge, Segmented, StatusBadge } from '../../components/ui'
import { cleanFilter, customerPrompt, formatDay, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
const TABS: { value: '' | ComplaintStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'WAITING_ON_CUSTOMER', label: 'Waiting for you' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
]

export function MyComplaintsPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<'' | ComplaintStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [filing, setFiling] = useState(false)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['mine', filter], queryFn: () => complaintApi.mine(filter), placeholderData: (previous) => previous })
  const filtered = status !== '' || term !== ''
  return (
    <>
      <PageHeader title="My complaints" subtitle="Where each one stands, and what we need from you." actions={<Button onClick={() => setFiling(true)}>New complaint</Button>} />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={status}
          options={TABS}
          onChange={(v) => {
            setStatus(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search your complaints"
          value={search}
          placeholder="Subject or CMP-2042"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your complaints…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && (
        <EmptyState title={filtered ? 'Nothing matches' : 'No complaints yet'} hint={filtered ? 'Try another tab or word.' : 'If something goes wrong, tell us here.'} />
      )}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((c) => {
            const prompt = customerPrompt(c)
            return (
              <li key={c.id}>
                <article className={`card space-y-2 p-4 sm:p-5 ${c.status === 'WAITING_ON_CUSTOMER' ? 'border-accent' : ''}`} aria-label={`${c.number}, ${c.subject}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={c.status} label={c.status === 'WAITING_ON_CUSTOMER' ? 'Waiting for you' : undefined} />
                    <PriorityBadge priority={c.priority} />
                    <span className="text-sm text-muted">
                      {c.number} · {statusLabel(c.category)} · {formatDay(c.createdAt)}
                    </span>
                  </div>
                  <h2 className="break-words font-display text-xl font-semibold">{c.subject}</h2>
                  {c.resolution && <p className="line-clamp-2 text-muted">{c.resolution}</p>}
                  {prompt && <p className="font-semibold text-accent">{prompt}</p>}
                  <Link to={`/complaints/${c.id}`} className="btn btn-secondary btn-compact" aria-label={`Open ${c.number}`}>
                    Open
                  </Link>
                </article>
              </li>
            )
          })}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {filing && <NewComplaintDialog onClose={() => setFiling(false)} onFiled={(c) => navigate(`/complaints/${c.id}`)} />}
    </>
  )
}
