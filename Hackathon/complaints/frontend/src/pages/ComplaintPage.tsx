import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { agentApi, complaintApi } from '../api/endpoints'
import type { Complaint, ComplaintStatus } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Target, Timeline } from '../components/ComplaintParts'
import { CustomerDialog, MoveDialog } from '../components/Dialogs'
import { Confirm, Notice } from '../components/parts'
import { useToast } from '../components/Toast'
import { Button, ErrorState, LoadingState, PriorityBadge, SelectField, StatusBadge, TextAreaField } from '../components/ui'
import { customerPrompt, formatDay, moveLabel, statusLabel } from '../format'
import { useRefreshAll } from '../queries'

/** Runs a one-click change and says what happened. */
function useAction(done: string) {
  const toast = useToast()
  const refresh = useRefreshAll()
  return useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => {
      toast.success(done)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
}

function Composer({ complaint, agent }: { complaint: Complaint; agent: boolean }) {
  const refresh = useRefreshAll()
  const toast = useToast()
  const closed = complaint.status === 'CLOSED' || complaint.status === 'WITHDRAWN'
  const [text, setText] = useState('')
  const [internal, setInternal] = useState(false)
  const note = agent && (internal || closed)
  const send = useMutation({
    mutationFn: () => (agent ? agentApi.message(complaint.id, text.trim(), note) : complaintApi.reply(complaint.id, text.trim())),
    onSuccess: () => {
      setText('')
      toast.success(note ? 'Note saved' : 'Message sent')
      refresh()
    },
  })
  if (!agent && !complaint.customerActions.includes('REPLY')) return null
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (text.trim()) send.mutate()
      }}
      className="card p-4"
    >
      <TextAreaField label={note ? 'Internal note' : agent ? 'Reply to the customer' : 'Add a message'} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
      {agent && !closed && (
        <Confirm checked={internal} onChange={setInternal}>
          Internal: the customer will not see it
        </Confirm>
      )}
      {send.isError && <Notice tone="bad">{errorMessage(send.error)}</Notice>}
      <Button type="submit" variant="secondary" compact className="mt-2" loading={send.isPending} disabled={!text.trim()}>
        {note ? 'Save the note' : 'Send'}
      </Button>
    </form>
  )
}

function CustomerPanel({ c }: { c: Complaint }) {
  const confirm = useAction(`${c.number} closed. Thank you for confirming.`)
  const rate = useAction('Thank you for the rating')
  const [dialog, setDialog] = useState<'withdraw' | 'reopen' | null>(null)
  const [rating, setRating] = useState('')
  const [comment, setComment] = useState('')
  const can = (a: Complaint['customerActions'][number]) => c.customerActions.includes(a)
  const prompt = customerPrompt(c)
  return (
    <>
      {prompt && (
        <Notice tone="info">
          {prompt}
          {c.reopenUntil && can('REOPEN') ? ` You have until ${formatDay(c.reopenUntil)} to say it is not.` : ''}
        </Notice>
      )}
      {(can('CONFIRM') || can('WITHDRAW')) && (
        <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
          {can('CONFIRM') && (
            <Button loading={confirm.isPending} onClick={() => confirm.mutate(() => complaintApi.confirm(c.id))}>
              Yes, it is fixed
            </Button>
          )}
          {can('REOPEN') && (
            <Button variant="secondary" onClick={() => setDialog('reopen')}>
              It is not fixed
            </Button>
          )}
          {can('WITHDRAW') && (
            <Button variant="secondary" onClick={() => setDialog('withdraw')}>
              Withdraw it
            </Button>
          )}
        </div>
      )}
      {can('RATE') && (
        <form
          className="card space-y-3 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            rate.mutate(() => complaintApi.feedback(c.id, Number(rating), comment))
          }}
        >
          <SelectField label="How did we do?" value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">Choose…</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} of 5
              </option>
            ))}
          </SelectField>
          <TextAreaField label="Comment (optional)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
          <Button type="submit" compact loading={rate.isPending} disabled={!rating}>
            Send rating
          </Button>
        </form>
      )}
      {dialog && <CustomerDialog complaint={c} kind={dialog} onClose={() => setDialog(null)} />}
    </>
  )
}

