import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi, enrollmentApi } from '../api/endpoints'
import type { Course, CourseInput, Enrollment } from '../api/types'
import { adminActions, formatDateTime, statusLabel, todayIso, type RosterAction } from '../format'
import { useRefreshAll } from '../queries'
import { Confirm, Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, LoadingState, Modal, StatusBadge, TextAreaField } from './ui'

/** Runs one change, shows field errors under the fields and anything else as a message, then refreshes. */
function useSubmit<T>(run: () => Promise<T>, done: (result: T) => void) {
  const refresh = useRefreshAll()
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      refresh()
      done(result)
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) setFieldErrors(e.fieldErrors)
      else setError(errorMessage(e))
    },
  })
  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    setFieldErrors({})
    setError(null)
    mutation.mutate()
  }
  return { submit, fieldErrors, error, busy: mutation.isPending }
}

function Buttons({ action, busy, danger, onClose }: { action: string; busy: boolean; danger?: boolean; onClose: () => void }) {
  return (
    <div className="flex flex-wrap gap-3 pt-1">
      <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>
        {action}
      </Button>
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
    </div>
  )
}

export function ConfirmDialog({ title, action, danger, run, done, onClose, children }: {
  title: string
  action: string
  danger?: boolean
  run: () => Promise<unknown>
  done: string
  onClose: () => void
  children: ReactNode
}) {
  const toast = useToast()
  const form = useSubmit(run, () => {
    toast.success(done)
    onClose()
  })
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <p>{children}</p>
        {form.error && <Notice tone="bad">{form.error}</Notice>}
        <Buttons action={action} busy={form.busy} danger={danger} onClose={onClose} />
      </form>
    </Modal>
  )
}

/** Rejecting, removing and bulk rejecting all need a reason the employee can read. */
export function ReasonDialog({ title, intro, action, run, done, onClose }: {
  title: string
  intro: string
  action: string
  run: (reason: string) => Promise<unknown>
  done: string
  onClose: () => void
}) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const form = useSubmit(
    () => run(reason.trim()),
    () => {
      toast.success(done)
      onClose()
    },
  )
  return (
    <Modal title={title} onClose={onClose}>
      <form noValidate onSubmit={form.submit} className="space-y-4">
        <p className="text-muted">{intro}</p>
        <TextAreaField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} error={form.fieldErrors.reason} autoFocus />
        {form.error && <Notice tone="bad">{form.error}</Notice>}
        <Buttons action={action} busy={form.busy} danger onClose={onClose} />
      </form>
    </Modal>
  )
}

export function HistoryDialog({ enrollment, admin, onClose }: { enrollment: Enrollment; admin: boolean; onClose: () => void }) {
  const history = useQuery({
    queryKey: ['history', enrollment.id],
    queryFn: () => (admin ? adminApi.history(enrollment.id) : enrollmentApi.history(enrollment.id)),
  })
  return (
    <Modal title={`History: ${enrollment.courseTitle}`} onClose={onClose} dismissOnBackdrop>
      {history.isLoading && <LoadingState label="Loading the history…" />}
      {history.isError && <Notice tone="bad">{errorMessage(history.error)}</Notice>}
      <ol className="divide-y divide-line">
        {history.data?.map((h, i) => (
          <li key={i} className="py-3">
            <p className="font-semibold">{statusLabel(h.status)}</p>
            <p className="text-sm text-muted">
              {formatDateTime(h.at)} · {h.actor}
            </p>
            {h.note && <p className="text-sm">{h.note}</p>}
          </li>
        ))}
      </ol>
      <Button variant="secondary" className="mt-3" onClick={onClose}>
        Close
      </Button>
    </Modal>
  )
}

