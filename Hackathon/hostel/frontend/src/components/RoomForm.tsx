import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi, studentApi } from '../api/endpoints'
import type { Room, RoomInput } from '../api/types'
import { nameList, statusLabel } from '../format'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, SelectField, Switch } from './ui'

/** Add a room or edit one. While students live in a room its type and open/closed state are locked, and the form says why. */
export function RoomFormModal({ room, onClose }: { room: Room | null; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const types = useQuery({ queryKey: ['room-types'], queryFn: studentApi.types })
  const [form, setForm] = useState<RoomInput>({
    number: room?.number ?? '',
    floor: room?.floor ?? '',
    type: room?.type ?? '',
    capacity: room?.capacity ?? '',
    active: room?.active ?? true,
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const lived = room ? room.occupants.length > 0 : false

  const save = useMutation({
    mutationFn: () => (room ? adminApi.updateRoom(room.id, form) : adminApi.createRoom(form)),
    onSuccess: (saved) => {
      toast.success(room ? `Saved room ${saved.number}` : `Added room ${saved.number}`)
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
  const set = (key: keyof RoomInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title={room ? `Edit room ${room.number}` : 'New room'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Notice tone="bad">{formError}</Notice>}
        {lived && room && (
          <Notice tone="info">
            {nameList(room.occupants)} {room.occupants.length === 1 ? 'lives' : 'live'} here, so the type and the open or closed setting are locked. Move them or mark
            them as left first.
          </Notice>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Room number" placeholder="A-101" maxLength={20} value={form.number} onChange={set('number')} error={fieldErrors.number} />
          <Field label="Floor" type="number" min={0} max={30} value={form.floor} onChange={set('floor')} error={fieldErrors.floor} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <SelectField label="Type" value={form.type} onChange={set('type')} error={fieldErrors.type} disabled={lived}>
            <option value="">Choose…</option>
            {(types.data ?? []).map((t) => (
              <option key={t} value={t}>
                {statusLabel(t)}
              </option>
            ))}
          </SelectField>
          <Field
            label="Capacity (beds)"
            type="number"
            min={Math.max(1, room?.occupants.length ?? 1)}
            max={12}
            value={form.capacity}
            onChange={set('capacity')}
            error={fieldErrors.capacity}
            hint={lived ? `At least ${room?.occupants.length}` : undefined}
          />
        </div>
        <div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-ink">Open for new students</span>
            <Switch label="Open for new students" checked={form.active ?? true} onChange={(on) => setForm((f) => ({ ...f, active: on }))} disabled={lived} />
          </div>
          {fieldErrors.active && <p className="mt-1 text-sm font-medium text-bad">{fieldErrors.active}</p>}
          <p className="text-sm text-muted">Turn this off while the room is under maintenance.</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {room ? 'Save changes' : 'Add room'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