function AgentPanel({ c }: { c: Complaint }) {
  const agents = useQuery({ queryKey: ['agents'], queryFn: agentApi.agents })
  const meta = useQuery({ queryKey: ['meta'], queryFn: complaintApi.meta, staleTime: Infinity })
  const assign = useAction('Assignment saved')
  const triage = useAction('Details saved')
  const [moving, setMoving] = useState<ComplaintStatus | null>(null)
  const active = c.status === 'OPEN' || c.status === 'IN_PROGRESS' || c.status === 'WAITING_ON_CUSTOMER'
  return (
    <div className="space-y-4">
      {c.allowedNext.length > 0 && (
        <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
          {c.allowedNext.map((to, i) => (
            <Button key={to} variant={(c.status === 'IN_PROGRESS' ? to === 'RESOLVED' : i === 0) ? 'primary' : 'secondary'} onClick={() => setMoving(to)}>
              {moveLabel(c.status, to)}
            </Button>
          ))}
        </div>
      )}
      {active && (
        <div className="card space-y-3 p-4">
          <SelectField label="Assigned to" value={c.assigneeUsername ?? ''} onChange={(e) => {
            // read now: the controlled select snaps back before the request is made
            const to = e.target.value
            assign.mutate(() => agentApi.assign(c.id, to))
          }}>
            {c.status === 'OPEN' && <option value="">Nobody</option>}
            {agents.data?.map((a) => (
              <option key={a.username} value={a.username}>
                {a.fullname} ({a.activeComplaints})
              </option>
            ))}
          </SelectField>
          <SelectField label="Priority" value={c.priority} onChange={(e) => {
            const priority = e.target.value
            triage.mutate(() => agentApi.triage(c.id, { priority }))
          }}>
            {meta.data?.priorities.map((p) => (
              <option key={p} value={p}>
                {statusLabel(p)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Category" value={c.category} onChange={(e) => {
            const category = e.target.value
            triage.mutate(() => agentApi.triage(c.id, { category }))
          }}>
            {meta.data?.categories.map((x) => (
              <option key={x} value={x}>
                {statusLabel(x)}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      {moving && <MoveDialog complaint={c} to={moving} title={moveLabel(c.status, moving)} onClose={() => setMoving(null)} />}
    </div>
  )
}

export function ComplaintPage() {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const agent = user?.role === 'SUPPORT_AGENT'
  const detail = useQuery({ queryKey: ['complaint', id], queryFn: () => complaintApi.detail(id), refetchInterval: 30_000 })

  if (detail.isLoading) return <LoadingState label="Loading the complaint…" />
  if (detail.isError || !detail.data) return <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
  const { complaint: c, timeline } = detail.data

  return (
    <>
      <p>
        <Link to={agent ? '/agent/queue' : '/complaints'} className="link inline-flex min-h-11 items-center">
          Back to {agent ? 'the queue' : 'my complaints'}
        </Link>
      </p>
      <header className="mb-6 mt-2 space-y-2">
        <h1 className="break-words font-display text-3xl font-semibold">{c.subject}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={c.status} />
          <PriorityBadge priority={c.priority} />
          <span className="text-sm text-muted">
            {c.number} · {statusLabel(c.category)} · filed {formatDay(c.createdAt)}
            {agent && ` by ${c.customerName}`}
          </span>
        </div>
        <p>
          <Target complaint={c} forCustomer={!agent} />
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section aria-label="What happened" className="card p-4">
            <p className="whitespace-pre-wrap break-words">{c.description}</p>
          </section>
          {c.resolution && (
            <section aria-label="Resolution" className="card border-[var(--ok)] p-4">
              <h2 className="font-display text-xl font-semibold">Resolution</h2>
              <p className="mt-1 whitespace-pre-wrap break-words">{c.resolution}</p>
              {c.rating !== null && (
                <p className="mt-2 text-sm text-muted">
                  Rated {c.rating} of 5{c.feedback ? `: ${c.feedback}` : ''}
                </p>
              )}
            </section>
          )}
          <section aria-label="History">
            <h2 className="mb-2 font-display text-xl font-semibold">History</h2>
            <Timeline events={timeline} />
          </section>
          <Composer complaint={c} agent={agent} />
        </div>
        <aside className="order-first space-y-4 lg:order-none" aria-label="What you can do">
          {agent ? <AgentPanel c={c} /> : <CustomerPanel c={c} />}
          <p className="text-sm text-muted">{c.assigneeName ? `Looked after by ${c.assigneeName}.` : 'Not yet assigned.'}</p>
        </aside>
      </div>
    </>
  )
}
