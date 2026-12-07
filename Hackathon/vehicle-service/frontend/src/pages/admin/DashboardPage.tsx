import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatDay, formatMoney, parseDay, plural } from '../../format'

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card p-4">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-medium">{value}</dd>
      {hint && <dd className="text-sm text-muted">{hint}</dd>}
    </div>
  )
}

export function DashboardPage() {
  const dash = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard })
  if (dash.isPending) return <LoadingState />
  if (dash.isError) return <ErrorState message={errorMessage(dash.error)} onRetry={() => dash.refetch()} />
  const d = dash.data
  const topCount = Math.max(1, ...d.topServices.map((s) => s.count))

  return (
    <>
      <PageHeader
        title="The workshop today"
        subtitle="Bays, arrivals and takings at a glance."
        actions={
          <Link to="/admin/schedule" className="btn btn-primary">
            Open the schedule
          </Link>
        }
      />
      {(d.lateJobs > 0 || d.missedArrivals > 0) && (
        <ul className="mb-4 space-y-2" aria-label="Needs attention">
          {d.lateJobs > 0 && (
            <li className="border border-bad bg-bad-soft p-3 font-medium text-bad">
              {plural(d.lateJobs, 'job')} running past the planned day. {d.lateJobs === 1 ? 'It keeps its bay' : 'They keep their bays'} until completed.
            </li>
          )}
          {d.missedArrivals > 0 && (
            <li className="border border-[var(--preparing)] bg-[var(--preparing-soft)] p-3 font-medium text-[var(--preparing)]">
              {plural(d.missedArrivals, 'booking')} whose vehicle has not arrived.
            </li>
          )}
        </ul>
      )}
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Bays in use" value={`${d.baysUsedToday} of ${d.bays}`} hint={d.baysUsedToday > d.bays ? 'more vehicles than bays' : 'today'} />
        <Stat label="Arriving today" value={d.arrivalsToday} hint="still to start" />
        <Stat label="In service now" value={d.inServiceNow} />
        <Stat label="Booked ahead" value={d.upcomingBooked} />
        <Stat label="Done this month" value={d.completedThisMonth} />
        <Stat label="Revenue this month" value={formatMoney(d.revenueThisMonth)} />
      </dl>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <section aria-labelledby="load" className="card p-5">
          <h2 id="load" className="font-display text-2xl font-medium">
            Next 14 days
          </h2>
          <p className="mb-4 text-muted">Vehicles booked per day against {plural(d.bays, 'bay')}. A full day is dark red.</p>
          <ul className="flex h-48 items-end gap-1">
            {d.load.map((day) => (
              <li key={day.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" aria-label={`${formatDay(day.date)}: ${day.booked} of ${day.bays} bays`}>
                <span className="text-[0.8125rem] font-semibold" aria-hidden="true">
                  {day.booked}
                </span>
                <span className="flex w-full flex-1 items-end bg-sunken" aria-hidden="true">
                  <span className={`block w-full ${day.free === 0 ? 'bg-bad' : 'bg-accent'}`} style={{ height: `${Math.min(100, (day.booked / day.bays) * 100)}%` }} />
                </span>
                <span className="text-[0.8125rem] text-muted" aria-hidden="true">
                  {parseDay(day.date).getDate()}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="top-services" className="card p-5">
          <h2 id="top-services" className="mb-3 font-display text-2xl font-medium">
            Most booked services
          </h2>
          {d.topServices.length === 0 ? (
            <p className="text-muted">Nothing booked yet.</p>
          ) : (
            <ul className="space-y-3">
              {d.topServices.map((s) => (
                <li key={s.service}>
                  <div className="flex justify-between gap-3">
                    <span>{s.service}</span>
                    <span className="font-semibold">{s.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 bg-sunken" aria-hidden="true">
                    <div className="h-1.5 bg-accent" style={{ width: `${(s.count / topCount) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
