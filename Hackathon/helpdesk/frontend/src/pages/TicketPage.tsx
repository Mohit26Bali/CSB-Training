import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { agentApi, ticketApi } from '../api/endpoints'
import type { Ticket, TicketStatus } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { EmployeeDialog, MoveDialog } from '../components/Dialogs'
import { Confirm, Notice } from '../components/parts'
import { Conversation, Files, Sla } from '../components/TicketParts'
import { useToast } from '../components/Toast'
import { Button, ErrorState, LoadingState, PriorityBadge, SelectField, StatusBadge, TextAreaField } from '../components/ui'
import { conversation, employeePrompt, formatDateTime, moveLabel, statusLabel } from '../format'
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

function Composer({ ticket, agent }: { ticket: Ticket; agent: boolean }) {
  const refresh = useRefreshAll()
  const toast = useToast()
  const [text, setText] = useState('')
  const [internal, setInternal] = useState(false)
  const send = useMutation({
    mutationFn: () => ticketApi.comment(ticket.id, text.trim(), agent && internal),
    onSuccess: () => {
      setText('')
      toast.success(internal ? 'Note saved' : 'Message sent')
      refresh()
    },
  })
  if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') return null
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (text.trim()) send.mutate()
      }}
      className="card p-4"
    >
      <TextAreaField label={agent ? (internal ? 'Internal note' : 'Reply to the employee') : 'Add a message'} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
      {agent && (
        <Confirm checked={internal} onChange={setInternal}>
          Internal: the employee will not see it
        </Confirm>
      )}
      {!agent && ticket.status === 'RESOLVED' && <p className="text-sm text-muted">A message does not reopen the ticket. If it is still broken, use “It is still broken”.</p>}
      {send.isError && <Notice tone="bad">{errorMessage(send.error)}</Notice>}
      <Button type="submit" variant="secondary" compact className="mt-2" loading={send.isPending} disabled={!text.trim()}>
        {agent && internal ? 'Save the note' : 'Send'}
      </Button>
    </form>
  )
}

function EmployeePanel({ t }: { t: Ticket }) {
  const confirm = useAction(`${t.number} closed. Glad it is fixed.`)
  const [dialog, setDialog] = useState<'cancel' | 'reopen' | null>(null)
  const can = (a: Ticket['employeeActions'][number]) => t.employeeActions.includes(a)
  const prompt = employeePrompt(t)
  return (
    <>
      {prompt && <Notice tone="info">{prompt}</Notice>}
      {t.employeeActions.length > 0 && (
        <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
          {can('CONFIRM') && (
            <Button loading={confirm.isPending} onClick={() => confirm.mutate(() => ticketApi.confirm(t.id))}>
              Yes, it is fixed
            </Button>
          )}
          {can('REOPEN') && (
            <Button variant="secondary" onClick={() => setDialog('reopen')}>
              It is still broken
            </Button>
          )}
          {can('CANCEL') && (
            <Button variant="secondary" onClick={() => setDialog('cancel')}>
              Cancel the ticket
            </Button>
          )}
        </div>
      )}
      {dialog && <EmployeeDialog ticket={t} kind={dialog} onClose={() => setDialog(null)} />}
    </>
  )
}

