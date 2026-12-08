import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { Registration } from '../../api/types'
import { RemoveParticipantModal } from '../../components/CancelModals'
import { EventFormModal } from '../../components/EventForm'
import { Pager, SearchBox, SeatBar } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { formatDate, formatDay, seatsText, timeRange, toCsv } from '../../format'
import { useDebounced } from '../../hooks'

/** One event for the admin: its details, and the people registered, who can be searched, removed with a reason, or exported. */
export function EventPage() {
  const { id } = useParams()
  const eventId = Number(id)
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState<Registration | null>(null)
  const [exporting, setExporting] = useState(false)
  const term = useDebounced(search.trim())

  const event = useQuery({ queryKey: ['admin', 'event', eventId], queryFn: () => adminApi.event(eventId) })
  const people = useQuery({
    queryKey: ['admin', 'participants', eventId, term, page],
    queryFn: () => adminApi.participants(eventId, { search: term || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })

  async function exportCsv() {
    if (!event.data) return
    setExporting(true)
    try {
      const all: Registration[] = []
      for (let p = 0; ; p++) {
        const chunk = await adminApi.participants(eventId, { search: term || undefined, page: p, size: 100 })
        all.push(...chunk)
        if (chunk.length < 100) break
      }
      const csv = toCsv(
        ['Name', 'Username', 'Status', 'Waitlist place', 'Registered at', 'Seat given from waitlist at'],
        all.map((r) => [r.fullname, r.username, r.status, r.waitlistPosition, r.registeredAt, r.promotedAt]),
      )
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `${event.data.title.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}-participants.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success(`Downloaded ${all.length} ${all.length === 1 ? 'row' : 'rows'}`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  if (event.isPending) return <LoadingState />
  if (event.isError) return <ErrorState message={errorMessage(event.error)} onRetry={() => event.refetch()} />
  const e = event.data
  const rows = people.data ?? []
  const open = e.status !== 'CANCELLED' && !e.past

  return (
    <>
      <p className="mb-2">
        <Link to="/admin/events" className="link inline-flex min-h-11 items-center">
          All events
        </Link>
      </p>
      <PageHeader title={e.title} subtitle={`${formatDay(e.startsAt)}, ${timeRange(e.startsAt, e.endsAt)} · ${e.venue}`} actions={open ? <Button variant="secondary" onClick={() => setEditing(true)}>Edit event</Button> : undefined} />

      <div className="mb-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <StatusBadge status={e.status} />
            <span className="text-muted">{e.category}</span>
          </div>
          <p className="max-w-[70ch]">{e.description}</p>
          {e.cancelReason && <p className="mt-3 text-bad">Cancelled: {e.cancelReason}</p>}
          {e.previousStartsAt && (
            <p className="mt-3 text-[var(--preparing)]">
              Moved. It used to start {formatDate(e.previousStartsAt)}
              {e.previousVenue && e.previousVenue !== e.venue ? ` at ${e.previousVenue}` : ''}.
            </p>
          )}
        </div>
        <div className="card p-4">
          <p className="text-sm text-muted">Seats</p>
          <div className="mt-2">
            <SeatBar confirmed={e.confirmed} capacity={e.capacity} />
          </div>
          <p className="mt-2 font-medium">{seatsText(e)}</p>
          <p className="text-muted">
            {e.confirmed} confirmed of {e.capacity}, {e.waitlisted} on the waitlist
          </p>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line pb-3">
        <h2 className="font-display text-xl font-medium">Participants</h2>
        <div className="flex flex-wrap items-end gap-3">
          <SearchBox label="Search by name or username" value={search} onChange={(v) => { setSearch(v); setPage(0) }} />
          <Button variant="secondary" compact loading={exporting} onClick={exportCsv}>
            Download as CSV
          </Button>
        </div>
      </div>

      {people.isPending ? (
        <LoadingState />
      ) : people.isError ? (
        <ErrorState message={errorMessage(people.error)} onRetry={() => people.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={term ? 'Nobody matches that search' : 'Nobody has registered yet'} />
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="card flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-base font-semibold">{r.fullname}</h3>
                  <StatusBadge status={r.status} label={r.status === 'CONFIRMED' ? 'Seat' : `Waitlist place ${r.waitlistPosition}`} />
                </div>
                <p className="text-muted">
                  {r.username} · registered {formatDate(r.registeredAt)}
                  {r.promotedAt ? ` · got a seat from the waitlist ${formatDate(r.promotedAt)}` : ''}
                </p>
              </div>
              {open && (
                <Button variant="secondary" compact onClick={() => setRemoving(r)}>
                  Remove<span className="sr-only"> {r.fullname}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {editing && <EventFormModal event={e} onClose={() => setEditing(false)} />}
      {removing && <RemoveParticipantModal id={removing.id} name={removing.fullname} onClose={() => setRemoving(null)} />}
    </>
  )
}
