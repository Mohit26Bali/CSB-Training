import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { applicationApi, programApi } from '../../api/endpoints'
import type { Program } from '../../api/types'
import { Notice, ScoreBar } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, SelectField, StatusBadge, TextAreaField } from '../../components/ui'
import { awardsText, criteriaText, deadlineText, formatDay, formatMoney, previewMeetsCriteria, previewScore, statusLabel } from '../../format'
import { useNow } from '../../hooks'

export function ProgramsPage() {
  const now = useNow()
  const [applying, setApplying] = useState<Program | null>(null)
  const programs = useQuery({ queryKey: ['programs'], queryFn: programApi.list })

  if (programs.isPending) return <LoadingState />
  if (programs.isError) return <ErrorState message={errorMessage(programs.error)} onRetry={() => programs.refetch()} />

  const today = new Date(now)
  const open = programs.data.filter((p) => p.open)
  const closed = programs.data.filter((p) => !p.open)

  return (
    <>
      <PageHeader title="Scholarships" subtitle="What you can apply for, what each one asks, and where your own application stands." />

      <section aria-labelledby="open" className="mb-10">
        <h2 id="open" className="mb-2 font-display text-xl font-medium">
          Open for applications
        </h2>
        {open.length === 0 ? (
          <EmptyState title="Nothing is open right now" hint="Check back soon." />
        ) : (
          <ul className="space-y-2">
            {open.map((p) => (
              <Row key={p.id} p={p} today={today} onApply={setApplying} />
            ))}
          </ul>
        )}
      </section>

      {closed.length > 0 && (
        <section aria-labelledby="closed">
          <h2 id="closed" className="mb-2 font-display text-xl font-medium">
            Closed
          </h2>
          <ul className="space-y-2">
            {closed.map((p) => (
              <Row key={p.id} p={p} today={today} onApply={setApplying} />
            ))}
          </ul>
        </section>
      )}

      {applying && <ApplyModal program={applying} onClose={() => setApplying(null)} />}
    </>
  )
}

function Row({ p, today, onApply }: { p: Program; today: Date; onApply: (p: Program) => void }) {
  const noAwards = p.awardsLeft === 0
  return (
    <li className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
      <div className="min-w-0 flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-lg font-semibold">{p.name}</h3>
          {p.myStatus && <StatusBadge status={p.myStatus} label={`You: ${statusLabel(p.myStatus).toLowerCase()}`} />}
        </div>
        <p className="mt-1 font-display text-2xl font-medium">{formatMoney(p.amount)}</p>
        {p.description && <p className="mt-1 max-w-[70ch]">{p.description}</p>}
        <p className="mt-2 text-muted">Asks for a {criteriaText(p)}.</p>
        <p className="mt-1 text-muted">
          Deadline {formatDay(p.deadline)} · <span className="font-medium text-ink">{deadlineText(p.deadline, today)}</span> · {awardsText(p)}
        </p>
        {noAwards && p.open && !p.myStatus && <p className="mt-2 text-sm text-[var(--preparing)]">All awards have been given, but you can still apply: the committee decides.</p>}
      </div>
      <div className="flex flex-col items-end gap-2">
        {p.myStatus && p.myStatus !== 'WITHDRAWN' ? (
          <Link to="/applications" className="btn btn-secondary btn-compact">
            See my application<span className="sr-only"> for {p.name}</span>
          </Link>
        ) : p.open ? (
          <Button compact onClick={() => onApply(p)}>
            {p.myStatus === 'WITHDRAWN' ? 'Apply again' : 'Apply'}
            <span className="sr-only"> for {p.name}</span>
          </Button>
        ) : (
          <span className="text-muted">Not accepting applications</span>
        )}
      </div>
    </li>
  )
}

function ApplyModal({ program, onClose }: { program: Program; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ gpa: '', annualFamilyIncome: '', course: '', yearOfStudy: '', statement: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const apply = useMutation({
    mutationFn: () =>
      applicationApi.apply({
        programId: program.id,
        gpa: form.gpa === '' ? null : Number(form.gpa),
        annualFamilyIncome: form.annualFamilyIncome === '' ? null : Number(form.annualFamilyIncome),
        course: form.course,
        yearOfStudy: form.yearOfStudy === '' ? null : Number(form.yearOfStudy),
        statement: form.statement,
      }),
    onSuccess: () => {
      toast.success(`Application sent for ${program.name}`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors)
        setFormError(null)
      } else {
        setFieldErrors({})
        setFormError(errorMessage(err))
      }
      queryClient.invalidateQueries() // e.g. the scholarship closed or you already applied: refresh what is shown
    },
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const gpa = Number(form.gpa)
  const income = Number(form.annualFamilyIncome)
  const ready = form.gpa !== '' && form.annualFamilyIncome !== '' && gpa >= 0 && gpa <= 10 && income >= 0
  const meets = ready && previewMeetsCriteria(gpa, income, program)

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    apply.mutate()
  }

  return (
    <Modal title={`Apply: ${program.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-muted">
          Award {formatMoney(program.amount)}. It asks for a {criteriaText(program)}.
        </p>
        {formError && <Notice tone="bad">{formError}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="CGPA (out of 10)" type="number" inputMode="decimal" min="0" max="10" step="0.01" value={form.gpa} onChange={set('gpa')} error={fieldErrors.gpa} />
          <Field label="Annual family income (₹)" type="number" inputMode="decimal" min="0" step="1000" value={form.annualFamilyIncome} onChange={set('annualFamilyIncome')} error={fieldErrors.annualFamilyIncome} />
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
          <Field label="Course of study" maxLength={100} placeholder="B.Tech Computer Science" value={form.course} onChange={set('course')} error={fieldErrors.course} />
          <SelectField label="Year" value={form.yearOfStudy} onChange={set('yearOfStudy')} error={fieldErrors.yearOfStudy}>
            <option value="">Select</option>
            {[1, 2, 3, 4, 5, 6].map((y) => (
              <option key={y} value={y}>
                Year {y}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="min-h-12 border border-line p-3" aria-live="polite">
          {ready ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-display text-2xl font-medium">Score {previewScore(gpa, income, program.maxFamilyIncome)}</span>
              <ScoreBar score={previewScore(gpa, income, program.maxFamilyIncome)} />
              <span className={meets ? 'text-[var(--ready)]' : 'text-[var(--preparing)]'}>{meets ? 'Meets the criteria' : 'Does not meet the criteria. You can still apply; the committee decides.'}</span>
            </div>
          ) : (
            <span className="text-muted">Enter your CGPA and family income to preview your score.</span>
          )}
        </div>
        <TextAreaField
          label="Why are you applying?"
          maxLength={1000}
          rows={4}
          placeholder="Tell the committee about your goals and why this support matters to you."
          value={form.statement}
          onChange={set('statement')}
          error={fieldErrors.statement}
          hint={`${form.statement.length}/1000`}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={apply.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={apply.isPending}>
            Submit application
          </Button>
        </div>
      </form>
    </Modal>
  )
}
