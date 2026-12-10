import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { recruiterApi, referralApi } from '../api/endpoints'
import type { ReferralStatus } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { MoveDialog, WithdrawDialog } from '../components/Dialogs'
import { Resume } from '../components/Resume'
import { Button, ErrorState, LoadingState, StatusBadge } from '../components/ui'
import { formatDateTime, isFinished, moveLabel, statusLabel } from '../format'

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="break-words font-medium">{children}</dd>
    </div>
  )
}

export function ReferralPage() {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const recruiter = user?.role === 'RECRUITER'
  const detail = useQuery({ queryKey: ['referral', id], queryFn: () => (recruiter ? recruiterApi.detail(id) : referralApi.detail(id)), refetchInterval: 30_000 })
  const [moving, setMoving] = useState<ReferralStatus | null>(null)
  const [withdrawing, setWithdrawing] = useState(false)

  if (detail.isLoading) return <LoadingState label="Loading the referral…" />
  if (detail.isError || !detail.data) return <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
  const { referral: r, events, otherReferrals } = detail.data
  const canWithdraw = !recruiter && !isFinished(r.status)

  return (
    <>
      <p>
        <Link to={recruiter ? '/recruiter/referrals' : '/referrals'} className="link inline-flex min-h-11 items-center">
          Back to {recruiter ? 'referrals' : 'my referrals'}
        </Link>
      </p>
      <header className="mb-6 mt-2 space-y-2">
        <h1 className="break-words font-display text-3xl font-semibold">{r.candidateName}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={r.status} />
          <span className="text-sm text-muted">
            {r.number} · {r.jobTitle}
            {recruiter && ` · referred by ${r.referrerName}`}
          </span>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section aria-label="Candidate" className="card space-y-4 p-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact term="Email">{r.candidateEmail}</Fact>
              <Fact term="Phone">{r.candidatePhone ?? 'Not given'}</Fact>
              <Fact term="Team">{r.jobDepartment}</Fact>
              <Fact term="Candidate’s agreement">{r.consentAt ? `Confirmed ${formatDateTime(r.consentAt)}` : 'Not recorded'}</Fact>
            </dl>
            {r.notes && <p className="whitespace-pre-wrap break-words">{r.notes}</p>}
          </section>
          <Resume referral={r} recruiter={recruiter} />
          <section aria-label="History">
            <h2 className="mb-2 font-display text-xl font-semibold">History</h2>
            <ol className="space-y-3">
              {events.map((e) => (
                <li key={e.id} className="card p-3 sm:p-4">
                  <p className="font-semibold">{e.status === 'SUBMITTED' ? 'Referred' : statusLabel(e.status)}</p>
                  <p className="text-sm text-muted">
                    {e.actorName} · {formatDateTime(e.at)}
                  </p>
                  {e.message && <p className="mt-1 whitespace-pre-wrap break-words">{e.message}</p>}
                  {e.privateNote && (
                    <p className="mt-2 whitespace-pre-wrap break-words border border-dashed border-line-strong bg-sunken p-2">
                      <span className="font-semibold">Private: </span>
                      {e.privateNote}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside className="order-first space-y-4 lg:order-none" aria-label="What you can do">
          {recruiter && r.allowedNext.length > 0 && (
            <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
              {r.allowedNext.map((to, i) => (
                <Button key={to} variant={i === 0 ? 'primary' : 'secondary'} onClick={() => setMoving(to)}>
                  {moveLabel(to)}
                </Button>
              ))}
            </div>
          )}
          {canWithdraw && (
            <Button variant="secondary" onClick={() => setWithdrawing(true)}>
              Withdraw
            </Button>
          )}
          {otherReferrals.length > 0 && (
            <section aria-label="Also referred for" className="card p-4">
              <h2 className="font-display text-lg font-semibold">Also referred for</h2>
              <ul>
                {otherReferrals.map((o) => (
                  <li key={o.id}>
                    <Link to={`/recruiter/referrals/${o.id}`} className="link inline-flex min-h-11 items-center">
                      {o.number} {o.jobTitle} ({statusLabel(o.status).toLowerCase()})
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
      {moving && <MoveDialog referral={r} to={moving} onClose={() => setMoving(null)} />}
      {withdrawing && <WithdrawDialog referral={r} onClose={() => setWithdrawing(false)} />}
    </>
  )
}
