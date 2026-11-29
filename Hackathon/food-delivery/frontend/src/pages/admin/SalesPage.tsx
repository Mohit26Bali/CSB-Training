import { useQuery } from '@tanstack/react-query'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { parseDay } from '../../dates'
import { formatMoney } from '../../format'

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card p-4">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-medium">{value}</dd>
      {hint && <dd className="text-sm text-muted">{hint}</dd>}
    </div>
  )
}

export function SalesPage() {
  const dash = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard })
  if (dash.isPending) return <LoadingState />
  if (dash.isError) return <ErrorState message={errorMessage(dash.error)} onRetry={() => dash.refetch()} />
  const d = dash.data
  const top = Math.max(1, ...d.bestSellers.map((s) => s.quantity))
  const best = Math.max(1, ...d.lastSevenDays.map((x) => x.revenue))
  const dayName = (iso: string) => new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(parseDay(iso))

  return (
    <>
      <PageHeader title="Sales" subtitle="Cancelled orders are not counted as sales." />
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Orders today" value={d.ordersToday} />
        <Stat label="Revenue today" value={formatMoney(d.revenueToday)} />
        <Stat label="Open orders" value={d.openOrders} hint="not delivered yet" />
        <Stat label="Average order" value={formatMoney(d.averageOrder)} />
        <Stat label="Delivered" value={d.deliveredThisWeek} hint="last 7 days" />
        <Stat label="Revenue" value={formatMoney(d.revenueThisWeek)} hint="last 7 days" />
      </dl>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="week" className="card p-5">
          <h2 id="week" className="font-display text-2xl font-medium">
            Last 7 days
          </h2>
          <p className="mb-4 text-muted">Revenue per day. The number above each bar is the number of orders.</p>
          <ul className="flex h-52 items-end gap-2">
            {d.lastSevenDays.map((day) => (
              <li key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${dayName(day.date)}: ${day.orders} orders, ${formatMoney(day.revenue)}`}>
                <span className="text-sm font-semibold">{day.orders}</span>
                <div className="flex w-full flex-1 items-end bg-sunken" aria-hidden="true">
                  <div className="w-full bg-accent" style={{ height: `${(day.revenue / best) * 100}%` }} />
                </div>
                <span className="text-sm text-muted">{dayName(day.date)}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="space-y-6">
          <section aria-labelledby="best" className="card p-5">
            <h2 id="best" className="mb-3 font-display text-2xl font-medium">
              Best sellers
            </h2>
            {d.bestSellers.length === 0 ? (
              <p className="text-muted">No sales yet.</p>
            ) : (
              <ol className="space-y-3">
                {d.bestSellers.map((s) => (
                  <li key={s.name}>
                    <div className="flex justify-between gap-3">
                      <span>{s.name}</span>
                      <span className="font-semibold">{s.quantity} sold</span>
                    </div>
                    <div className="mt-1 h-2 bg-sunken" aria-hidden="true">
                      <div className="h-2 bg-accent" style={{ width: `${(s.quantity / top) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section aria-labelledby="status" className="card p-5">
            <h2 id="status" className="mb-3 font-display text-2xl font-medium">
              Orders by status
            </h2>
            <table className="w-full text-left">
              <caption className="sr-only">Number of orders in each status</caption>
              <tbody className="divide-y divide-line">
                {d.byStatus.map((s) => (
                  <tr key={s.status}>
                    <th scope="row" className="py-2 font-normal">
                      <StatusBadge status={s.status} />
                    </th>
                    <td className="py-2 text-right font-semibold">{s.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </>
  )
}
