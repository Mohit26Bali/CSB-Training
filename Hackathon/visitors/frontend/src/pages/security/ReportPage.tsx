import { useQuery } from '@tanstack/react-query'
import { errorMessage } from '../../api/client'
import { gateApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatDay } from '../../format'

export function ReportPage() {
  const stats = useQuery({ queryKey: ['stats'], queryFn: gateApi.stats })
  if (stats.isLoading) return <LoadingState label="Loading the report…" />
  if (stats.isError || !stats.data) return <ErrorState message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} />
  const s = stats.data
  const peak = Math.max(1, ...s.lastSevenDays.map((d) => d.expected))
  const figures: [string, string | number][] = [
    ['Expected today', s.expectedToday],
    ['Still to arrive', s.notYetArrived],
    ['Inside now', s.insideNow],
    ['Left today', s.checkedOutToday],
    ['Refused today', s.refusedToday],
    ['Cancelled today', s.cancelledToday],
    ['Not checked out', s.overstayed],
    ['No-shows yesterday', s.noShowsYesterday],
    ['Coming in the next 7 days', s.upcomingNextSevenDays],
    ['Average visit', `${s.averageVisitMinutes} min`],
  ]
  return (
    <>
      <PageHeader title="Daily report" subtitle={`Visitor numbers for ${formatDay(s.date)} and the days before it.`} />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {figures.map(([label, value]) => (
          <div key={label} className="card p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-display text-3xl">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="week">
          <h2 id="week" className="font-display text-xl">
            The last 7 days
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {s.lastSevenDays.map((d) => (
              <li key={d.date} className="py-2">
                <div className="flex flex-wrap justify-between gap-x-3">
                  <span>{formatDay(d.date)}</span>
                  <span className="text-sm text-muted">
                    {d.arrived} of {d.expected} arrived
                  </span>
                </div>
                <div aria-hidden="true" className="bar mt-1">
                  <span style={{ width: `${Math.round((d.arrived / peak) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="hosts">
          <h2 id="hosts" className="font-display text-xl">
            Busiest hosts today
          </h2>
          {s.busiestHostsToday.length === 0 ? (
            <p className="mt-2 text-muted">Nobody is hosting today.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {s.busiestHostsToday.map((h) => (
                <li key={h.host} className="flex justify-between gap-3 py-2">
                  <span>{h.host}</span>
                  <span className="font-semibold">{h.visitors}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
