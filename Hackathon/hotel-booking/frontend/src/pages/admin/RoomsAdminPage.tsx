import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { adminApi, guestApi } from '../../api/endpoints'
import type { Room, RoomInput } from '../../api/types'
import { RoomPhoto } from '../../components/RoomPhoto'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, Segmented, SelectField, StatusBadge, Switch, TextAreaField } from '../../components/ui'
import { formatMoney, plural, statusLabel } from '../../format'

export function RoomsAdminPage() {
  const [type, setType] = useState('')
  const [editing, setEditing] = useState<Room | 'new' | null>(null)
  const types = useQuery({ queryKey: ['room-types'], queryFn: guestApi.types })
  const rooms = useQuery({ queryKey: ['admin', 'rooms', type], queryFn: () => adminApi.rooms(type), placeholderData: (previous) => previous })

  return (
    <>
      <PageHeader title="Rooms" subtitle="The rooms, their prices and whether they are open for booking." actions={<Button onClick={() => setEditing('new')}>New room</Button>} />
      <Segmented
        label="Filter by room type"
        value={type}
        options={[{ value: '', label: 'All' }, ...(types.data ?? []).map((t) => ({ value: t, label: statusLabel(t) }))]}
        onChange={setType}
        className="mb-4 flex-wrap"
      />
      {rooms.isPending ? (
        <LoadingState />
      ) : rooms.isError ? (
        <ErrorState message={errorMessage(rooms.error)} onRetry={() => rooms.refetch()} />
      ) : rooms.data.length === 0 ? (
        <EmptyState title="No rooms here" />
      ) : (
        <ul className="card divide-y divide-line">
          {rooms.data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-4 p-3">
              <RoomPhoto type={r.type} id={r.id} className="hidden h-16 w-24 shrink-0 sm:block" />
              <div className="min-w-0 flex-1 basis-52">
                <h2 className="flex flex-wrap items-center gap-3 font-semibold">
                  Room {r.number} <StatusBadge status={r.active ? 'OPEN' : 'CLOSED'} label={r.active ? 'Open for booking' : 'Closed'} />
                </h2>
                <p className="text-muted">
                  {statusLabel(r.type)}, floor {r.floor}, up to {plural(r.capacity, 'guest')}
                </p>
              </div>
              <p className="font-semibold">{formatMoney(r.pricePerNight)} a night</p>
              <Button compact variant="secondary" onClick={() => setEditing(r)} aria-label={`Edit room ${r.number}`}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editing && <RoomFormModal room={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function RoomFormModal({ room, onClose }: { room: Room | null; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const types = useQuery({ queryKey: ['room-types'], queryFn: guestApi.types })
  const [form, setForm] = useState<RoomInput>({
    number: room?.number ?? '',
    type: room?.type ?? '',
    floor: room?.floor ?? '',
    pricePerNight: room?.pricePerNight ?? '',
    capacity: room?.capacity ?? '',
    description: room?.description ?? '',
    amenities: room?.amenities.join(', ') ?? '',
    active: room?.active ?? true,
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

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
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Number" maxLength={10} value={form.number} onChange={set('number')} error={fieldErrors.number} />
          <SelectField label="Type" value={form.type} onChange={set('type')} error={fieldErrors.type}>
            <option value="">Choose…</option>
            {(types.data ?? []).map((t) => (
              <option key={t} value={t}>
                {statusLabel(t)}
              </option>
            ))}
          </SelectField>
          <Field label="Floor" type="number" min={0} value={form.floor} onChange={set('floor')} error={fieldErrors.floor} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price per night (₹)" type="number" min={100} value={form.pricePerNight} onChange={set('pricePerNight')} error={fieldErrors.pricePerNight} hint="Bookings already made keep their price" />
          <Field label="Sleeps up to" type="number" min={1} max={10} value={form.capacity} onChange={set('capacity')} error={fieldErrors.capacity} hint="Cannot go below a coming stay" />
        </div>
        <TextAreaField label="Description" rows={2} maxLength={500} value={form.description} onChange={set('description')} error={fieldErrors.description} />
        <Field label="Amenities" placeholder="Wi-Fi, Air conditioning, Minibar" value={form.amenities} onChange={set('amenities')} error={fieldErrors.amenities} hint="Separate with commas" />
        <div className="flex items-center gap-2">
          <Switch checked={form.active} onChange={(active) => setForm((f) => ({ ...f, active }))} label="Open for booking" />
          <span aria-hidden="true">Open for booking (switch off while it is closed for renovation)</span>
        </div>
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Back
          </Button>
          <Button type="submit" loading={save.isPending}>
            {room ? 'Save changes' : 'Add room'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
