import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { PAGE_SIZE, registrationApi } from '../../api/endpoints'
import type { Registration } from '../../api/types'
import { CancelRegistrationModal } from '../../components/CancelModals'
import { Notice, Pager } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { changeNotice, formatDay, timeRange } from '../../format'
import { useNow } from '../../hooks'

/** What changed comes first (a seat from the waitlist, a moved or cancelled event, a removal), then the rest by date. */
export function MyRegistrationsPage() {
  const [page, setPage] = useState(0)
  const [showPast, setShowPast] = useState(false)
  const [pastPage, setPastPage] = useState(0)
  const [leaving, setLeaving] = useState<Registration | null>(null)

  const upcoming = useQuery({
    queryKey: ['registrations', 'upcoming', page],
    queryFn: () => registrationApi.mine({ scope: 'upcoming', page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const past = useQuery({
    queryKey: ['registrations', 'past', pastPage],
    queryFn: () => registrationApi.mine({ scope: 'past', page: pastPage, size: PAGE_SIZE }),
    enabled: showPast,
    placeholderData: (previous) => previous,
  })

  if (upcoming.isPending) return <LoadingState />
  if (upcoming.isError) return <ErrorState message={errorMessage(upcoming.error)} onRetry={() => upcoming.refetch()} />

  const rows = upcoming.data
  const changed = rows.filter((r) => changeNotice(r) !== null)
  const rest = rows.filter((r) => changeNotice(r) === null)

  return (
    <>
      <PageHeader title="My registrations" subtitle="What changed first, then your events by date." />

      {changed.length > 0 && (
        <section aria-labelledby="changed" className="mb-8">
          <h2 id="changed" className="mb-2 font-display text-xl font-medium">
            What changed
          </h2>
          <ul className="space-y-2">
            {changed.map((r) => (
              <Row key={r.id} r={r} onCancel={setLeaving} />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="coming">
        <h2 id="coming" className="mb-2 font-display text-xl font-medium">
          Coming up
        </h2>
        {rest.length === 0 && changed.length === 0 ? (
          <EmptyState title="You are not registered for anything yet" hint="Find an event under Upcoming events." />
        ) : rest.length === 0 ? (
          <p className="text-muted">Nothing else is coming up.</p>
        ) : (
          <ul className="space-y-2">
            {rest.map((r) => (
              <Row key={r.id} r={r} onCancel={setLeaving} />
            ))}
          </ul>
        )}
        <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />
      </section>

      <section aria-labelledby="past" className="mt-10">
        <h2 id="past" className="mb-2 font-display text-xl font-medium">
          Past events
        </h2>
        {!showPast ? (
          <Button variant="secondary" compact onClick={() => setShowPast(true)}>
            Show past events
          </Button>
        ) : past.isPending ? (
          <LoadingState />
        ) : past.isError ? (
          <ErrorState message={errorMessage(past.error)} onRetry={() => past.refetch()} />
        ) : past.data.length === 0 ? (
          <p className="text-muted">No past events.</p>
        ) : (
          <>
            <ul className="space-y-2">
              {past.data.map((r) => (
                <Row key={r.id} r={r} onCancel={setLeaving} />
              ))}
            </ul>
            <Pager page={pastPage} onPage={setPastPage} count={past.data.length} size={PAGE_SIZE} />
          </>
        )}
      </section>

      {leaving && <CancelRegistrationModal id={leaving.id} title={leaving.eventTitle} waitlisted={leaving.status === 'WAITLISTED'} onClose={() => setLeaving(null)} />}
    </>
  )
}

function Row({ r, onCancel }: { r: Registration; onCancel: (r: Registration) => void }) {
  const now = useNow()
  const notice = changeNotice(r)
  const started = new Date(r.startsAt).getTime() <= now
  const live = r.status !== 'CANCELLED'
  return (
    <li className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
      <div className="min-w-0 flex-1 basis-64">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-base font-semibold">{r.eventTitle}</h3>
          {r.status === 'CANCELLED' ? (
            <StatusBadge status="CANCELLED" label={r.eventStatus === 'CANCELLED' ? 'Event cancelled' : 'Removed'} />
          ) : (
            <StatusBadge status={r.status} label={r.status === 'CONFIRMED' ? 'You have a seat' : `Waitlist place ${r.waitlistPosition}`} />
          )}
        </div>
        <p className="mt-1 text-muted">
          {formatDay(r.startsAt)}, {timeRange(r.startsAt, r.endsAt)} · {r.venue} · {r.eventCategory}
        </p>
        {notice && <div className="mt-2 max-w-[70ch]"><Notice tone={r.status === 'CANCELLED' ? 'bad' : r.promotedAt ? 'info' : 'warn'}>{notice}</Notice></div>}
      </div>
      {live && !started && (
        <Button variant="secondary" compact onClick={() => onCancel(r)}>
          Cancel<span className="sr-only"> {r.eventTitle}</span>
        </Button>
      )}
    </li>
  )
}
