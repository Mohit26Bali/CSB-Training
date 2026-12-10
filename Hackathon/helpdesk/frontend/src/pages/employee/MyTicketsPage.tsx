import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { ticketApi } from '../../api/endpoints'
import type { TicketStatus } from '../../api/types'
import { NewTicketDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Sla } from '../../components/TicketParts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, PriorityBadge, Segmented, StatusBadge } from '../../components/ui'
import { cleanFilter, employeePrompt, formatDateTime, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
const TABS: { value: '' | TicketStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'WAITING_ON_EMPLOYEE', label: 'Waiting for you' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

export function MyTicketsPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<'' | TicketStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [raising, setRaising] = useState(false)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['mine', filter], queryFn: () => ticketApi.mine(filter), placeholderData: (previous) => previous })
  const filtered = status !== '' || term !== ''
  return (
    <>
      <PageHeader title="My tickets" subtitle="Where each one stands, and what we need from you." actions={<Button onClick={() => setRaising(true)}>New ticket</Button>} />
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
          label="Search your tickets"
          value={search}
          placeholder="Title or HD-1042"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your tickets…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title={filtered ? 'Nothing matches' : 'No tickets yet'} hint={filtered ? 'Try another tab or word.' : 'If something breaks, tell us here.'} />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((t) => {
            const prompt = employeePrompt(t)
            return (
              <li key={t.id}>
                <article className={`card space-y-2 p-4 sm:p-5 ${t.status === 'WAITING_ON_EMPLOYEE' ? 'border-accent' : ''}`} aria-label={`${t.number}, ${t.title}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={t.status} label={t.status === 'WAITING_ON_EMPLOYEE' ? 'Waiting for you' : undefined} />
                    <PriorityBadge priority={t.priority} />
                    <span className="text-sm text-muted">
                      {t.number} · {statusLabel(t.category)} · {formatDateTime(t.createdAt)}
                    </span>
                  </div>
                  <h2 className="break-words font-display text-xl font-semibold">{t.title}</h2>
                  <p>
                    <Sla ticket={t} forEmployee />
                  </p>
                  {t.resolution && <p className="line-clamp-2 text-muted">{t.resolution}</p>}
                  {prompt && <p className="font-semibold text-accent">{prompt}</p>}
                  <Link to={`/tickets/${t.id}`} className="btn btn-secondary btn-compact" aria-label={`Open ${t.number}`}>
                    Open
                  </Link>
                </article>
              </li>
            )
          })}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {raising && <NewTicketDialog onClose={() => setRaising(false)} onRaised={(t) => navigate(`/tickets/${t.id}`)} />}
    </>
  )
}