export function CourseForm({ course, onClose }: { course: Course | null; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({
    title: course?.title ?? '',
    description: course?.description ?? '',
    category: course?.category ?? '',
    imageUrl: course?.imageUrl ?? '',
    capacity: String(course?.capacity ?? 10),
    startDate: course?.startDate ?? '',
    enrollmentDeadline: course?.enrollmentDeadline ?? '',
  })
  const [active, setActive] = useState(course?.active ?? true)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const input = (): CourseInput => ({
    ...form,
    capacity: Number(form.capacity),
    startDate: form.startDate || null,
    enrollmentDeadline: form.enrollmentDeadline || null,
    active,
  })
  const save = useSubmit(
    () => (course ? adminApi.updateCourse(course.id, input()) : adminApi.createCourse(input())),
    (saved) => {
      toast.success(`${course ? 'Saved' : 'Created'} “${saved.title}”`)
      onClose()
    },
  )
  const errors = save.fieldErrors
  return (
    <Modal title={course ? `Edit ${course.title}` : 'New course'} onClose={onClose}>
      <form noValidate onSubmit={save.submit} className="space-y-4">
        <Field label="Title" value={form.title} onChange={set('title')} maxLength={100} error={errors.title} autoFocus />
        <TextAreaField label="Description (optional)" value={form.description} onChange={set('description')} maxLength={255} error={errors.description} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" value={form.category} onChange={set('category')} maxLength={50} error={errors.category} />
          <Field label="Seats" type="number" min="1" inputMode="numeric" value={form.capacity} onChange={set('capacity')} error={errors.capacity} />
          <Field label="Start date (optional)" type="date" value={form.startDate} onChange={set('startDate')} error={errors.startDate} />
          <Field label="Last day to ask (optional)" type="date" value={form.enrollmentDeadline} onChange={set('enrollmentDeadline')} error={errors.enrollmentDeadline} />
        </div>
        <Field label="Picture (optional)" hint="A site path like /course-images/x.jpg or an http(s) address" value={form.imageUrl} onChange={set('imageUrl')} maxLength={500} error={errors.imageUrl} />
        <Confirm checked={active} onChange={setActive}>
          Open to employees
        </Confirm>
        {course?.active && !active && <Notice>Closing it cancels every request still waiting.</Notice>}
        {save.error && <Notice tone="bad">{save.error}</Notice>}
        <Buttons action={course ? 'Save changes' : 'Create course'} busy={save.busy} onClose={onClose} />
      </form>
    </Modal>
  )
}

const ACTION_TEXT: Record<RosterAction, string> = { approve: 'Approve', reject: 'Reject', remove: 'Remove', completed: 'Completed', absent: 'Absent' }

type Asking = { kind: 'reject' | 'remove'; enrollment: Enrollment } | null

/** The buttons for one request, wherever it is listed. */
export function RequestActions({ enrollment, onAsk }: { enrollment: Enrollment; onAsk: (a: NonNullable<Asking>) => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const act = useMutation({
    mutationFn: (kind: 'approve' | 'completed' | 'absent') =>
      kind === 'approve' ? adminApi.approve(enrollment.id) : adminApi.completion(enrollment.id, kind === 'completed'),
    onSuccess: (r) => {
      toast.success(`${r.employeeName}: ${statusLabel(r.status).toLowerCase()}`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const actions = adminActions(enrollment.status, enrollment.courseStartDate, todayIso())
  if (actions.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((a) => (
        <Button
          key={a}
          compact
          variant={a === 'approve' || a === 'completed' ? 'primary' : 'secondary'}
          loading={act.isPending && act.variables === a}
          onClick={() => (a === 'reject' || a === 'remove' ? onAsk({ kind: a, enrollment }) : act.mutate(a))}
          aria-label={`${ACTION_TEXT[a]}: ${enrollment.employeeName}, ${enrollment.courseTitle}`}
        >
          {ACTION_TEXT[a]}
        </Button>
      ))}
    </div>
  )
}

export function RequestReason({ asking, onClose }: { asking: NonNullable<Asking>; onClose: () => void }) {
  const { kind, enrollment: e } = asking
  const reject = kind === 'reject'
  return (
    <ReasonDialog
      title={`${reject ? 'Reject' : 'Remove'}: ${e.employeeName}`}
      intro={`${e.courseTitle}. ${e.employeeName} will read your reason and may ask again.`}
      action={reject ? 'Reject the request' : 'Remove from the course'}
      run={(reason) => (reject ? adminApi.reject(e.id, reason) : adminApi.remove(e.id, reason))}
      done={reject ? 'Request rejected' : 'Removed from the course'}
      onClose={onClose}
    />
  )
}

/** Everyone with a seat or waiting for one, and adding someone directly. A dialog for a reason replaces this one while it is open. */
export function RosterDrawer({ course, onClose }: { course: Course; onClose: () => void }) {
  const toast = useToast()
  const [asking, setAsking] = useState<Asking>(null)
  const [username, setUsername] = useState('')
  const roster = useQuery({ queryKey: ['roster', course.id], queryFn: () => adminApi.roster(course.id) })
  const add = useSubmit(
    () => adminApi.enroll(course.id, username.trim()),
    (r) => {
      toast.success(`${r.employeeName} has a seat`)
      setUsername('')
    },
  )
  if (asking) return <RequestReason asking={asking} onClose={() => setAsking(null)} />
  return (
    <Modal variant="drawer" title={`Roster: ${course.title}`} onClose={onClose} dismissOnBackdrop>
      <div className="space-y-5">
        <form noValidate onSubmit={add.submit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <Field label="Enroll someone directly (username)" value={username} onChange={(e) => setUsername(e.target.value)} error={add.fieldErrors.username} />
          </div>
          <Button type="submit" loading={add.busy} disabled={!username.trim()}>
            Give a seat
          </Button>
        </form>
        {add.error && <Notice tone="bad">{add.error}</Notice>}
        {roster.isLoading && <LoadingState label="Loading the roster…" />}
        {roster.data?.length === 0 && <p className="text-muted">Nobody has asked yet.</p>}
        <ul className="divide-y divide-line">
          {roster.data?.map((e) => (
            <li key={e.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{e.employeeName}</p>
                <StatusBadge status={e.status} label={e.status === 'WAITLISTED' ? `Waiting list, ${e.waitlistPosition}` : undefined} />
              </div>
              <RequestActions enrollment={e} onAsk={setAsking} />
            </li>
          ))}
        </ul>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  )
}
