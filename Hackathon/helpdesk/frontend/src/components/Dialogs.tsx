import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../api/client'
import { agentApi, ticketApi } from '../api/endpoints'
import type { Ticket, TicketInput, TicketStatus } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { plural, statusLabel } from '../format'
import { useRefreshAll } from '../queries'
import { Confirm, Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, SelectField, TextAreaField } from './ui'

/** Runs one change, shows field errors under the fields and anything else as a message, then refreshes and closes. */
function useSubmit<T>(run: () => Promise<T>, done: (result: T) => void, onClose: () => void) {
  const refresh = useRefreshAll()
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      done(result)
      refresh()
      onClose()
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) setFieldErrors(e.fieldErrors)
      else setError(errorMessage(e))
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setFieldErrors({})
    setError(null)
    mutation.mutate()
  }
  return { submit, fieldErrors, error, busy: mutation.isPending }
}

function Form({ title, onClose, onSubmit, error, busy, action, danger, disabled, children }: {
  title: string
  onClose: () => void
  onSubmit: (e: FormEvent) => void
  error: string | null
  busy: boolean
  action: string
  danger?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {children}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy} disabled={disabled}>
            {action}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function NewTicketDialog({ onClose, onRaised }: { onClose: () => void; onRaised: (t: Ticket) => void }) {
  const toast = useToast()
  const meta = useQuery({ queryKey: ['meta'], queryFn: ticketApi.meta, staleTime: Infinity })
  const [form, setForm] = useState<TicketInput>({ title: '', description: '', category: '', priority: 'MEDIUM' })
  const set = (key: keyof TicketInput) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const similar = useQuery({ queryKey: ['similar', form.category], queryFn: () => ticketApi.similar(form.category), enabled: form.category !== '' })
  const submit = useSubmit(
    () => ticketApi.raise(form),
    (t) => {
      toast.success(`${t.number} raised`)
      onRaised(t)
    },
    onClose,
  )
  return (
    <Form title="New ticket" onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action="Raise ticket">
      <SelectField label="What is it about?" value={form.category} onChange={set('category')} error={submit.fieldErrors.category}>
        <option value="">Choose…</option>
        {meta.data?.categories.map((c) => (
          <option key={c} value={c}>
            {statusLabel(c)}
          </option>
        ))}
      </SelectField>
      {similar.data && similar.data.count > 0 && (
        <Notice tone="info">
          You already have {plural(similar.data.count, 'unfinished ticket')} about this:{' '}
          {similar.data.items.map((i, n) => (
            <span key={i.id}>
              {n > 0 && ', '}
              <Link to={`/tickets/${i.id}`} className="link">
                {i.number}
              </Link>{' '}
              ({i.title})
            </span>
          ))}
          . If it is the same problem, add a message there instead.
        </Notice>
      )}
      <Field label="Title" value={form.title} onChange={set('title')} maxLength={120} error={submit.fieldErrors.title} />
      <TextAreaField label="What happened?" value={form.description} onChange={set('description')} maxLength={2000} error={submit.fieldErrors.description} />
      <SelectField label="How urgent is it?" value={form.priority} onChange={set('priority')} error={submit.fieldErrors.priority}>
        {meta.data?.priorities.map((p) => (
          <option key={p.name} value={p.name}>
            {statusLabel(p.name)}: fixed within {p.slaHours} {p.name === 'CRITICAL' ? 'hours' : 'working hours'}
          </option>
        ))}
      </SelectField>
    </Form>
  )
}

const MOVE_TEXT: Partial<Record<TicketStatus, { label: string; hint: string; action: string; done: string }>> = {
  IN_PROGRESS: { label: 'Note (optional)', hint: 'The employee reads this.', action: 'Save', done: 'is being worked on' },
  WAITING_ON_EMPLOYEE: { label: 'What do you need from them?', hint: 'The clock pauses until they reply.', action: 'Send the question', done: 'is waiting for the employee' },
  RESOLVED: { label: 'How was it fixed?', hint: 'The employee reads this.', action: 'Mark resolved', done: 'is resolved' },
  CLOSED: { label: 'Reason for closing', hint: 'Needed while the employee still has time to reply.', action: 'Close it', done: 'is closed' },
}

/** An agent's status move with its note. Resolving a colleague's ticket asks for a tick first. */
export function MoveDialog({ ticket, to, title, onClose }: { ticket: Ticket; to: TicketStatus; title: string; onClose: () => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const [note, setNote] = useState('')
  const [anyway, setAnyway] = useState(false)
  const text = MOVE_TEXT[to]!
  const colleague = to === 'RESOLVED' && ticket.assigneeUsername !== null && ticket.assigneeUsername !== user?.username
  const form = useSubmit(
    () => agentApi.setStatus(ticket.id, to, note.trim(), anyway),
    (t) => toast.success(`${t.number} ${text.done}`),
    onClose,
  )
  return (
    <Form title={`${title}: ${ticket.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={text.action} disabled={colleague && !anyway}>
      <TextAreaField label={text.label} hint={text.hint} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} error={form.fieldErrors.note} autoFocus />
      {colleague && (
        <div className="space-y-2">
          <Notice>This is {ticket.assigneeName}’s ticket.</Notice>
          <Confirm checked={anyway} onChange={setAnyway}>
            Resolve it anyway
          </Confirm>
        </div>
      )}
    </Form>
  )
}

/** The employee cancelling an open ticket, or saying a resolved one is still broken. */
export function EmployeeDialog({ ticket, kind, onClose }: { ticket: Ticket; kind: 'cancel' | 'reopen'; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const reopen = kind === 'reopen'
  const form = useSubmit(
    () => (reopen ? ticketApi.reopen(ticket.id, reason.trim()) : ticketApi.cancel(ticket.id, reason.trim())),
    (t) => toast.success(`${t.number} ${reopen ? 'reopened' : 'cancelled'}`),
    onClose,
  )
  return (
    <Form title={`${reopen ? 'It is still broken' : 'Cancel this ticket'}: ${ticket.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={reopen ? 'Reopen it' : 'Cancel the ticket'} danger={!reopen}>
      <TextAreaField label={reopen ? 'What is still wrong?' : 'Why (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} error={form.fieldErrors.reason} autoFocus />
    </Form>
  )
}
