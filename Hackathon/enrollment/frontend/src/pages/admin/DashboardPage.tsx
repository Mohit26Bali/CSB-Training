import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { seatsText } from '../../format'

function Tile({ label, value, to }: { label: string; value: number; to?: string }) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="font-display text-3xl font-semibold">{value}</p>
    </>
  )
  return to ? (
    <Link to={to} className="card block p-5 transition-colors hover:bg-sunken">
      {body}
    </Link>
  ) : (
    <div className="card p-5">{body}</div>
  )
}

export function DashboardPage() {
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: adminApi.dashboard, refetchInterval: 30_000 })
  if (dashboard.isLoading) return <LoadingState label="Loading the overview…" />
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
  const d = dashboard.data
  const busiest = [...d.courses]
    .filter((c) => c.active)
    .sort((a, b) => b.waitlistCount - a.waitlistCount || b.approvedCount / b.capacity - a.approvedCount / a.capacity || a.title.localeCompare(b.title))
    .slice(0, 8)
  return (
    <>
      <PageHeader title="Overview" subtitle="Requests waiting for you, and how full the courses are." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Waiting for a decision" value={d.pending} to="/admin/requests?status=PENDING" />
        <Tile label="On a waiting list" value={d.waitlisted} to="/admin/requests?status=WAITLISTED" />
        <Tile label="Approved" value={d.approved} to="/admin/requests?status=APPROVED" />
        <Tile label="Completed" value={d.completed} to="/admin/requests?status=COMPLETED" />
        <Tile label="Rejected" value={d.rejected} to="/admin/requests?status=REJECTED" />
        <Tile label="Open courses" value={d.activeCourses} to="/admin/courses" />
        <Tile label="All courses" value={d.totalCourses} />
        <Tile label="Employees" value={d.totalEmployees} />
      </div>
      <section aria-labelledby="fill" className="mt-8">
        <h2 id="fill" className="font-display text-xl font-semibold">
          Fullest open courses
        </h2>
        <ul className="mt-2 divide-y divide-line">
          {busiest.map((c) => (
            <li key={c.id} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{c.title}</span>
                <span className="text-sm text-muted">{seatsText(c)}</span>
              </div>
              <div aria-hidden="true" className="bar mt-1">
                <span style={{ width: `${Math.min(100, Math.round((c.approvedCount / c.capacity) * 100))}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