function AgentPanel({ t }: { t: Ticket }) {
  const agents = useQuery({ queryKey: ['agents'], queryFn: agentApi.agents })
  const meta = useQuery({ queryKey: ['meta'], queryFn: ticketApi.meta, staleTime: Infinity })
  const assign = useAction('Assignment saved')
  const triage = useAction('Details saved')
  const [moving, setMoving] = useState<TicketStatus | null>(null)
  const active = t.status === 'OPEN' || t.status === 'IN_PROGRESS' || t.status === 'WAITING_ON_EMPLOYEE'
  return (
    <div className="space-y-4">
      {t.allowedNext.length > 0 && (
        <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
          {t.allowedNext.map((to, i) => (
            <Button key={to} variant={i === 0 ? 'primary' : 'secondary'} onClick={() => setMoving(to)}>
              {moveLabel(t.status, to)}
            </Button>
          ))}
        </div>
      )}
      {active && (
        <div className="card space-y-3 p-4">
          <SelectField
            label="Assigned to"
            value={t.assigneeUsername ?? ''}
            onChange={(e) => {
              // read now: the controlled select snaps back before the request is made
              const to = e.target.value
              assign.mutate(() => agentApi.assign(t.id, to))
            }}
          >
            {t.status === 'OPEN' && <option value="">Nobody</option>}
            {agents.data?.map((a) => (
              <option key={a.username} value={a.username}>
                {a.fullname} ({a.activeTickets})
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Priority"
            value={t.priority}
            onChange={(e) => {
              const priority = e.target.value
              triage.mutate(() => agentApi.triage(t.id, { priority }))
            }}
          >
            {meta.data?.priorities.map((p) => (
              <option key={p.name} value={p.name}>
                {statusLabel(p.name)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Category"
            value={t.category}
            onChange={(e) => {
              const category = e.target.value
              triage.mutate(() => agentApi.triage(t.id, { category }))
            }}
          >
            {meta.data?.categories.map((c) => (
              <option key={c} value={c}>
                {statusLabel(c)}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      {moving && <MoveDialog ticket={t} to={moving} title={moveLabel(t.status, moving)} onClose={() => setMoving(null)} />}
    </div>
  )
}

export function TicketPage() {
  const id = Number(useParams().id)
  const { user } = useAuth()
  const agent = user?.role === 'SUPPORT_AGENT'
  const detail = useQuery({ queryKey: ['ticket', id], queryFn: () => ticketApi.detail(id), refetchInterval: 30_000 })

  if (detail.isLoading) return <LoadingState label="Loading the ticket…" />
  if (detail.isError || !detail.data) return <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
  const { ticket: t, comments, events, attachments } = detail.data

  return (
    <>
      <p>
        <Link to={agent ? '/agent/queue' : '/tickets'} className="link inline-flex min-h-11 items-center">
          Back to {agent ? 'the queue' : 'my tickets'}
        </Link>
      </p>
      <header className="mb-6 mt-2 space-y-2">
        <h1 className="break-words font-display text-3xl font-semibold">{t.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={t.status} label={!agent && t.status === 'WAITING_ON_EMPLOYEE' ? 'Waiting for you' : undefined} />
          <PriorityBadge priority={t.priority} />
          <span className="text-sm text-muted">
            {t.number} · {statusLabel(t.category)} · raised {formatDateTime(t.createdAt)}
            {agent && ` by ${t.requesterName}`}
          </span>
        </div>
        <p>
          <Sla ticket={t} forEmployee={!agent} />
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <section aria-label="What happened" className="card p-4">
            <p className="whitespace-pre-wrap break-words">{t.description}</p>
          </section>
          {t.resolution && (
            <section aria-label="Resolution" className="card border-[var(--ok)] p-4">
              <h2 className="font-display text-xl font-semibold">Resolution</h2>
              <p className="mt-1 whitespace-pre-wrap break-words">{t.resolution}</p>
            </section>
          )}
          <Files ticket={t} attachments={attachments} />
          <section aria-label="History">
            <h2 className="mb-2 font-display text-xl font-semibold">History</h2>
            <Conversation entries={conversation(comments, events)} />
          </section>
          <Composer ticket={t} agent={agent} />
        </div>
        <aside className="order-first space-y-4 lg:order-none" aria-label="What you can do">
          {agent ? <AgentPanel t={t} /> : <EmployeePanel t={t} />}
          <p className="text-sm text-muted">{t.assigneeName ? `Looked after by ${t.assigneeName}.` : 'Not yet assigned.'}</p>
        </aside>
      </div>
    </>
  )
}
