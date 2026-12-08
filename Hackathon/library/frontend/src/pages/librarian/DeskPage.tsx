import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { librarianApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { formatDay, formatMoney, plural, waitingText } from '../../format'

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

export function DeskPage() {
  const dashboard = useQuery({ queryKey: ['librarian', 'dashboard'], queryFn: librarianApi.dashboard })
  if (dashboard.isPending) return <LoadingState label="Loading the desk…" />
  if (dashboard.isError) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => dashboard.refetch()} />
  const d = dashboard.data

  return (
    <>
      <PageHeader
        title="Desk"
        subtitle="What needs your attention today."
        actions={
          <Link to="/desk/loans" className="btn btn-primary">
            Open reservations and loans
          </Link>
        }
      />
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="To hand over" value={d.reserved} hint="reservations waiting" to="/desk/loans" />
        <Stat label="On loan" value={d.issued} />
        <Stat label="Overdue" value={d.overdue} hint="books past their due date" />
        <Stat label="Fines charged" value={formatMoney(d.finesCharged)} hint="recorded at return; payment is not tracked" />
      </dl>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="waiting">
          <h2 id="waiting" className="mb-2 font-display text-2xl font-medium">
            Waiting longest
          </h2>
          {d.oldestWaiting.length === 0 ? (
            <p className="card p-4 text-muted">No reservations are waiting.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {d.oldestWaiting.map((l) => (
                <li key={l.id} className="p-3">
                  <p className="font-semibold">{l.bookTitle}</p>
                  <p className="text-muted">
                    {l.memberName}, waiting {waitingText(l.daysWaiting)}
                  </p>
                  {l.memberHasOverdue && <p className="font-semibold text-bad">This member has a book overdue.</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="overdue">
          <h2 id="overdue" className="mb-2 font-display text-2xl font-medium">
            Overdue books
          </h2>
          {d.overdueLoans.length === 0 ? (
            <p className="card p-4 text-muted">Nothing is overdue.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {d.overdueLoans.slice(0, 8).map((l) => (
                <li key={l.id} className="p-3">
                  <p className="font-semibold">{l.bookTitle}</p>
                  <p className="text-bad">
                    {l.memberName}: due {formatDay(l.dueDate!)}, {plural(l.daysOverdue, 'day')} late, {formatMoney(l.fine)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {d.overdueLoans.length > 8 && (
            <p className="mt-2">
              <Link to="/desk/loans" className="link">
                All {d.overdueLoans.length} overdue books
              </Link>
            </p>
          )}
        </section>
      </div>

      <section aria-labelledby="stock" className="mt-8">
        <h2 id="stock" className="mb-2 font-display text-2xl font-medium">
          Stock by category
        </h2>
        <ul className="card divide-y divide-line">
          {d.byCategory.map((c) => (
            <li key={c.category} className="p-3">
              <div className="flex justify-between gap-3">
                <span className="font-semibold">{c.category}</span>
                <span className="text-muted">
                  {c.available} of {c.copies} copies in, {plural(c.titles, 'title')}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 bg-sunken" aria-hidden="true">
                <div className="h-1.5 bg-accent" style={{ width: `${c.copies === 0 ? 0 : (100 * c.available) / c.copies}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
