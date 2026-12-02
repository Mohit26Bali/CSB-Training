import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { leaveApi } from '../api/endpoints'
import { useToast } from '../components/Toast'
import { Button, Field, Modal, SelectField, TextAreaField } from '../components/ui'
import { balanceYear, plural, requestPreview, yearWindow } from '../format'

export function LeaveFormModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [today] = useState(() => new Date())
  const window = yearWindow(today)
  const [form, setForm] = useState({ leaveType: 'ANNUAL', startDate: '', endDate: '', reason: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  // the balance of the year being asked for, not simply this year's
  const year = form.startDate ? balanceYear(form.startDate, today) : window.current
  const types = useQuery({ queryKey: ['leave', 'types'], queryFn: leaveApi.types, staleTime: Infinity })
  const balance = useQuery({ queryKey: ['leave', 'balance', year], queryFn: () => leaveApi.balance(year as number), enabled: year !== null })
  const preview = requestPreview(form.startDate, form.endDate, balance.data?.find((b) => b.leaveType === form.leaveType), year)

  const submit = useMutation({
    mutationFn: () => leaveApi.submit(form),
    onSuccess: (leave) => {
      toast.success(`Requested ${plural(leave.days, 'day')} of ${leave.leaveTypeLabel.toLowerCase()}`)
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

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    submit.mutate()
  }

  return (
    <Modal title="Request leave" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        <SelectField label="Leave type" value={form.leaveType} onChange={set('leaveType')} error={fieldErrors.leaveType}>
          {(types.data ?? []).map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From" type="date" min={`${window.first}-01-01`} max={`${window.last}-12-31`} value={form.startDate} onChange={set('startDate')} error={fieldErrors.startDate} />
          <Field label="To" type="date" min={form.startDate || undefined} max={`${window.last}-12-31`} value={form.endDate} onChange={set('endDate')} error={fieldErrors.endDate} />
        </div>
        <p
          aria-live="polite"
          className={`border-l-2 p-3 ${preview.short ? 'border-bad bg-bad-soft font-medium text-bad' : 'border-accent bg-accent-soft text-ink'}`}
        >
          {preview.text}
        </p>
        <TextAreaField label="Reason" maxLength={500} placeholder="A short reason for your manager" value={form.reason} onChange={set('reason')} error={fieldErrors.reason} />
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submit.isPending}>
            Back
          </Button>
          <Button type="submit" loading={submit.isPending}>
            Submit request
          </Button>
        </div>
      </form>
    </Modal>
  )
}
