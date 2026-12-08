import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi, eventApi } from '../api/endpoints'
import type { EventInput, EventItem } from '../api/types'
import { plural, toLocalInput } from '../format'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, SelectField, TextAreaField } from './ui'

/** Create or edit an event. Editing one that people have registered for says that moving it will tell them. */
export function EventFormModal({ event, onClose }: { event: EventItem | null; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const categories = useQuery({ queryKey: ['categories'], queryFn: eventApi.categories })
  const [form, setForm] = useState<EventInput>({
    title: event?.title ?? '',
    category: event?.category ?? '',
    venue: event?.venue ?? '',
    description: event?.description ?? '',
    startsAt: event ? toLocalInput(event.startsAt) : '',
    endsAt: event ? toLocalInput(event.endsAt) : '',
    capacity: event?.capacity ?? '',
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const people = event ? event.confirmed + event.waitlisted : 0

  const save = useMutation({
    mutationFn: () => (event ? adminApi.update(event.id, form) : adminApi.create(form)),
    onSuccess: (saved) => {
      toast.success(event ? `Saved ‘${saved.title}’` : `Added the draft ‘${saved.title}’`)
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
  const set = (key: keyof EventInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title={event ? `Edit ‘${event.title}’` : 'New event'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Notice tone="bad">{formError}</Notice>}
        {event && event.status === 'PUBLISHED' && people > 0 && (
          <Notice tone="info">
            {plural(people, 'person', 'people')} registered or waiting. If you move the start, the end or the venue, they will see where and when it used to be.
          </Notice>
        )}
        <Field label="Title" maxLength={120} value={form.title} onChange={set('title')} error={fieldErrors.title} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Category" value={form.category} onChange={set('category')} error={fieldErrors.category}>
            <option value="">Choose…</option>
            {(categories.data ?? []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>
          <Field label="Capacity (seats)" type="number" min={1} max={5000} value={form.capacity} onChange={set('capacity')} error={fieldErrors.capacity} />
        </div>
        <Field label="Venue" maxLength={120} value={form.venue} onChange={set('venue')} error={fieldErrors.venue} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" type="datetime-local" value={form.startsAt} onChange={set('startsAt')} error={fieldErrors.startsAt} />
          <Field label="Ends" type="datetime-local" value={form.endsAt} onChange={set('endsAt')} error={fieldErrors.endsAt} />
        </div>
        <TextAreaField label="Description" maxLength={2000} value={form.description} onChange={set('description')} error={fieldErrors.description} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {event ? 'Save changes' : 'Add draft'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
