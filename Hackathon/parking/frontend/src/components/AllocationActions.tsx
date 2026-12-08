import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi } from '../api/endpoints'
import type { Allocation } from '../api/types'
import { Confirm, Notice, SlotPicker } from './parts'
import { useToast } from './Toast'
import { Button, Modal, TextAreaField } from './ui'

/** Move an employee to another slot in one step. Their old stay is kept in the history with the reason. */
export function MoveModal({ stay, onClose }: { stay: Allocation; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const slots = useQuery({ queryKey: ['admin', 'slots', 'free'], queryFn: () => adminApi.slots() })
  const free = (slots.data ?? []).filter((s) => !s.occupied && s.status !== 'MAINTENANCE' && s.id !== stay.slotId)
  const [slotId, setSlotId] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [okReserved, setOkReserved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chosen = free.find((s) => s.id === slotId)
  const needsReserved = chosen?.status === 'RESERVED'

  const move = useMutation({
    mutationFn: () => adminApi.move(stay.id, slotId as number, okReserved, reason),
    onSuccess: (next) => {
      toast.success(`${next.employeeName} is now in slot ${next.slotCode}`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(err instanceof ApiError ? (err.fieldErrors.slotId ?? err.message) : errorMessage(err))
      queryClient.invalidateQueries() // the slot may have just been taken
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    move.mutate()
  }

  return (
    <Modal title={`Move ${stay.employeeName}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-muted">Now in slot {stay.slotCode} with {stay.vehicleNumber}. They keep a slot the whole time: the old one is freed in the same step.</p>
        {error && <Notice tone="bad">{error}</Notice>}
        {slots.isPending ? <p role="status">Loading slots…</p> : <SlotPicker slots={free} value={slotId} onChange={(id) => { setSlotId(id); setOkReserved(false) }} legend="Move to" />}
        {needsReserved && (
          <>
            <Notice>Slot {chosen?.code} is a reserved bay.</Notice>
            <Confirm checked={okReserved} onChange={setOkReserved}>
              Give a reserved bay
            </Confirm>
          </>
        )}
        <TextAreaField label="Reason (optional)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={move.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={move.isPending} disabled={slotId === null || (needsReserved && !okReserved)}>
            Move
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** The allocation ends and the slot becomes free. The reason is optional and goes into the history. */
export function ReleaseModal({ stay, onClose }: { stay: Allocation; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const release = useMutation({
    mutationFn: () => adminApi.release(stay.id, reason),
    onSuccess: () => {
      toast.success(`Slot ${stay.slotCode} is free again`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  return (
    <Modal title={`Release slot ${stay.slotCode}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          release.mutate()
        }}
        noValidate
        className="space-y-4"
      >
        <p className="text-muted">
          {stay.employeeName} ({stay.vehicleNumber}) gives up slot {stay.slotCode}. It becomes free for the next request, and the stay stays in the history.
        </p>
        {error && <Notice tone="bad">{error}</Notice>}
        <TextAreaField label="Reason (optional)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={release.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={release.isPending}>
            Release
          </Button>
        </div>
      </form>
    </Modal>
  )
}
