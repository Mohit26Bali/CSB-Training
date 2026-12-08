import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatDay, formatMoney, plural, statusLabel } from '../../format'

function Stat({ label, value, hint, to }: { label: string; value: string | number; hint?: string; to?: string }) {
  return (
    <div className="card p-4">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-medium">{value}</dd>
      {hint && <dd className="text-sm text-muted">{hint}</dd>}
      {to && (
        <dd className="mt-1">
          <Link to={to} className="btn btn-secondary btn-compact" aria-label={`Open the list: ${label}`}>
            Open the list
          </Link>
        </dd>
      )}
    </div>
  )
}

export function DashboardPage() {
  const dashboard = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard })
  if (dashboard.isPending) return <LoadingState label="Loading the dashboard…" />
  if (dashboard.isError) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => dashboard.refetch()} />
  const d = dashboard.data

  return (
    <>
      <PageHeader title="Dashboard" subtitle="How the hotel looks tonight." />
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Occupancy tonight" value={`${d.occupancyPercent}%`} hint={`${d.occupiedTonight} of ${plural(d.activeRooms, 'open room')}`} to="/admin/calendar" />
        <Stat label="Arrivals today" value={d.arrivalsToday} />
        <Stat label="Departures today" value={d.departuresToday} />
        <Stat label="Waiting for the hotel" value={d.pendingBookings} hint="booking requests" to="/admin/bookings" />
        <Stat label="Booked this month" value={formatMoney(d.bookedThisMonth)} hint="confirmed stays checking in this month, including those still to come" />
        <Stat label="Completed this month" value={formatMoney(d.completedThisMonth)} hint="confirmed stays that have checked out" />
      </dl>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="by-type">
          <h2 id="by-type" className="mb-2 font-display text-2xl font-medium">
            By room type
          </h2>
          <ul className="card divide-y divide-line">
            {d.byType.map((t) => (
              <li key={t.type} className="p-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold">{statusLabel(t.type)}</span>
                  <span className="text-muted">
                    {t.occupiedTonight} of {t.rooms} occupied, average {formatMoney(t.averagePrice)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 bg-sunken" aria-hidden="true">
                  <div className="h-1.5 bg-accent" style={{ width: `${t.rooms === 0 ? 0 : (100 * t.occupiedTonight) / t.rooms}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="next">
          <h2 id="next" className="mb-2 font-display text-2xl font-medium">
            Next arrivals
          </h2>
          {d.nextArrivals.length === 0 ? (
            <p className="card p-4 text-muted">No confirmed arrivals coming up.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {d.nextArrivals.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div>
                    <p className="font-semibold">{b.customerName}</p>
                    <p className="text-muted">
                      Room {b.roomNumber}, {plural(b.nights, 'night')}
                    </p>
                  </div>
                  <span>{formatDay(b.checkIn)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
