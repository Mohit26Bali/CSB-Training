import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi } from '../api/endpoints'
import type { Allocation } from '../api/types'
import { Notice, RoomPicker } from './parts'
import { useToast } from './Toast'
import { Button, Modal, TextAreaField } from './ui'

/** Move a resident to another room in one step. Their old stay is kept in the history with the reason. */
export function MoveModal({ stay, onClose }: { stay: Allocation; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const rooms = useQuery({ queryKey: ['admin', 'rooms', 'open'], queryFn: () => adminApi.rooms({ open: true }) })
  const free = (rooms.data ?? []).filter((r) => r.bedsLeft > 0 && r.id !== stay.roomId)
  const [roomId, setRoomId] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const move = useMutation({
    mutationFn: () => adminApi.move(stay.id, roomId as number, reason),
    onSuccess: (next) => {
      toast.success(`${next.studentName} is now in room ${next.roomNumber}`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(err instanceof ApiError ? (err.fieldErrors.roomId ?? err.message) : errorMessage(err))
      queryClient.invalidateQueries() // the room may have just been filled
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    move.mutate()
  }

  return (
    <Modal title={`Move ${stay.studentName}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-muted">Now in room {stay.roomNumber}. They keep a bed the whole time: the old one is freed in the same step.</p>
        {error && <Notice tone="bad">{error}</Notice>}
        <RoomPicker rooms={free} value={roomId} onChange={setRoomId} legend="Move to" />
        <TextAreaField label="Reason (optional)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={move.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={move.isPending} disabled={roomId === null}>
            Move
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** The student leaves and the bed becomes free. The reason is optional and goes into the history. */
export function LeaveModal({ stay, onClose }: { stay: Allocation; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const leave = useMutation({
    mutationFn: () => adminApi.vacate(stay.id, reason),
    onSuccess: () => {
      toast.success(`${stay.studentName} has left room ${stay.roomNumber}`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  return (
    <Modal title={`Mark ${stay.studentName} as left`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          leave.mutate()
        }}
        noValidate
        className="space-y-4"
      >
        <p className="text-muted">The bed in room {stay.roomNumber} becomes free for the next request. The stay stays in the history.</p>
        {error && <Notice tone="bad">{error}</Notice>}
        <TextAreaField label="Reason (optional)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={leave.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={leave.isPending}>
            Mark as left
          </Button>
        </div>
      </form>
    </Modal>
  )
}
