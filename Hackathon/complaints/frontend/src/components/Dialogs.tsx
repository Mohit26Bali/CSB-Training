import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../api/client'
import { agentApi, complaintApi } from '../api/endpoints'
import type { Complaint, ComplaintInput, ComplaintStatus, PriorityName } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { plural, statusLabel } from '../format'
import { useRefreshAll } from '../queries'
import { Confirm, Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, SelectField, TextAreaField } from './ui'

/** Runs one change, shows the server's field errors under the fields and anything else as a message, then refreshes and closes. */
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

const PRIORITY_HELP: Record<PriorityName, string> = {
  LOW: 'Annoying, but it can wait',
  MEDIUM: 'It needs sorting out',
  HIGH: 'It is causing real trouble',
  URGENT: 'Money or safety is at risk right now',
}

export function NewComplaintDialog({ onClose, onFiled }: { onClose: () => void; onFiled: (c: Complaint) => void }) {
  const toast = useToast()
  const meta = useQuery({ queryKey: ['meta'], queryFn: complaintApi.meta, staleTime: Infinity })
  const [form, setForm] = useState<ComplaintInput>({ subject: '', description: '', category: '', priority: 'MEDIUM' })
  const set = (key: keyof ComplaintInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const similar = useQuery({ queryKey: ['similar', form.category], queryFn: () => complaintApi.similar(form.category), enabled: form.category !== '' })
  const submit = useSubmit(
    () => complaintApi.file(form),
    (c) => {
      toast.success(`${c.number} filed. We will reply soon.`)
      onFiled(c)
    },
    onClose,
  )
  return (
    <Form title="New complaint" onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action="File it">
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
          You already have {plural(similar.data.count, 'unfinished complaint')} about this:{' '}
          {similar.data.items.map((i, n) => (
            <span key={i.id}>
              {n > 0 && ', '}
              <Link to={`/complaints/${i.id}`} className="link">
                {i.number}
              </Link>{' '}
              ({i.subject})
            </span>
          ))}
          . If it is the same problem, add a message there instead.
        </Notice>
      )}
      <Field label="Subject" value={form.subject} onChange={set('subject')} maxLength={120} error={submit.fieldErrors.subject} />
      <TextAreaField label="What happened?" value={form.description} onChange={set('description')} maxLength={2000} error={submit.fieldErrors.description} />
      <SelectField label="How urgent is it?" value={form.priority} onChange={set('priority')} error={submit.fieldErrors.priority}>
        {meta.data?.priorities.map((p) => (
          <option key={p} value={p}>
            {statusLabel(p)}: {PRIORITY_HELP[p].toLowerCase()}
          </option>
        ))}
      </SelectField>
    </Form>
  )
}

const MOVE_TEXT: Partial<Record<ComplaintStatus, { title: string; label: string; hint: string; action: string; done: string }>> = {
  IN_PROGRESS: { title: 'Work on it', label: 'Note (optional)', hint: 'The customer reads this.', action: 'Save', done: 'is being worked on' },
  WAITING_ON_CUSTOMER: { title: 'Ask the customer', label: 'What do you need from them?', hint: 'The resolution clock pauses until they reply.', action: 'Send the question', done: 'is waiting for the customer' },
  RESOLVED: { title: 'Resolve', label: 'What was done', hint: 'The customer reads this.', action: 'Mark resolved', done: 'is resolved' },
  CLOSED: { title: 'Close', label: 'Reason for closing', hint: 'Needed while the customer still has time to reply.', action: 'Close it', done: 'is closed' },
}

/** An agent's status move with its note. Resolving someone else's complaint asks for a tick first. */
export function MoveDialog({ complaint, to, title, onClose }: { complaint: Complaint; to: ComplaintStatus; title: string; onClose: () => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const [note, setNote] = useState('')
  const [anyway, setAnyway] = useState(false)
  const text = MOVE_TEXT[to]!
  const colleague = to === 'RESOLVED' && complaint.assigneeUsername !== null && complaint.assigneeUsername !== user?.username
  const form = useSubmit(
    () => agentApi.setStatus(complaint.id, to, note.trim(), anyway),
    (c) => toast.success(`${c.number} ${text.done}`),
    onClose,
  )
  return (
    <Form title={`${title}: ${complaint.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={text.action} disabled={colleague && !anyway}>
      <TextAreaField label={text.label} hint={text.hint} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} error={form.fieldErrors.note} autoFocus />
      {colleague && (
        <div className="space-y-2">
          <Notice>This is {complaint.assigneeName}’s complaint.</Notice>
          <Confirm checked={anyway} onChange={setAnyway}>
            Resolve it anyway
          </Confirm>
        </div>
      )}
    </Form>
  )
}

/** The customer taking back an open complaint, or saying a resolved one is not fixed. */
export function CustomerDialog({ complaint, kind, onClose }: { complaint: Complaint; kind: 'withdraw' | 'reopen'; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const reopen = kind === 'reopen'
  const form = useSubmit(
    () => (reopen ? complaintApi.reopen(complaint.id, reason.trim()) : complaintApi.withdraw(complaint.id, reason.trim())),
    (c) => toast.success(`${c.number} ${reopen ? 'sent back to us' : 'withdrawn'}`),
    onClose,
  )
  return (
    <Form title={`${reopen ? 'It is not fixed' : 'Withdraw this complaint'}: ${complaint.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={reopen ? 'Send it back' : 'Withdraw it'} danger={!reopen}>
      <TextAreaField label={reopen ? 'What is still wrong?' : 'Why (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} error={form.fieldErrors.reason} autoFocus />
    </Form>
  )
}
