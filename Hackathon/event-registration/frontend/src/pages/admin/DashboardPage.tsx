import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { SeatBar } from '../../components/parts'
import { ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { formatDate, plural } from '../../format'
import { useNow } from '../../hooks'

export function DashboardPage() {
  const now = useNow()
  const dash = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard, refetchInterval: 30_000 })
  if (dash.isPending) return <LoadingState />
  if (dash.isError) return <ErrorState message={errorMessage(dash.error)} onRetry={() => dash.refetch()} />
  const d = dash.data
  const upcoming = d.events.filter((e) => e.status !== 'CANCELLED' && new Date(e.startsAt).getTime() > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt))

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Seats and waitlists across the events that are still to come." />
      <dl className="mb-8 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
        <Stat label="Upcoming events" value={d.upcomingPublished} note={`${plural(d.totalEvents, 'event')} in all`} />
        <Stat label="Seats taken" value={d.confirmedSeats} note="Confirmed, in every event" />
        <Stat label="On waitlists" value={d.waitlisted} note={d.waitlisted === 0 ? 'Nobody is waiting' : 'Waiting for a seat to free up'} />
        <Stat label="Starting this week" value={d.startingThisWeek} note="Published events in the next seven days" />
      </dl>

      <section aria-labelledby="attention" className="mb-8">
        <h2 id="attention" className="mb-2 font-display text-xl font-medium">
          Needs attention
        </h2>
        <ul className="grid gap-px border border-line bg-line sm:grid-cols-2">
          <li className="bg-surface p-4">
            <p className="font-medium">{plural(d.fullEvents, 'event')} full</p>
            <p className="text-muted">Published events with no seat left. Raise the capacity or let the waitlist wait.</p>
          </li>
          <li className="bg-surface p-4">
            <p className="font-medium">{plural(d.drafts, 'draft')} not yet published</p>
            <p className="text-muted">
              People cannot see a draft.{' '}
              <Link to="/admin/events" className="link inline-flex min-h-11 items-center">
                Open the events
              </Link>
            </p>
          </li>
        </ul>
      </section>

      <section aria-labelledby="coming">
        <h2 id="coming" className="mb-2 font-display text-xl font-medium">
          Coming up
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-muted">No upcoming events.</p>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((e) => (
              <li key={e.id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <h3 className="text-base font-semibold">
                    <Link to={`/admin/events/${e.id}`} className="link inline-flex min-h-11 items-center">
                      {e.title}
                    </Link>
                  </h3>
                  <StatusBadge status={e.status} />
                </div>
                <p className="text-muted">
                  {formatDate(e.startsAt)} · {e.category}
                </p>
                <div className="mt-2 max-w-sm">
                  <SeatBar confirmed={e.confirmed} capacity={e.capacity} />
                  <p className="mt-1 text-sm">
                    {e.confirmed} of {e.capacity} seats taken ({e.fillPercent}%){e.waitlisted > 0 ? `, ${e.waitlisted} on the waitlist` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-medium">{value}</dd>
      <dd className="mt-1 text-sm text-muted">{note}</dd>
    </div>
  )
}
