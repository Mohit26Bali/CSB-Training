import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi } from '../api/endpoints'
import type { Program, ProgramInput } from '../api/types'
import { plural } from '../format'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, Switch, TextAreaField } from './ui'

/** Create or edit a scholarship. Once students have applied, the minimum CGPA and the income ceiling are locked, and the form says why. */
export function ProgramFormModal({ program, onClose }: { program: Program | null; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<ProgramInput>({
    name: program?.name ?? '',
    description: program?.description ?? '',
    amount: program?.amount ?? '',
    deadline: program?.deadline ?? '',
    minGpa: program?.minGpa ?? '',
    maxFamilyIncome: program?.maxFamilyIncome ?? '',
    active: program?.active ?? true,
    awards: program?.awards ?? '',
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const locked = program?.criteriaLocked ?? false

  const save = useMutation({
    mutationFn: () => (program ? adminApi.updateProgram(program.id, form) : adminApi.createProgram(form)),
    onSuccess: (saved) => {
      toast.success(program ? `Saved ‘${saved.name}’` : `Added ‘${saved.name}’`)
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
    },
  })
  const set = (key: keyof ProgramInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title={program ? `Edit ‘${program.name}’` : 'New scholarship'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Notice tone="bad">{formError}</Notice>}
        {locked && program && (
          <Notice tone="info">
            {plural(program.applicationCount, 'application')} {program.applicationCount === 1 ? 'was' : 'were'} scored under the current criteria, so the minimum CGPA and the income
            ceiling are locked. You can still change the amount, the deadline, the number of awards and whether it is open.
          </Notice>
        )}
        <Field label="Name" maxLength={120} value={form.name} onChange={set('name')} error={fieldErrors.name} />
        <TextAreaField label="Description (optional)" maxLength={500} value={form.description} onChange={set('description')} error={fieldErrors.description} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Award amount (₹)" type="number" min={1} step="1000" value={form.amount} onChange={set('amount')} error={fieldErrors.amount} />
          <Field label="Deadline" type="date" value={form.deadline} onChange={set('deadline')} error={fieldErrors.deadline} hint="The deadline day itself is still open." />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Minimum CGPA" type="number" min={0} max={10} step="0.01" value={form.minGpa} onChange={set('minGpa')} error={fieldErrors.minGpa} disabled={locked} />
          <Field
            label="Income ceiling (₹ a year)"
            type="number"
            min={1}
            step="1000"
            value={form.maxFamilyIncome}
            onChange={set('maxFamilyIncome')}
            error={fieldErrors.maxFamilyIncome}
            disabled={locked}
          />
        </div>
        <Field
          label="Number of awards (optional)"
          type="number"
          min={1}
          value={form.awards}
          onChange={set('awards')}
          error={fieldErrors.awards}
          hint={program && program.approvedCount > 0 ? `${plural(program.approvedCount, 'award')} given so far. Leave empty for no limit.` : 'Leave empty for no limit.'}
        />
        <div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-ink">Open for applications</span>
            <Switch label="Open for applications" checked={form.active} onChange={(on) => setForm((f) => ({ ...f, active: on }))} />
          </div>
          <p className="text-sm text-muted">Turn this off to hide the scholarship from students.</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {program ? 'Save changes' : 'Add scholarship'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
