import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { managerApi } from '../../api/endpoints'
import type { Leave } from '../../api/types'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatRange, toIso } from '../../dates'
import { awayByDay, monthDays, monthKey, shortType } from '../../month'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' })

export function CalendarPage() {
  const [today] = useState(() => new Date())
  const [first, setFirst] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const calendar = useQuery({ queryKey: ['manager', 'calendar', monthKey(first)], queryFn: () => managerApi.calendar(monthKey(first)) })

  const days = monthDays(first)
  const byDay = awayByDay(calendar.data ?? [])
  const shift = (months: number) => setFirst((f) => new Date(f.getFullYear(), f.getMonth() + months, 1))
  const todayIso = toIso(today)
  const title = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(first)
  const busyDays = days.filter((d) => d.getMonth() === first.getMonth() && (byDay.get(toIso(d))?.length ?? 0) > 0)

  return (
    <>
      <PageHeader title="Team calendar" subtitle="Who is away, based on approved leave." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" compact onClick={() => shift(-1)}>
          Previous month
        </Button>
        <Button variant="secondary" compact onClick={() => setFirst(new Date(today.getFullYear(), today.getMonth(), 1))}>
          This month
        </Button>
        <Button variant="secondary" compact onClick={() => shift(1)}>
          Next month
        </Button>
        <h2 className="ml-2 font-display text-2xl font-medium" aria-live="polite">
          {title}
        </h2>
      </div>

      {calendar.isPending ? (
        <LoadingState />
      ) : calendar.isError ? (
        <ErrorState message={errorMessage(calendar.error)} onRetry={() => calendar.refetch()} />
      ) : (
        <>
          {/* wide screens: the month at a glance */}
          <div className="card hidden md:block">
            <div className="grid grid-cols-7 border-b border-line bg-sunken text-sm font-medium text-muted" aria-hidden="true">
              {weekdays.map((w) => (
                <div key={w} className="px-2 py-2">
                  {w}
                </div>
              ))}
            </div>
            <ol className="grid grid-cols-7">
              {days.map((d) => {
                const iso = toIso(d)
                const inMonth = d.getMonth() === first.getMonth()
                const away = inMonth ? (byDay.get(iso) ?? []) : []
                return (
                  <li key={iso} className={`min-h-28 min-w-0 border-b border-r border-line p-1.5 ${inMonth && d.getDay() !== 0 && d.getDay() !== 6 ? '' : 'bg-sunken'}`}>
                    <p className={`mb-1 text-sm ${iso === todayIso ? 'inline-block bg-accent px-1.5 font-semibold text-accent-ink' : 'text-muted'}`}>
                      <span className="sr-only">{dayName.format(d)}: </span>
                      <span aria-hidden="true">{d.getDate()}</span>
                      {inMonth && away.length === 0 && <span className="sr-only">nobody away</span>}
                    </p>
                    <ul className="space-y-1">
                      {away.slice(0, 3).map((l) => (
                        <li key={l.id} className="bg-accent-soft px-1.5 py-0.5 text-[0.8125rem] leading-tight">
                          <span className="block truncate font-medium">{l.employeeName}</span>
                          <span className="block truncate text-muted">{shortType(l.leaveTypeLabel)}</span>
                        </li>
                      ))}
                      {away.length > 3 && <li className="text-[0.8125rem] font-semibold">+{away.length - 3} more (see below)</li>}
                    </ul>
                  </li>
                )
              })}
            </ol>
          </div>

          {/* phones: the days on which someone is away, as a list */}
          <div className="md:hidden">
            {busyDays.length === 0 ? (
              <EmptyState title="Nobody is away this month" />
            ) : (
              <ol className="card divide-y divide-line">
                {busyDays.map((d) => (
                  <li key={toIso(d)} className="p-4">
                    <h3 className="font-semibold">
                      {dayName.format(d)}
                      {toIso(d) === todayIso && ' (today)'}
                    </h3>
                    <AwayRows items={byDay.get(toIso(d)) ?? []} />
                  </li>
                ))}
              </ol>
            )}
          </div>

          <section aria-labelledby="approved" className="mt-8 hidden md:block">
            <h2 id="approved" className="mb-3 font-display text-2xl font-medium">
              Approved leave this month
            </h2>
            {(calendar.data ?? []).length === 0 ? (
              <EmptyState title="Nobody is away this month" />
            ) : (
              <ul className="card divide-y divide-line">
                {(calendar.data ?? []).map((l) => (
                  <li key={l.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 p-4">
                    <span className="font-semibold">{l.employeeName}</span>
                    <span>{formatRange(l.startDate, l.endDate)}</span>
                    <span className="text-muted">{l.leaveTypeLabel}</span>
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

function AwayRows({ items }: { items: Leave[] }) {
  return (
    <ul className="mt-1 space-y-1">
      {items.map((l) => (
        <li key={l.id} className="flex justify-between gap-3">
          <span>{l.employeeName}</span>
          <span className="text-muted">{shortType(l.leaveTypeLabel)}</span>
        </li>
      ))}
    </ul>
  )
}
