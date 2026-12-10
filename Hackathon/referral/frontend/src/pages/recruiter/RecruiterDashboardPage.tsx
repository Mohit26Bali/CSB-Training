import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { recruiterApi } from '../../api/endpoints'
import type { ReferralStatus } from '../../api/types'
import { ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { countOf, plural } from '../../format'

function Tile({ label, value, to }: { label: string; value: ReactNode; to?: string }) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="font-display text-3xl font-semibold text-ink">{value}</p>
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

export function RecruiterDashboardPage() {
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: recruiterApi.dashboard, refetchInterval: 30_000 })
  if (dashboard.isLoading) return <LoadingState label="Loading the figures…" />
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
  const d = dashboard.data
  const stage = (status: ReferralStatus, label: string) => <Tile label={label} value={countOf(d.byStatus, status)} to={`/recruiter/referrals?status=${status}`} />
  const busiest = d.byJob.filter((j) => j.total > 0).slice(0, 8)
  const most = Math.max(1, ...busiest.map((j) => j.total))
  return (
    <>
      <PageHeader title="Dashboard" subtitle="What is waiting, and where the referrals are." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stage('SUBMITTED', 'New')}
        {stage('SCREENING', 'Screening')}
        {stage('INTERVIEW', 'Interview')}
        {stage('SELECTED', 'Selected')}
        <Tile label="Open jobs" value={d.openJobs} to="/recruiter/jobs" />
        <Tile label="All referrals" value={d.totalReferrals} to="/recruiter/referrals" />
        {stage('REJECTED', 'Rejected')}
        {stage('WITHDRAWN', 'Withdrawn')}
      </div>
      <section aria-labelledby="by-job" className="mt-8">
        <h2 id="by-job" className="font-display text-xl font-semibold">
          Busiest jobs
        </h2>
        <ul className="mt-2 divide-y divide-line">
          {busiest.map((j) => (
            <li key={j.jobId} className="py-1.5">
              <Link to={`/recruiter/referrals?jobId=${j.jobId}`} className="block min-h-11 py-1 hover:bg-sunken">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span>{j.title}</span>
                  <span className="text-sm text-muted">
                    {plural(j.total, 'referral')}, {j.inProgress} in progress, {j.selected} selected
                  </span>
                </span>
              </Link>
              <div aria-hidden="true" className="bar">
                <span style={{ width: `${Math.round((j.total / most) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
