import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { providerApi } from '../../api/endpoints'
import type { Appointment } from '../../api/types'
import { DateBlock } from '../../components/DateBlock'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { longDay, parseDay, weekday } from '../../dates'
import { plural, timeRange } from '../../format'
import { CancelModal } from './CancelModal'
import { useConfirm } from './useConfirm'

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
  const dash = useQuery({ queryKey: ['provider', 'dashboard'], queryFn: providerApi.dashboard })
  const confirm = useConfirm()
  const [cancelling, setCancelling] = useState<Appointment | null>(null)
  if (dash.isPending) return <LoadingState />
  if (dash.isError) return <ErrorState message={errorMessage(dash.error)} onRetry={() => dash.refetch()} />
  const d = dash.data
  const most = Math.max(1, ...d.days.map((x) => x.slots))

  return (
    <>
      <PageHeader
        title="Your week"
        subtitle="Requests to answer, what is booked and how full your calendar is."
        actions={
          <Link to="/provider/calendar" className="btn btn-primary">
            Open calendar
          </Link>
        }
      />
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <Stat label="Today" value={d.todayAppointments} hint="appointments" />
        <Stat label="To confirm" value={d.pending} hint="pending requests" />
        <Stat label="Confirmed ahead" value={d.upcomingConfirmed} />
        <Stat label="Open times" value={d.freeSlotsWeek} hint="this week" />
        <Stat label="Calendar filled" value={`${d.utilisationPercent}%`} hint={`${d.bookedSlotsWeek} booked this week`} />
      </dl>
      {d.pending > 0 && (
        <p className="mt-4">
          <Link to="/provider/appointments" className="link">
            Answer {plural(d.pending, 'waiting request')}
          </Link>
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section aria-labelledby="week" className="card p-5">
          <h2 id="week" className="font-display text-2xl font-medium">
            Next 7 days
          </h2>
          <p className="mb-4 text-muted">Times offered, and how many are booked (dark).</p>
          <ul className="flex h-52 items-end gap-2">
            {d.days.map((day) => (
              <li key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${weekday(day.date)} ${parseDay(day.date).getDate()}: ${day.booked} of ${day.slots} booked`}>
                <span className="text-[0.8125rem] font-semibold" aria-hidden="true">
                  {day.booked}/{day.slots}
                </span>
                <div className="relative flex w-full flex-1 items-end bg-sunken" aria-hidden="true">
                  <div className="w-full bg-accent-soft" style={{ height: `${(day.slots / most) * 100}%` }} />
                  <div className="absolute bottom-0 w-full bg-accent" style={{ height: `${(day.booked / most) * 100}%` }} />
                </div>
                <span className="text-[0.8125rem] text-muted" aria-hidden="true">
                  {weekday(day.date)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="next" className="card p-5">
          <h2 id="next" className="mb-3 font-display text-2xl font-medium">
            Coming up
          </h2>
          {d.next.length === 0 ? (
            <EmptyState title="Nothing booked yet" hint="Open more times to let customers book." />
          ) : (
            <ul className="divide-y divide-line">
              {d.next.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
                  <DateBlock start={a.start} />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {a.customerName} <StatusBadge status={a.status} />
                    </p>
                    <p className="text-muted">
                      {longDay(a.start)}, {timeRange(a.start, a.end)}
                    </p>
                    {a.reason && <p className="text-muted">“{a.reason}”</p>}
                  </div>
                  <div className="flex gap-2">
                    {a.canConfirm && (
                      <Button compact loading={confirm.isPending && confirm.variables === a.id} onClick={() => confirm.mutate(a.id)} aria-label={`Confirm ${a.number}`}>
                        Confirm
                      </Button>
                    )}
                    <Button compact variant="secondary" onClick={() => setCancelling(a)} aria-label={`Cancel ${a.number}`}>
                      Cancel
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {cancelling && <CancelModal appointment={cancelling} onClose={() => setCancelling(null)} />}
    </>
  )
}
