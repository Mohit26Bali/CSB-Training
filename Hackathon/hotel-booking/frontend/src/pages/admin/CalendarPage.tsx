import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { spanColumns, statusLabel, stayText } from '../../format'

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export function CalendarPage() {
  const [today] = useState(() => new Date())
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const calendar = useQuery({ queryKey: ['admin', 'calendar', monthKey(month)], queryFn: () => adminApi.calendar(monthKey(month)), placeholderData: (previous) => previous })
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1))
  const todayCol = today.getFullYear() === month.getFullYear() && today.getMonth() === month.getMonth() ? today.getDate() : null
  const title = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const stays = (calendar.data?.rooms ?? [])
    .flatMap((r) => r.bookings.map((b) => ({ ...b, room: r.number })))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.room.localeCompare(b.room))

  return (
    <>
      <PageHeader title="Calendar" subtitle="Every room, every night." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" compact onClick={() => shift(-1)}>
          Previous month
        </Button>
        <Button variant="secondary" compact onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>
          This month
        </Button>
        <Button variant="secondary" compact onClick={() => shift(1)}>
          Next month
        </Button>
        <h2 className="ml-2 font-display text-2xl font-medium" aria-live="polite">
          {title}
        </h2>
      </div>
      <ul className="mb-4 flex flex-wrap gap-4" aria-label="Key">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-4 w-8 bg-accent" />
          Confirmed
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-4 w-8 border border-dashed border-[var(--preparing)] bg-[var(--preparing-soft)]" />
          Waiting for the hotel
        </li>
      </ul>

      {calendar.isPending ? (
        <LoadingState />
      ) : calendar.isError ? (
        <ErrorState message={errorMessage(calendar.error)} onRetry={() => calendar.refetch()} />
      ) : (
        <>
          {/* wide screens: the month at a glance */}
          <div role="region" aria-label="Month grid" tabIndex={0} className="card hidden overflow-x-auto md:block">
            <div className="min-w-[56rem]">
              <div className="grid border-b border-line bg-sunken text-center text-sm text-muted" style={{ gridTemplateColumns: `7rem repeat(${calendar.data.days}, minmax(0, 1fr))` }}>
                <div className="px-3 py-2 text-left font-medium">Room</div>
                {Array.from({ length: calendar.data.days }, (_, i) => (
                  <div key={i} className={`py-2 ${todayCol === i + 1 ? 'bg-accent font-bold text-accent-ink' : ''}`}>
                    {i + 1}
                  </div>
                ))}
              </div>
              {calendar.data.rooms.map((room) => (
                <div key={room.roomId} className="grid items-center border-b border-line last:border-0" style={{ gridTemplateColumns: `7rem repeat(${calendar.data.days}, minmax(0, 1fr))` }}>
                  <div className={`px-3 py-2 ${room.active ? '' : 'text-muted line-through'}`}>
                    <span className="font-semibold">{room.number}</span> <span className="text-sm text-muted">{statusLabel(room.type)}</span>
                  </div>
                  <div className="relative grid h-10" style={{ gridTemplateColumns: `repeat(${calendar.data.days}, minmax(0, 1fr))`, gridColumn: `2 / span ${calendar.data.days}` }}>
                    {Array.from({ length: calendar.data.days }, (_, i) => (
                      <div key={i} className={`border-l border-line ${todayCol === i + 1 ? 'bg-accent-soft' : ''}`} style={{ gridColumn: i + 1, gridRow: 1 }} />
                    ))}
                    {room.bookings.map((b) => {
                      const { start, end } = spanColumns(b, calendar.data.first, calendar.data.days)
                      const confirmed = b.status === 'CONFIRMED'
                      return (
                        <div
                          key={b.bookingId}
                          title={`${b.number}, ${b.customerName}, ${stayText(b.checkIn, b.checkOut)}, ${statusLabel(b.status).toLowerCase()}`}
                          className={`z-10 m-1 flex items-center overflow-hidden px-1.5 text-[0.8125rem] font-medium ${confirmed ? 'bg-accent text-accent-ink' : 'border border-dashed border-[var(--preparing)] bg-[var(--preparing-soft)] text-[var(--preparing)]'}`}
                          style={{ gridColumn: `${start} / ${end}`, gridRow: 1 }}
                        >
                          <span className="truncate">{b.customerName}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <section aria-labelledby="stays" className="mt-6">
            <h2 id="stays" className="mb-2 font-display text-2xl font-medium">
              Stays in {title}
            </h2>
            {stays.length === 0 ? (
              <EmptyState title="No stays this month" />
            ) : (
              <ul className="card divide-y divide-line">
                {stays.map((b) => (
                  <li key={b.bookingId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3">
                    <span className="font-semibold">
                      Room {b.room}, {b.customerName}
                    </span>
                    <span>{stayText(b.checkIn, b.checkOut)}</span>
                    <StatusBadge status={b.status} label={b.status === 'PENDING' ? 'Waiting' : 'Confirmed'} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  )
}
