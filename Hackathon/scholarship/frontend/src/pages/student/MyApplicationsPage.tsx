import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { applicationApi } from '../../api/endpoints'
import type { Application } from '../../api/types'
import { WithdrawModal } from '../../components/DecisionModals'
import { Notice, ScoreBar } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { formatDate, formatMoney, statusLabel } from '../../format'

export function MyApplicationsPage() {
  const [withdrawing, setWithdrawing] = useState<Application | null>(null)
  const list = useQuery({ queryKey: ['applications', 'mine'], queryFn: applicationApi.mine })

  if (list.isPending) return <LoadingState />
  if (list.isError) return <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />

  return (
    <>
      <PageHeader title="My applications" subtitle="Where each application stands, and the reason for every decision." />
      {list.data.length === 0 ? (
        <EmptyState title="You have not applied yet" hint="Find a scholarship that fits." action={<Link to="/programs" className="btn btn-primary">See the scholarships</Link>} />
      ) : (
        <ul className="space-y-2">
          {list.data.map((a) => (
            <li key={a.id} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-72">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">{a.programName}</h2>
                  <StatusBadge status={a.status} label={statusLabel(a.status)} />
                </div>
                <p className="mt-1 text-muted">
                  {a.course}, year {a.yearOfStudy} · CGPA {a.gpa.toFixed(2)} · family income {formatMoney(a.annualFamilyIncome)} · submitted {formatDate(a.submittedAt)}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium">Score {a.eligibilityScore}</span>
                  <ScoreBar score={a.eligibilityScore} />
                  <span className="text-muted">{a.meetsCriteria ? 'Meets the criteria' : 'Does not meet the criteria'}</span>
                </div>
                {a.status === 'APPROVED' && (
                  <div className="mt-3 max-w-[70ch] space-y-2">
                    <Notice tone="info">
                      Awarded {formatMoney(a.awardedAmount ?? a.programAmount)}
                      {a.decidedAt ? ` on ${formatDate(a.decidedAt)}` : ''}.
                    </Notice>
                    {a.decisionReason && <p>Reason: {a.decisionReason}</p>}
                  </div>
                )}
                {a.status === 'REJECTED' && a.decisionReason && <p className="mt-3 max-w-[70ch] text-bad">Reason: {a.decisionReason}</p>}
                {a.status === 'WITHDRAWN' && (
                  <p className="mt-3 text-muted">
                    You withdrew this on {formatDate(a.withdrawnAt)}
                    {a.withdrawReason ? `: ${a.withdrawReason}` : ''}. While the scholarship is open you can{' '}
                    <Link to="/programs" className="link">
                      apply again
                    </Link>
                    .
                  </p>
                )}
              </div>
              {a.status === 'SUBMITTED' && (
                <Button variant="secondary" compact onClick={() => setWithdrawing(a)}>
                  Withdraw<span className="sr-only"> {a.programName}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {withdrawing && <WithdrawModal application={withdrawing} onClose={() => setWithdrawing(null)} />}
    </>
  )
}
