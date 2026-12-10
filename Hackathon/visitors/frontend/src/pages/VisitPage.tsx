import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { gateApi, visitApi } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { CancelDialog, InviteDialog } from '../components/Dialogs'
import { PassCard } from '../components/PassCard'
import { GateActions, Tags, Times } from '../components/VisitParts'
import { Button, ErrorState, LoadingState } from '../components/ui'
import { eventTitle, formatDateTime, idText } from '../format'

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="break-words font-medium">{children}</dd>
    </div>
  )
}

export function VisitPage() {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const gate = user?.role === 'SECURITY_ADMIN'
  const detail = useQuery({ queryKey: ['visit', id], queryFn: () => (gate ? gateApi.detail(id) : visitApi.detail(id)), refetchInterval: 30_000 })
  const [dialog, setDialog] = useState<'edit' | 'cancel' | null>(null)

  if (detail.isLoading) return <LoadingState label="Loading the visit…" />
  if (detail.isError || !detail.data) return <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
  const { visit: v, events } = detail.data
  // the server allows an undo for ten minutes
  const canUndo = v.status === 'CHECKED_IN' && v.minutesInside !== null && v.minutesInside < 10

  return (
    <>
      <p>
        <Link to={gate ? '/gate' : '/invitations'} className="link inline-flex min-h-11 items-center">
          Back to {gate ? 'the gate' : 'my visitors'}
        </Link>
      </p>
      <header className="mb-6 mt-2 space-y-2">
        <h1 className="break-words font-display text-3xl">{v.visitorName}</h1>
        <Tags v={v} />
        <Times v={v} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section aria-label="Details" className="card p-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact term="Phone">{v.phone}</Fact>
              <Fact term="Company">{v.company ?? 'Not given'}</Fact>
              <Fact term="Purpose">{v.purpose}</Fact>
              <Fact term="Host">{v.hostName}</Fact>
              {gate && <Fact term="Identification">{idText(v)}</Fact>}
              {v.closeReason && <Fact term="Reason">{v.closeReason}</Fact>}
            </dl>
          </section>
          <section aria-label="History">
            <h2 className="mb-2 font-display text-xl">History</h2>
            <ol className="space-y-3">
              {events.map((e) => (
                <li key={e.id} className="card p-3 sm:p-4">
                  <p className="font-semibold">{eventTitle(e.type)}</p>
                  <p className="text-sm text-muted">
                    {e.actorName} · {formatDateTime(e.at)}
                  </p>
                  {e.note && <p className="mt-1 break-words">{e.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside className="order-first space-y-4 lg:order-none" aria-label="What you can do">
          {gate ? (
            <GateActions visit={v} canUndo={canUndo} />
          ) : (
            v.canCancel &&
            !v.lapsed && (
              <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
                <Button onClick={() => setDialog('edit')}>Edit</Button>
                <Button variant="secondary" onClick={() => setDialog('cancel')}>
                  Cancel invitation
                </Button>
              </div>
            )
          )}
          {v.status === 'EXPECTED' && !v.lapsed && <PassCard visit={v} />}
        </aside>
      </div>
      {dialog === 'edit' && <InviteDialog visit={v} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelDialog visit={v} onClose={() => setDialog(null)} />}
    </>
  )
}
