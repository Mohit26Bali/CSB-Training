import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { agentApi, claimApi } from '../api/endpoints'
import type { Claim } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { AgentActions } from '../components/AgentActions'
import { TextDialog, WarrantyDialog } from '../components/Dialogs'
import { Notice } from '../components/parts'
import { Receipt } from '../components/Receipt'
import { useToast } from '../components/Toast'
import { Button, ErrorState, LoadingState, PriorityBadge, SelectField, StatusBadge, TextAreaField } from '../components/ui'
import { eventTitle, formatDateTime, formatDay, isOpen, isUndecided, statusLabel } from '../format'
import { useRefreshAll } from '../queries'

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="break-words font-medium">{children}</dd>
    </div>
  )
}

function Composer({ claim, agent }: { claim: Claim; agent: boolean }) {
  const refresh = useRefreshAll()
  const toast = useToast()
  const [text, setText] = useState('')
  const send = useMutation({
    mutationFn: () => (agent ? agentApi.message(claim.id, text.trim()) : claimApi.message(claim.id, text.trim())),
    onSuccess: () => {
      setText('')
      toast.success('Message sent')
      refresh()
    },
  })
  if (!isOpen(claim.status)) return null
  return (
    <form
      className="card p-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (text.trim()) send.mutate()
      }}
    >
      <TextAreaField label={agent ? 'Message to the customer' : claim.status === 'NEEDS_INFO' ? 'Your answer' : 'Add a message'} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
      {send.isError && <Notice tone="bad">{errorMessage(send.error)}</Notice>}
      <Button type="submit" variant="secondary" compact className="mt-2" loading={send.isPending} disabled={!text.trim()}>
        Send
      </Button>
    </form>
  )
}

export function ClaimPage() {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const agent = user?.role === 'SERVICE_AGENT'
  const toast = useToast()
  const refresh = useRefreshAll()
  const detail = useQuery({ queryKey: ['claim', id], queryFn: () => (agent ? agentApi.detail(id) : claimApi.detail(id)), refetchInterval: 30_000 })
  const priority = useMutation({
    mutationFn: (value: string) => agentApi.priority(id, value),
    onSuccess: () => {
      toast.success('Priority saved')
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const [dialog, setDialog] = useState<'withdraw' | 'warranty' | null>(null)

  if (detail.isLoading) return <LoadingState label="Loading the claim…" />
  if (detail.isError || !detail.data) return <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
  const { claim: c, events, earlierClaims } = detail.data

  return (
    <>
      <p>
        <Link to={agent ? '/agent' : '/claims'} className="link inline-flex min-h-11 items-center">
          Back to {agent ? 'the queue' : 'my claims'}
        </Link>
      </p>
      <header className="mb-6 mt-2 space-y-2">
        <h1 className="break-words font-display text-3xl font-semibold">
          {c.brand} {c.productName}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={c.status} label={statusLabel(c.status)} />
          <PriorityBadge priority={c.priority} />
          <span className="text-sm text-muted">
            {c.number}
            {agent && ` · ${c.customerName}`}
          </span>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section aria-label="Details" className="card space-y-4 p-4">
            <p className="whitespace-pre-wrap break-words">{c.issueDescription}</p>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact term="Serial number">{c.serialNumber}</Fact>
              <Fact term="Bought">{formatDay(c.purchaseDate)}</Fact>
              <Fact term="Warranty">
                {c.warrantyMonths} months, until {formatDay(c.warrantyEnd)}
              </Fact>
              {c.decidedByName && <Fact term="Decided by">{c.decidedByName}</Fact>}
              {c.outcome && <Fact term="Outcome">{statusLabel(c.outcome)}</Fact>}
            </dl>
            <Receipt productId={c.productId} file={c.receiptFile} label={c.productName} agent={agent} canUpload={!agent && isUndecided(c.status)} />
          </section>
          {(c.rejectionReason || c.resolutionNote) && (
            <section aria-label="Result" className="card border-accent p-4">
              <h2 className="font-display text-xl font-semibold">{c.rejectionReason ? 'Why it was rejected' : 'What was done'}</h2>
              <p className="mt-1 whitespace-pre-wrap break-words">{c.rejectionReason ?? c.resolutionNote}</p>
            </section>
          )}
          <section aria-label="History">
            <h2 className="mb-2 font-display text-xl font-semibold">History</h2>
            <ol className="space-y-3">
              {events.map((e) => (
                <li key={e.id} className={`card p-3 sm:p-4 ${e.type === 'MESSAGE' && !e.byAgent ? 'border-accent bg-accent-soft' : ''}`}>
                  <p className="font-semibold">{eventTitle(e.type)}</p>
                  <p className="text-sm text-muted">
                    {e.actorName}
                    {e.byAgent && ' · service centre'} · {formatDateTime(e.at)}
                  </p>
                  {e.message && <p className="mt-1 whitespace-pre-wrap break-words">{e.message}</p>}
                </li>
              ))}
            </ol>
          </section>
          <Composer claim={c} agent={agent} />
        </div>
        <aside className="order-first space-y-4 lg:order-none" aria-label="What you can do">
          {!agent && c.status === 'NEEDS_INFO' && <Notice tone="info">We have a question for you. Answer below.</Notice>}
          {agent && <AgentActions claim={c} />}
          {!agent && isUndecided(c.status) && (
            <Button variant="secondary" onClick={() => setDialog('withdraw')}>
              Withdraw claim
            </Button>
          )}
          {agent && isOpen(c.status) && (
            <div className="card space-y-3 p-4">
              <SelectField
                label="Priority"
                value={c.priority}
                onChange={(e) => {
                  // read now: the controlled select snaps back before the request is made
                  const value = e.target.value
                  priority.mutate(value)
                }}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </SelectField>
              {isUndecided(c.status) && (
                <Button variant="secondary" onClick={() => setDialog('warranty')}>
                  Correct the warranty
                </Button>
              )}
            </div>
          )}
          {earlierClaims.length > 0 && (
            <section aria-label="Other claims for this product" className="card p-4">
              <h2 className="font-display text-lg font-semibold">Other claims for this product</h2>
              <ul>
                {earlierClaims.map((o) => (
                  <li key={o.id}>
                    <Link to={`/agent/claims/${o.id}`} className="link inline-flex min-h-11 items-center">
                      {o.number} ({statusLabel(o.status).toLowerCase()})
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
      {dialog === 'withdraw' && <TextDialog claim={c} kind="withdraw" onClose={() => setDialog(null)} />}
      {dialog === 'warranty' && <WarrantyDialog claim={c} onClose={() => setDialog(null)} />}
    </>
  )
}
