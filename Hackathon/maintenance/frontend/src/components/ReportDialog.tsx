import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { requestApi } from '../api/endpoints'
import type { PriorityName } from '../api/types'
import { categoryLabel, plural, priorityLabel, statusLabel, targetText } from '../format'
import { useDebounced } from '../hooks'
import { useRefreshAll } from '../queries'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, SelectField, TextAreaField } from './ui'

const PRIORITY_HELP: Record<PriorityName, string> = {
  LOW: 'Can wait: a cosmetic or minor problem',
  MEDIUM: 'Needs doing, but nobody is affected right now',
  HIGH: 'Affects daily life: no water, a broken lock',
  EMERGENCY: 'Safety risk or many people affected: a stuck lift, a gas smell, flooding',
}

/** Report a problem. If the same kind of problem is already reported in the same place, say so (the report can still be sent). */
export function ReportDialog({ onClose, onReported }: { onClose: () => void; onReported: (id: number) => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const meta = useQuery({ queryKey: ['meta'], queryFn: requestApi.meta, staleTime: Infinity })
  const [form, setForm] = useState({ category: '', priority: 'MEDIUM' as PriorityName, location: '', description: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const place = useDebounced(form.location.trim(), 400)
  const similar = useQuery({
    queryKey: ['similar', form.category, place],
    queryFn: () => requestApi.similar(form.category, place),
    enabled: !!form.category && place.length >= 3,
  })

  const raise = useMutation({
    mutationFn: () => requestApi.raise({ ...form, location: form.location.trim(), description: form.description.trim() }),
    onSuccess: (r) => {
      toast.success(r.similarOpen > 0 ? `${r.number} reported. ${plural(r.similarOpen, 'other report')} already covered this, and the team will link them.` : `${r.number} reported. We will assign someone soon.`)
      refresh()
      onReported(r.id)
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) setFieldErrors(e.fieldErrors)
      else setError(errorMessage(e))
    },
  })

  return (
    <Modal title="Report a problem" onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          setFieldErrors({})
          setError(null)
          raise.mutate()
        }}
        className="space-y-4"
      >
        <SelectField label="What kind of problem?" value={form.category} onChange={set('category')} error={fieldErrors.category}>
          <option value="">Choose…</option>
          {meta.data?.categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </SelectField>
        <Field label="Where is it?" value={form.location} onChange={set('location')} error={fieldErrors.location} hint="Block, flat or area, for example “Block B lift” or “Flat 402 bathroom”" maxLength={100} />

        {similar.data && similar.data.count > 0 && (
          <Notice tone="info">
            {plural(similar.data.count, 'active request')} already cover this in this place:{' '}
            {similar.data.items.map((i) => `${i.number} (${statusLabel(i.status).toLowerCase()})`).join(', ')}. You can still report it: the team will link them, and it helps them see how many people are affected.
          </Notice>
        )}

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">How urgent is it?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(meta.data?.priorities ?? (['LOW', 'MEDIUM', 'HIGH', 'EMERGENCY'] as PriorityName[])).map((p) => (
              <label key={p} className={`flex min-h-12 cursor-pointer items-center gap-2 border px-3 py-2 ${form.priority === p ? 'border-accent bg-accent-soft' : 'border-line'}`}>
                <input type="radio" name="priority" className="size-4 accent-[var(--accent)]" value={p} checked={form.priority === p} onChange={set('priority')} />
                <span className="font-medium">{priorityLabel(p)}</span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-muted">
            {PRIORITY_HELP[form.priority]}.{meta.data ? ` The team aims to resolve it within ${targetText(meta.data.targetHours[form.priority])}.` : ''}
          </p>
          {fieldErrors.priority && <p className="mt-1 text-sm font-medium text-bad">{fieldErrors.priority}</p>}
        </fieldset>

        <TextAreaField label="What is wrong?" value={form.description} onChange={set('description')} error={fieldErrors.description} maxLength={1000} />
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" loading={raise.isPending}>
            Report it
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}
