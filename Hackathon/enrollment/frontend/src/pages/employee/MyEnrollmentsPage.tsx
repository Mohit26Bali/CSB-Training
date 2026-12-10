import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { enrollmentApi } from '../../api/endpoints'
import type { Enrollment } from '../../api/types'
import { ConfirmDialog, HistoryDialog } from '../../components/Dialogs'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { formatDay } from '../../format'

export function MyEnrollmentsPage() {
  const list = useQuery({ queryKey: ['mine'], queryFn: enrollmentApi.mine, refetchInterval: 30_000 })
  const [withdrawing, setWithdrawing] = useState<Enrollment | null>(null)
  const [history, setHistory] = useState<Enrollment | null>(null)
  return (
    <>
      <PageHeader title="My enrollments" subtitle="What you asked for, and where each one stands." />
      {list.isLoading && <LoadingState label="Loading your enrollments…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && (
        <EmptyState
          title="Nothing yet"
          hint="Pick a course and ask for a seat."
          action={
            <Link to="/courses" className="btn btn-primary">
              Browse courses
            </Link>
          }
        />
      )}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((e) => (
            <li key={e.id}>
              <article className="card space-y-2 p-4 sm:p-5" aria-label={e.courseTitle}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold">{e.courseTitle}</h2>
                  <StatusBadge status={e.status} />
                </div>
                <p className="text-sm text-muted">
                  Asked {formatDay(e.requestedAt)}
                  {e.courseStartDate && ` · starts ${formatDay(e.courseStartDate)}`}
                </p>
                {e.status === 'WAITLISTED' && <p className="font-semibold">You are number {e.waitlistPosition} in line.</p>}
                {e.reason && <p>Reason: {e.reason}</p>}
                <div className="flex flex-wrap gap-2">
                  {e.canCancel && (
                    <Button variant="secondary" compact onClick={() => setWithdrawing(e)} aria-label={`Withdraw: ${e.courseTitle}`}>
                      Withdraw
                    </Button>
                  )}
                  <Button variant="secondary" compact onClick={() => setHistory(e)} aria-label={`History: ${e.courseTitle}`}>
                    History
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {withdrawing && (
        <ConfirmDialog
          title="Withdraw?"
          action="Withdraw"
          danger
          run={() => enrollmentApi.cancel(withdrawing.id)}
          done="Withdrawn"
          onClose={() => setWithdrawing(null)}
        >
          You will lose your {withdrawing.status === 'APPROVED' ? 'seat' : 'place'} on {withdrawing.courseTitle}.
        </ConfirmDialog>
      )}
      {history && <HistoryDialog enrollment={history} admin={false} onClose={() => setHistory(null)} />}
    </>
  )
}
