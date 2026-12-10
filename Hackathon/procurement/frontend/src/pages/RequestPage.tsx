import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { managerApi, requestApi } from '../api/endpoints'
import type { Purchase } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { NewRequestDialog, ReasonDialog } from '../components/Dialogs'
import { Notice } from '../components/parts'
import { ManagerActions } from '../components/RequestActions'
import { useToast } from '../components/Toast'
import { Button, ErrorState, LoadingState, StatusBadge } from '../components/ui'
import { copyOf, eventTitle, formatDateTime, formatMoney } from '../format'
import { useRefreshAll } from '../queries'

function EmployeeActions({ r }: { r: Purchase }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'withdraw' | 'again' | null>(null)
  const received = useMutation({
    mutationFn: () => requestApi.received(r.id),
    onSuccess: () => {
      toast.success(`${r.number} marked as received`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const again = r.status === 'REJECTED' || r.status === 'WITHDRAWN' || r.status === 'CANCELLED'
  return (
    <>
      {r.status === 'ORDERED' && <Notice tone="info">Has it arrived? Confirm it here.</Notice>}
      {(r.status === 'PENDING' || r.status === 'ORDERED' || again) && (
        <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
          {r.status === 'PENDING' && (
            <Button variant="secondary" onClick={() => setDialog('withdraw')}>
              Withdraw
            </Button>
          )}
          {r.status === 'ORDERED' && (
            <Button loading={received.isPending} onClick={() => received.mutate()}>
              I have received it
            </Button>
          )}
          {again && <Button onClick={() => setDialog('again')}>Raise again</Button>}
        </div>
      )}
      {dialog === 'withdraw' && <ReasonDialog request={r} kind="withdraw" onClose={() => setDialog(null)} />}
      {dialog === 'again' && <NewRequestDialog initial={copyOf(r)} onClose={() => setDialog(null)} onSent={(made) => navigate(`/requests/${made.id}`)} />}
    </>
  )
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

export function RequestPage() {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const manager = user?.role === 'PROCUREMENT_MANAGER'
  const detail = useQuery({ queryKey: ['request', id], queryFn: () => (manager ? managerApi.detail(id) : requestApi.detail(id)), refetchInterval: 30_000 })

  if (detail.isLoading) return <LoadingState label="Loading the request…" />
  if (detail.isError || !detail.data) return <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
  const { request: r, events } = detail.data

  return (
    <>
      <p>
        <Link to={manager ? '/manager/review' : '/requests'} className="link inline-flex min-h-11 items-center">
          Back to {manager ? 'review' : 'my requests'}
        </Link>
      </p>
      <header className="mb-6 mt-2 space-y-2">
        <h1 className="break-words font-display text-3xl font-semibold">{r.itemName}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={r.status} />
          <span className="text-sm text-muted">
            {r.number} · {r.categoryLabel}
            {manager && ` · asked by ${r.employeeName}`}
          </span>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section aria-label="Details" className="card space-y-4 p-4">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Fact term="Quantity">{r.quantity}</Fact>
              <Fact term="Cost of one">{formatMoney(r.estimatedUnitCost)}</Fact>
              <Fact term="Estimated total">{formatMoney(r.estimatedTotal)}</Fact>
              <Fact term="Price paid">{r.actualTotal === null ? 'Not recorded' : formatMoney(r.actualTotal)}</Fact>
              {r.orderReference && <Fact term="Order reference">{r.orderReference}</Fact>}
            </dl>
            <p className="whitespace-pre-wrap break-words">{r.justification}</p>
          </section>
          {(r.rejectionReason || r.closeReason) && (
            <section aria-label="Reason" className="card border-bad p-4">
              <h2 className="font-display text-xl font-semibold">Reason</h2>
              <p className="mt-1 whitespace-pre-wrap break-words">{r.rejectionReason ?? r.closeReason}</p>
            </section>
          )}
          <section aria-label="History">
            <h2 className="mb-2 font-display text-xl font-semibold">History</h2>
            <ol className="space-y-3">
              {events.map((e) => (
                <li key={e.id} className="card p-3 sm:p-4">
                  <p className="font-semibold">{eventTitle(e.type)}</p>
                  <p className="text-sm text-muted">
                    {e.actorName} · {formatDateTime(e.at)}
                  </p>
                  {e.note && <p className="mt-1 whitespace-pre-wrap break-words">{e.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside className="order-first space-y-4 lg:order-none" aria-label="What you can do">
          {manager ? <ManagerActions request={r} /> : <EmployeeActions r={r} />}
        </aside>
      </div>
    </>
  )
}
