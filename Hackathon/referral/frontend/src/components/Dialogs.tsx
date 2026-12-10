import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { recruiterApi, referralApi } from '../api/endpoints'
import type { Job, Referral, ReferralInput, ReferralStatus } from '../api/types'
import { jobForm, jobInput, moveLabel, type JobForm } from '../format'
import { useRefreshAll } from '../queries'
import { Confirm, Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, TextAreaField } from './ui'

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

export function ReferDialog({ job, onClose, onSent }: { job: Job; onClose: () => void; onSent: (r: Referral) => void }) {
  const toast = useToast()
  const [form, setForm] = useState<ReferralInput>({ jobId: job.id, candidateName: '', candidateEmail: '', candidatePhone: '', resumeUrl: '', notes: '', candidateConsent: false })
  const [file, setFile] = useState<File | null>(null)
  const set = (key: 'candidateName' | 'candidateEmail' | 'candidatePhone' | 'resumeUrl' | 'notes') => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const submit = useSubmit(
    async () => {
      const made = await referralApi.refer(form)
      if (!file) return made
      // the referral is in; a refused file must not look like a failed referral
      try {
        return await referralApi.upload(made.id, file)
      } catch (e) {
        toast.error(`The resume was not added: ${e instanceof ApiError && e.fieldErrors.file ? e.fieldErrors.file : errorMessage(e)}`)
        return made
      }
    },
    (r) => {
      toast.success(`${r.candidateName} referred as ${r.number}`)
      onSent(r)
    },
    onClose,
  )
  return (
    <Form title={`Refer someone: ${job.title}`} onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action="Send referral">
      <Field label="Candidate’s name" value={form.candidateName} onChange={set('candidateName')} maxLength={100} error={submit.fieldErrors.candidateName} />
      <Field label="Candidate’s email" type="email" value={form.candidateEmail} onChange={set('candidateEmail')} maxLength={150} error={submit.fieldErrors.candidateEmail} />
      <Field label="Phone (optional)" type="tel" value={form.candidatePhone} onChange={set('candidatePhone')} maxLength={20} error={submit.fieldErrors.candidatePhone} />
      <Field label="Resume link (optional)" type="url" value={form.resumeUrl} onChange={set('resumeUrl')} maxLength={300} error={submit.fieldErrors.resumeUrl} />
      <Field label="Resume PDF (optional)" hint="Up to 5 MB" type="file" accept=".pdf,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <TextAreaField label="Why would they be good? (optional)" value={form.notes} onChange={set('notes')} maxLength={500} error={submit.fieldErrors.notes} />
      <div>
        <Confirm checked={form.candidateConsent} onChange={(v) => setForm((f) => ({ ...f, candidateConsent: v }))}>
          The candidate agreed to be referred
        </Confirm>
        {submit.fieldErrors.candidateConsent && <p className="text-sm font-medium text-bad">{submit.fieldErrors.candidateConsent}</p>}
      </div>
    </Form>
  )
}

/** A recruiter's stage move: what the referrer reads, and what only recruiters read. */
export function MoveDialog({ referral, to, onClose }: { referral: Referral; to: ReferralStatus; onClose: () => void }) {
  const toast = useToast()
  const [note, setNote] = useState('')
  const [privateNote, setPrivateNote] = useState('')
  const reject = to === 'REJECTED'
  const form = useSubmit(
    () => recruiterApi.move(referral.id, to, note.trim(), privateNote.trim()),
    (r) => toast.success(`${r.number} is now ${r.status.toLowerCase()}`),
    onClose,
  )
  return (
    <Form title={`${moveLabel(to)}: ${referral.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={moveLabel(to)} danger={reject}>
      <p>
        {referral.candidateName} for {referral.jobTitle}
        {reject && '. A rejection is final.'}
      </p>
      <TextAreaField label={reject ? 'Message to the referrer' : 'Message to the referrer (optional)'} hint={`${referral.referrerName} reads this.`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} error={form.fieldErrors.note} autoFocus />
      <TextAreaField label="Private note (optional)" hint="Only recruiters see this." value={privateNote} onChange={(e) => setPrivateNote(e.target.value)} maxLength={500} error={form.fieldErrors.privateNote} />
    </Form>
  )
}

export function WithdrawDialog({ referral, onClose }: { referral: Referral; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const form = useSubmit(
    () => referralApi.withdraw(referral.id, reason.trim()),
    (r) => toast.success(`${r.number} withdrawn`),
    onClose,
  )
  return (
    <Form title={`Withdraw: ${referral.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Withdraw it" danger>
      <p>
        {referral.candidateName} for {referral.jobTitle}. You can refer them again later.
      </p>
      <TextAreaField label="Why (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} error={form.fieldErrors.reason} autoFocus />
    </Form>
  )
}

export function JobDialog({ job, onClose }: { job: Job | null; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<JobForm>(() => jobForm(job))
  const set = (key: keyof JobForm) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const submit = useSubmit(
    () => (job ? recruiterApi.update(job.id, jobInput(form)) : recruiterApi.create(jobInput(form))),
    (j) => toast.success(job ? `“${j.title}” saved` : `“${j.title}” saved as a draft`),
    onClose,
  )
  return (
    <Form title={job ? 'Edit job' : 'New job'} onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action={job ? 'Save' : 'Save draft'}>
      <Field label="Title" value={form.title} onChange={set('title')} maxLength={120} error={submit.fieldErrors.title} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Department" value={form.department} onChange={set('department')} maxLength={80} error={submit.fieldErrors.department} />
        <Field label="Location" value={form.location} onChange={set('location')} maxLength={80} error={submit.fieldErrors.location} />
      </div>
      <TextAreaField label="Description" value={form.description} onChange={set('description')} maxLength={2000} error={submit.fieldErrors.description} />
      <Field label="Skills" hint="Separate skills with commas" value={form.skills} onChange={set('skills')} error={submit.fieldErrors.skills} />
      <Field label="Openings" hint="The job closes when this many are selected" type="number" min="1" max="100" step="1" value={form.openings} onChange={set('openings')} error={submit.fieldErrors.openings} />
    </Form>
  )
}
