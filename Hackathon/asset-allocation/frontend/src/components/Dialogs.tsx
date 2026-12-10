import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi, employeeApi, metaApi } from '../api/endpoints'
import type { Asset, AssetInput, Assignment, Employee } from '../api/types'
import { dueBounds, statusLabel } from '../format'
import { useDebounced } from '../hooks'
import { useRefreshAll } from '../queries'
import { Confirm, Notice, SearchBox } from './parts'
import { useToast } from './Toast'
import { Button, Field, LoadingState, Modal, SelectField, TextAreaField } from './ui'

/* ---------- shared form plumbing ---------- */

/** Runs one change, shows the server's field errors under the fields and anything else as a message, then refreshes and closes. */
function useSubmit<T>(run: () => Promise<T>, done: (result: T) => string, onClose: () => void) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      toast.success(done(result))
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

function Form({
  title,
  onClose,
  onSubmit,
  error,
  busy,
  action,
  danger,
  disabled,
  children,
}: {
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

/* ---------- choosing a person ---------- */

/** A searchable list of active employees, with how many things each already holds. */
function EmployeePicker({ value, onChange, exclude, error }: { value: string; onChange: (username: string) => void; exclude?: string; error?: string }) {
  const [search, setSearch] = useState('')
  const term = useDebounced(search.trim())
  const list = useQuery({
    queryKey: ['employees', 'active', term],
    queryFn: () => adminApi.employees({ search: term || undefined, page: 0, size: 8 }),
    placeholderData: (previous) => previous,
  })
  const people = (list.data ?? []).filter((p) => p.username !== exclude)
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">Employee</legend>
      <SearchBox label="Find by name" value={search} onChange={setSearch} />
      <div className="mt-2 space-y-2">
        {list.isLoading && <LoadingState label="Loading people…" />}
        {!list.isLoading && people.length === 0 && <p className="text-muted">Nobody matches.</p>}
        {people.map((p: Employee) => (
          <label key={p.id} className={`flex min-h-12 cursor-pointer items-center gap-3 border p-3 ${value === p.username ? 'border-accent bg-accent-soft' : 'border-line'}`} style={{ borderRadius: 'var(--r-ctl)' }}>
            <input type="radio" name="employee" className="size-4 accent-[var(--accent)]" checked={value === p.username} onChange={() => onChange(p.username)} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-ink">{p.fullname}</span>
              <span className="block text-sm text-muted">
                holds {p.activeAssets} of 5
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && <p className="mt-1.5 text-sm font-medium text-bad">{error}</p>}
    </fieldset>
  )
}

function DueField({ value, onChange, error, required }: { value: string; onChange: (v: string) => void; error?: string; required?: boolean }) {
  const [bounds] = useState(() => dueBounds(new Date()))
  return (
    <Field
      label={required ? 'Due date' : 'Due date (optional)'}
      type="date"
      min={bounds.min}
      max={bounds.max}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error}
    />
  )
}

/* ---------- the admin's moves ---------- */

export function AssignDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const [employee, setEmployee] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [note, setNote] = useState('')
  const [anyway, setAnyway] = useState(false)
  const poor = asset.condition === 'POOR'
  const form = useSubmit(
    () => adminApi.assign(asset.id, { employeeUsername: employee, dueDate, note, allowPoor: anyway }),
    (a) => `${a.assetTag} handed to ${a.employeeName}`,
    onClose,
  )
  return (
    <Form title={`Assign ${asset.assetTag}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Assign" disabled={!employee || (poor && !anyway)}>
      <p className="text-muted">{asset.name}</p>
      <EmployeePicker value={employee} onChange={setEmployee} error={form.fieldErrors.employeeUsername} />
      <DueField value={dueDate} onChange={setDueDate} error={form.fieldErrors.dueDate} />
      <TextAreaField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} error={form.fieldErrors.note} />
      {poor && (
        <div className="space-y-2">
          <Notice>{asset.assetTag} is in poor condition.</Notice>
          <Confirm checked={anyway} onChange={setAnyway}>
            Assign it anyway
          </Confirm>
        </div>
      )}
    </Form>
  )
}

export function TransferDialog({ assignment, onClose }: { assignment: Assignment; onClose: () => void }) {
  const [employee, setEmployee] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [note, setNote] = useState('')
  const form = useSubmit(
    () => adminApi.transfer(assignment.id, employee, dueDate, note),
    (a) => `${a.assetTag} transferred to ${a.employeeName}`,
    onClose,
  )
  return (
    <Form title={`Transfer ${assignment.assetTag}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Transfer" disabled={!employee}>
      <p className="text-muted">Held by {assignment.employeeName}. It moves to the new person in one step.</p>
      <EmployeePicker value={employee} onChange={setEmployee} exclude={assignment.employeeUsername} error={form.fieldErrors.employeeUsername} />
      <DueField value={dueDate} onChange={setDueDate} error={form.fieldErrors.dueDate} />
      <TextAreaField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
    </Form>
  )
}

export function CheckInDialog({ assignment, onClose }: { assignment: Assignment; onClose: () => void }) {
  const [condition, setCondition] = useState<string>('')
  const [note, setNote] = useState('')
  const [repair, setRepair] = useState(false)
  const meta = useQuery({ queryKey: ['meta'], queryFn: metaApi.meta, staleTime: Infinity })
  const form = useSubmit(
    () => adminApi.accept(assignment.id, condition, note, repair),
    (a) => `${a.assetTag} checked in${repair ? ' and sent to repair' : ''}`,
    onClose,
  )
  return (
    <Form title={`Check in ${assignment.assetTag}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Check in">
      <p className="text-muted">From {assignment.employeeName}.</p>
      {assignment.status === 'ASSIGNED' && <Notice tone="info">They have not asked to return it. It is still recorded as a check-in.</Notice>}
      {assignment.returnNote && <p>Their note: “{assignment.returnNote}”</p>}
      <SelectField label="Condition it came back in" value={condition} onChange={(e) => setCondition(e.target.value)} error={form.fieldErrors.condition}>
        <option value="">Choose…</option>
        {meta.data?.conditions.map((c) => (
          <option key={c} value={c}>
            {statusLabel(c)}
          </option>
        ))}
      </SelectField>
      {condition === 'POOR' && <Notice>It came back in poor condition. Consider sending it to repair.</Notice>}
      <Confirm checked={repair} onChange={setRepair}>
        Send it straight to repair
      </Confirm>
      <TextAreaField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
    </Form>
  )
}

export function DueDialog({ assignment, onClose }: { assignment: Assignment; onClose: () => void }) {
  const [dueDate, setDueDate] = useState(assignment.dueDate ?? '')
  const form = useSubmit(
    () => adminApi.changeDue(assignment.id, dueDate),
    (a) => `Due date for ${a.assetTag} saved`,
    onClose,
  )
  return (
    <Form title={`Due date for ${assignment.assetTag}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Save">
      <DueField required value={dueDate} onChange={setDueDate} error={form.fieldErrors.dueDate} />
    </Form>
  )
}

export type NoteKind = 'cancel' | 'lost' | 'found'

const NOTE_TEXT: Record<NoteKind, { title: string; intro: string; action: string; label: string; done: string }> = {
  cancel: { title: 'Cancel the hand-over', intro: 'Use this for a mistake. The asset goes back into stock and the history says it was cancelled.', action: 'Cancel the hand-over', label: 'Why (optional)', done: 'Hand-over cancelled' },
  lost: { title: 'Mark as lost or stolen', intro: 'The asset leaves stock. If someone holds it, their assignment ends as lost.', action: 'Mark as lost', label: 'What happened (optional)', done: 'Marked as lost' },
  found: { title: 'Mark as found', intro: 'The asset goes back into stock as available.', action: 'Mark as found', label: 'Where it was (optional)', done: 'Marked as found' },
}

/** Cancel, lost and found each take an optional explanation that is kept in the change log. */
export function NoteDialog({ kind, asset, assignmentId, onClose }: { kind: NoteKind; asset: { id: number; assetTag: string }; assignmentId?: number | null; onClose: () => void }) {
  const [note, setNote] = useState('')
  const text = NOTE_TEXT[kind]
  const form = useSubmit<unknown>(
    () => (kind === 'cancel' ? adminApi.cancel(assignmentId as number, note) : kind === 'lost' ? adminApi.lost(asset.id, note) : adminApi.found(asset.id, note)),
    () => `${asset.assetTag}: ${text.done.toLowerCase()}`,
    onClose,
  )
  return (
    <Form title={`${text.title}: ${asset.assetTag}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={text.action} danger={kind !== 'found'}>
      <p className="text-muted">{text.intro}</p>
      <TextAreaField label={text.label} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} error={form.fieldErrors.note} />
    </Form>
  )
}

export function StatusDialog({ asset, to, onClose }: { asset: Asset; to: 'IN_REPAIR' | 'AVAILABLE' | 'RETIRED'; onClose: () => void }) {
  const text = {
    IN_REPAIR: { title: 'Send to repair', intro: 'It cannot be assigned until it is marked repaired.', action: 'Send to repair' },
    AVAILABLE: { title: 'Mark as repaired', intro: 'It goes back into stock.', action: 'Mark as repaired' },
    RETIRED: { title: 'Retire', intro: 'A retired asset is read-only and can never be used again.', action: 'Retire for good' },
  }[to]
  const form = useSubmit(
    () => adminApi.setStatus(asset.id, to),
    (a) => `${a.assetTag}: ${statusLabel(a.status).toLowerCase()}`,
    onClose,
  )
  return (
    <Form title={`${text.title}: ${asset.assetTag}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={text.action} danger={to === 'RETIRED'}>
      <p className="text-muted">{text.intro}</p>
    </Form>
  )
}

/** Register a new asset, or edit one. Every changed field is written to its change log. */
export function AssetForm({ asset, onClose }: { asset: Asset | null; onClose: () => void }) {
  const meta = useQuery({ queryKey: ['meta'], queryFn: metaApi.meta, staleTime: Infinity })
  const [form, setForm] = useState<AssetInput>({
    assetTag: asset?.assetTag ?? '',
    serialNumber: asset?.serialNumber ?? '',
    name: asset?.name ?? '',
    category: asset?.category ?? '',
    brand: asset?.brand ?? '',
    model: asset?.model ?? '',
    purchaseDate: asset?.purchaseDate ?? '',
    purchasePrice: asset?.purchasePrice == null ? '' : String(asset.purchasePrice),
    condition: asset?.condition ?? 'NEW',
    notes: asset?.notes ?? '',
  })
  const set = (key: keyof AssetInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const submit = useSubmit(
    () => (asset ? adminApi.updateAsset(asset.id, form) : adminApi.createAsset(form)),
    (a) => `${a.assetTag} ${asset ? 'saved' : 'added'}`,
    onClose,
  )
  const errors = submit.fieldErrors
  return (
    <Form title={asset ? `Edit ${asset.assetTag}` : 'New asset'} onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action={asset ? 'Save changes' : 'Add asset'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Asset tag" placeholder="LT-1001" maxLength={11} value={form.assetTag} onChange={set('assetTag')} error={errors.assetTag} autoFocus />
        <Field label="Serial number" maxLength={30} value={form.serialNumber} onChange={set('serialNumber')} error={errors.serialNumber} />
      </div>
      <Field label="Name" placeholder="Dell Latitude 5440" maxLength={80} value={form.name} onChange={set('name')} error={errors.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Category" value={form.category} onChange={set('category')} error={errors.category}>
          <option value="">Choose…</option>
          {meta.data?.categories.map((c) => (
            <option key={c} value={c}>
              {statusLabel(c)}
            </option>
          ))}
        </SelectField>
        <SelectField label="Condition" value={form.condition} onChange={set('condition')} error={errors.condition}>
          {meta.data?.conditions.map((c) => (
            <option key={c} value={c}>
              {statusLabel(c)}
            </option>
          ))}
        </SelectField>
        <Field label="Brand (optional)" maxLength={40} value={form.brand} onChange={set('brand')} error={errors.brand} />
        <Field label="Model (optional)" maxLength={40} value={form.model} onChange={set('model')} error={errors.model} />
        <Field label="Purchase date (optional)" type="date" value={form.purchaseDate} onChange={set('purchaseDate')} error={errors.purchaseDate} />
        <Field label="Price in rupees (optional)" type="number" min="0" inputMode="numeric" value={form.purchasePrice} onChange={set('purchasePrice')} error={errors.purchasePrice} />
      </div>
      <TextAreaField label="Notes (optional)" value={form.notes} onChange={set('notes')} maxLength={300} error={errors.notes} />
    </Form>
  )
}

/* ---------- the employee's move ---------- */

export function ReturnDialog({ assignment, onClose }: { assignment: Assignment; onClose: () => void }) {
  const [note, setNote] = useState('')
  const form = useSubmit(
    () => employeeApi.requestReturn(assignment.id, note),
    (a) => `Return requested for ${a.assetTag}`,
    onClose,
  )
  return (
    <Form title={`Return ${assignment.assetName}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Request the return">
      <p className="text-muted">
        {assignment.assetTag}. IT will check it in when you hand it over. You can withdraw the request until then.
      </p>
      <TextAreaField label="Note for IT (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} error={form.fieldErrors.note} />
    </Form>
  )
}
