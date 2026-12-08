import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { EventItem, EventStatus } from '../../api/types'
import { CancelEventModal } from '../../components/CancelModals'
import { EventFormModal } from '../../components/EventForm'
import { Pager, SearchBox, SeatBar } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { formatDate, seatsText } from '../../format'
import { useDebounced } from '../../hooks'

type Tab = '' | EventStatus
const tabs: { value: Tab; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

export function EventsAdminPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<EventItem | 'new' | null>(null)
  const [cancelling, setCancelling] = useState<EventItem | null>(null)
  const term = useDebounced(search.trim())

  const list = useQuery({
    queryKey: ['admin', 'events', tab, term, page],
    queryFn: () => adminApi.events({ status: tab || undefined, search: term || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const publish = useMutation({
    mutationFn: (e: EventItem) => adminApi.publish(e.id),
    onSuccess: (e) => toast.success(`‘${e.title}’ is published`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(),
  })
  const rows = list.data ?? []

  return (
    <>
      <PageHeader title="Events" subtitle="Draft an event, publish it when it is ready, and see who registered." actions={<Button onClick={() => setEditing('new')}>New event</Button>} />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <Segmented
          label="Filter by status"
          value={tab}
          onChange={(v) => {
            setTab(v)
            setPage(0)
          }}
          options={tabs}
          className="min-w-0 max-w-full overflow-x-auto"
        />
        <div className="w-full pb-3 sm:w-auto sm:min-w-72">
          <SearchBox
            label="Search by title or venue"
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
          />
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={term ? 'No event matches that search' : 'No events here'} action={<Button onClick={() => setEditing('new')}>New event</Button>} />
      ) : (
        <ul className="space-y-2">
          {rows.map((e) => (
            <li key={e.id} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">
                    <Link to={`/admin/events/${e.id}`} className="link inline-flex min-h-11 items-center">
                      {e.title}
                    </Link>
                  </h2>
                  <StatusBadge status={e.status} />
                </div>
                <p className="mt-1 text-muted">
                  {formatDate(e.startsAt)} · {e.venue} · {e.category}
                </p>
                {e.status !== 'CANCELLED' && (
                  <div className="mt-2 max-w-xs">
                    <SeatBar confirmed={e.confirmed} capacity={e.capacity} />
                    <p className="mt-1 text-sm">{e.status === 'DRAFT' ? `${e.capacity} seats` : seatsText(e)}</p>
                  </div>
                )}
                {e.status === 'CANCELLED' && e.cancelReason && <p className="mt-2 text-muted">Cancelled: {e.cancelReason}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {e.status === 'DRAFT' && (
                  <Button compact loading={publish.isPending && publish.variables?.id === e.id} onClick={() => publish.mutate(e)}>
                    Publish<span className="sr-only"> {e.title}</span>
                  </Button>
                )}
                {e.status !== 'CANCELLED' && !e.past && (
                  <>
                    <Button variant="secondary" compact onClick={() => setEditing(e)}>
                      Edit<span className="sr-only"> {e.title}</span>
                    </Button>
                    <Button variant="secondary" compact onClick={() => setCancelling(e)}>
                      Cancel event<span className="sr-only"> {e.title}</span>
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {editing && <EventFormModal event={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {cancelling && <CancelEventModal id={cancelling.id} title={cancelling.title} people={cancelling.confirmed + cancelling.waitlisted} onClose={() => setCancelling(null)} />}
    </>
  )
}
