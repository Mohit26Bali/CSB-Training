import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { gateApi, visitApi } from '../api/endpoints'
import type { IdType, Visit, VisitInput, WalkInInput } from '../api/types'
import { ID_TYPES, localDate } from '../format'
import { useDebounced } from '../hooks'
import { useRefreshAll } from '../queries'
import { Notice } from './parts'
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

function Form({ title, onClose, onSubmit, error, busy, action, danger, children }: {
  title: string
  onClose: () => void
  onSubmit: (e: FormEvent) => void
  error: string | null
  busy: boolean
  action: string
  danger?: boolean
  children: ReactNode
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {children}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>
            {action}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function InviteDialog({ visit, onClose, onSaved }: { visit: Visit | null; onClose: () => void; onSaved?: (v: Visit) => void }) {
  const toast = useToast()
  const [form, setForm] = useState<VisitInput>({
    visitorName: visit?.visitorName ?? '',
    phone: visit?.phone ?? '',
    company: visit?.company ?? '',
    purpose: visit?.purpose ?? '',
    expectedDate: visit?.expectedDate ?? localDate(),
    expectedTime: visit?.expectedTime?.slice(0, 5) ?? '',
  })
  const set = (key: keyof VisitInput) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const submit = useSubmit(
    () => {
      const input = { ...form, expectedTime: form.expectedTime || null }
      return visit ? visitApi.update(visit.id, input) : visitApi.invite(input)
    },
    (v) => {
      toast.success(visit ? 'Invitation saved' : `${v.visitorName} invited, pass ${v.passCode}`)
      onSaved?.(v)
    },
    onClose,
  )
  return (
    <Form title={visit ? 'Edit invitation' : 'Invite a visitor'} onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action={visit ? 'Save' : 'Invite'}>
      <Field label="Visitor’s name" value={form.visitorName} onChange={set('visitorName')} maxLength={100} error={submit.fieldErrors.visitorName} />
      <Field label="Phone" type="tel" value={form.phone} onChange={set('phone')} maxLength={20} error={submit.fieldErrors.phone} />
      <Field label="Company (optional)" value={form.company} onChange={set('company')} maxLength={100} error={submit.fieldErrors.company} />
      <Field label="Purpose of the visit" value={form.purpose} onChange={set('purpose')} maxLength={200} error={submit.fieldErrors.purpose} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" min={localDate()} max={localDate(undefined, 90)} value={form.expectedDate} onChange={set('expectedDate')} error={submit.fieldErrors.expectedDate} />
        <Field label="Time (optional)" type="time" value={form.expectedTime ?? ''} onChange={set('expectedTime')} error={submit.fieldErrors.expectedTime} />
      </div>
    </Form>
  )
}

function IdFields({ idType, last4, onType, onLast4, errors }: {
  idType: IdType | null
  last4: string
  onType: (t: IdType | null) => void
  onLast4: (v: string) => void
  errors: Record<string, string>
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <SelectField label="ID seen (optional)" value={idType ?? ''} onChange={(e) => onType((e.target.value || null) as IdType | null)} error={errors.idType}>
        <option value="">None</option>
        {ID_TYPES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </SelectField>
      <Field label="Last 4 characters" hint="Never the full number" value={last4} onChange={(e) => onLast4(e.target.value)} maxLength={4} autoComplete="off" error={errors.idLast4} />
    </div>
  )
}

export function CheckInDialog({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const toast = useToast()
  const [idType, setIdType] = useState<IdType | null>(null)
  const [last4, setLast4] = useState('')
  const form = useSubmit(
    () => gateApi.checkIn(visit.id, idType, last4.trim()),
    (v) => toast.success(`${v.visitorName} is checked in`),
    onClose,
  )
  return (
    <Form title={`Check in: ${visit.visitorName}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Let them in">
      <p>
        Pass {visit.passCode}, to see {visit.hostName}. {visit.purpose}
      </p>
      <IdFields idType={idType} last4={last4} onType={setIdType} onLast4={setLast4} errors={form.fieldErrors} />
    </Form>
  )
}

/** Refusing entry, closing a visit left open from an earlier day, or undoing a check-in. */
export function GateDialog({ visit, kind, onClose }: { visit: Visit; kind: 'refuse' | 'close' | 'undo'; onClose: () => void }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const copy = {
    refuse: { title: 'Refuse entry', label: 'Why?', action: 'Refuse entry', done: 'was refused entry' },
    close: { title: 'Check out', label: 'What happened?', action: 'Check out', done: 'is checked out' },
    undo: { title: 'Undo check-in', label: '', action: 'Undo it', done: 'is no longer checked in' },
  }[kind]
  const form = useSubmit(
    () => (kind === 'refuse' ? gateApi.refuse(visit.id, text.trim()) : kind === 'close' ? gateApi.checkOut(visit.id, text.trim()) : gateApi.undo(visit.id)),
    (v) => toast.success(`${v.visitorName} ${copy.done}`),
    onClose,
  )
  return (
    <Form title={`${copy.title}: ${visit.visitorName}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={copy.action} danger={kind !== 'close'}>
      {kind === 'undo' ? (
        <p>{visit.walkIn ? 'They were a walk-in, so the record will be cancelled.' : 'They will be shown as still expected.'}</p>
      ) : (
        <TextAreaField label={copy.label} value={text} onChange={(e) => setText(e.target.value)} maxLength={255} error={form.fieldErrors.reason ?? form.fieldErrors.note} autoFocus />
      )}
    </Form>
  )
}

export function WalkInDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<WalkInInput>({ visitorName: '', phone: '', company: '', purpose: '', hostUsername: '', idType: null, idLast4: '' })
  const [hostSearch, setHostSearch] = useState('')
  const term = useDebounced(hostSearch.trim())
  const hosts = useQuery({ queryKey: ['hosts', term], queryFn: () => gateApi.hosts(term), placeholderData: (previous) => previous })
  const set = (key: 'visitorName' | 'phone' | 'company' | 'purpose' | 'hostUsername' | 'idLast4') => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const submit = useSubmit(
    () => gateApi.walkIn(form),
    (v) => toast.success(`${v.visitorName} is checked in, pass ${v.passCode}`),
    onClose,
  )
  return (
    <Form title="Walk-in visitor" onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action="Register and let in">
      <Field label="Visitor’s name" value={form.visitorName} onChange={set('visitorName')} maxLength={100} error={submit.fieldErrors.visitorName} />
      <Field label="Phone" type="tel" value={form.phone} onChange={set('phone')} maxLength={20} error={submit.fieldErrors.phone} />
      <Field label="Company (optional)" value={form.company} onChange={set('company')} maxLength={100} />
      <Field label="Purpose of the visit" value={form.purpose} onChange={set('purpose')} maxLength={200} error={submit.fieldErrors.purpose} />
      <Field label="Find the host" type="search" value={hostSearch} onChange={(e) => setHostSearch(e.target.value)} />
      <SelectField label="Here to see" value={form.hostUsername} onChange={set('hostUsername')} error={submit.fieldErrors.hostUsername}>
        <option value="">Choose…</option>
        {hosts.data?.map((h) => (
          <option key={h.username} value={h.username}>
            {h.fullname}
          </option>
        ))}
      </SelectField>
      <IdFields idType={form.idType} last4={form.idLast4} onType={(idType) => setForm((f) => ({ ...f, idType }))} onLast4={(idLast4) => setForm((f) => ({ ...f, idLast4 }))} errors={submit.fieldErrors} />
    </Form>
  )
}

export function CancelDialog({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const toast = useToast()
  const form = useSubmit(
    () => visitApi.cancel(visit.id),
    () => toast.success('Invitation cancelled'),
    onClose,
  )
  return (
    <Form title="Cancel this invitation?" onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Cancel invitation" danger>
      <p>
        {visit.visitorName} will not be let in with pass {visit.passCode}.
      </p>
    </Form>
  )
}
