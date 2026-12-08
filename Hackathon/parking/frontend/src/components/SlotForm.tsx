import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi } from '../api/endpoints'
import type { Slot, SlotInput } from '../api/types'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, SelectField } from './ui'

/** Add a slot or edit one. While an employee is parked in a slot its code, floor and status are locked, and the form says why. */
export function SlotFormModal({ slot, onClose }: { slot: Slot | null; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<SlotInput>({ code: slot?.code ?? '', floor: slot?.floor ?? '', status: slot?.status ?? 'AVAILABLE' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const held = slot?.occupied ?? false

  const save = useMutation({
    mutationFn: () => (slot ? adminApi.updateSlot(slot.id, form) : adminApi.createSlot(form)),
    onSuccess: (saved) => {
      toast.success(slot ? `Saved slot ${saved.code}` : `Added slot ${saved.code}`)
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
  const set = (key: keyof SlotInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title={slot ? `Edit slot ${slot.code}` : 'New slot'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Notice tone="bad">{formError}</Notice>}
        {held && slot && (
          <Notice tone="info">
            {slot.occupantName} ({slot.occupantVehicle}) is parked here, so the code, floor and status are locked. Release or move them first.
          </Notice>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Slot code" placeholder="F1-07" maxLength={20} value={form.code} onChange={set('code')} error={fieldErrors.code} disabled={held} />
          <Field label="Floor (0 is the ground floor)" type="number" min={0} max={9} value={form.floor} onChange={set('floor')} error={fieldErrors.floor} disabled={held} />
        </div>
        {slot && (
          <SelectField label="Status" value={form.status} onChange={set('status')} error={fieldErrors.status} disabled={held}>
            <option value="AVAILABLE">Available</option>
            <option value="RESERVED">Reserved (for someone in particular)</option>
            <option value="MAINTENANCE">Closed for maintenance</option>
          </SelectField>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {slot ? 'Save changes' : 'Add slot'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
