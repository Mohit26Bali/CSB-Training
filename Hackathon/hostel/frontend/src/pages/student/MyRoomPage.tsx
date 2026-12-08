import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { studentApi } from '../../api/endpoints'
import type { RoomRequest } from '../../api/types'
import { Notice } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, SelectField, StatusBadge, TextAreaField } from '../../components/ui'
import { formatDate, formatDay, statusLabel, waited } from '../../format'
import { useNow } from '../../hooks'

export function MyRoomPage() {
  const now = useNow()
  const [asking, setAsking] = useState(false)
  const [cancelling, setCancelling] = useState<RoomRequest | null>(null)

  const allocation = useQuery({ queryKey: ['allocation'], queryFn: studentApi.allocation })
  const requests = useQuery({ queryKey: ['requests', 'mine'], queryFn: studentApi.myRequests })

  if (allocation.isPending || requests.isPending) return <LoadingState />
  if (allocation.isError) return <ErrorState message={errorMessage(allocation.error)} onRetry={() => allocation.refetch()} />
  if (requests.isError) return <ErrorState message={errorMessage(requests.error)} onRetry={() => requests.refetch()} />

  const room = allocation.data
  const pending = requests.data.find((r) => r.status === 'PENDING')

  return (
    <>
      <PageHeader title="My room" subtitle="Where you live now, and every request you have made." />

      {room ? (
        <section aria-labelledby="home" className="card mb-8 p-6">
          <p className="text-sm font-medium text-muted">You live in</p>
          <h2 id="home" className="mt-1 font-display text-4xl font-medium">
            Room {room.roomNumber}
          </h2>
          <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted">Type</dt>
              <dd className="font-medium">
                {statusLabel(room.roomType)}, floor {room.floor}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Since</dt>
              <dd className="font-medium">{formatDay(room.allocatedAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Allocated by</dt>
              <dd className="font-medium">{room.allocatedBy}</dd>
            </div>
          </dl>
          {room.movedFrom && <p className="mt-4 text-muted">The warden moved you here from room {room.movedFrom}.</p>}
        </section>
      ) : pending ? (
        <section aria-labelledby="waiting" className="card mb-8 border-l-4 border-l-[var(--preparing)] p-6">
          <h2 id="waiting" className="font-display text-2xl font-medium">
            Your request is waiting
          </h2>
          <p className="mt-2">
            You are number {pending.queuePosition} on the waiting list. It has waited {waited(pending.createdAt, now)}. The warden picks the room.
          </p>
        </section>
      ) : (
        <section aria-labelledby="none" className="card mb-8 p-6">
          <h2 id="none" className="font-display text-2xl font-medium">
            You do not have a room yet
          </h2>
          <p className="mt-2 text-muted">Send a request and the warden will allocate one when a bed is free.</p>
          <div className="mt-4">
            <Button onClick={() => setAsking(true)}>Request a room</Button>
          </div>
        </section>
      )}

      <h2 className="mb-3 font-display text-2xl font-medium">My requests</h2>
      {requests.data.length === 0 ? (
        <EmptyState title="No requests yet" />
      ) : (
        <ul className="space-y-2">
          {requests.data.map((r) => (
            <li key={r.id} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StatusBadge status={r.status} />
                  <span className="text-muted">
                    {r.preferredType ? `Asked for a ${statusLabel(r.preferredType).toLowerCase()} room` : 'No preferred type'} · sent {formatDate(r.createdAt)}
                  </span>
                </div>
                {r.note && <p className="mt-2">“{r.note}”</p>}
                {r.status === 'APPROVED' && r.roomNumber && (
                  <p className="mt-2 text-[var(--ready)]">
                    Allocated room {r.roomNumber}
                    {r.typeDiffers && r.roomType ? ` (a ${statusLabel(r.roomType).toLowerCase()} room, not the type you asked for)` : ''}
                  </p>
                )}
                {r.status === 'REJECTED' && r.decisionReason && <p className="mt-2 text-bad">Reason: {r.decisionReason}</p>}
                {r.status === 'CANCELLED' && r.decisionReason && <p className="mt-2 text-muted">Your reason: {r.decisionReason}</p>}
                {r.status === 'PENDING' && <p className="mt-2 font-medium">Number {r.queuePosition} on the waiting list</p>}
              </div>
              {r.status === 'PENDING' && (
                <Button variant="secondary" compact onClick={() => setCancelling(r)}>
                  Cancel request
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {asking && <AskModal onClose={() => setAsking(false)} />}
      {cancelling && <CancelModal request={cancelling} onClose={() => setCancelling(null)} />}
    </>
  )
}

function CancelModal({ request, onClose }: { request: RoomRequest; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const cancel = useMutation({
    mutationFn: () => studentApi.cancel(request.id, reason),
    onSuccess: () => {
      toast.success('Your request is cancelled')
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })
  return (
    <Modal title="Cancel this request?" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          cancel.mutate()
        }}
        noValidate
        className="space-y-4"
      >
        <p className="text-muted">You lose your place on the waiting list (number {request.queuePosition}).</p>
        {error && <Notice tone="bad">{error}</Notice>}
        <TextAreaField label="Why? (optional)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            Keep my request
          </Button>
          <Button type="submit" variant="danger" loading={cancel.isPending}>
            Cancel request
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function AskModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const types = useQuery({ queryKey: ['room-types'], queryFn: studentApi.types })
  const [preferred, setPreferred] = useState('')
  const [note, setNote] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const ask = useMutation({
    mutationFn: () => studentApi.ask(preferred, note),
    onSuccess: (r) => {
      toast.success(`Request sent. You are number ${r.queuePosition} on the waiting list`)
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
      queryClient.invalidateQueries()
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    ask.mutate()
  }

  return (
    <Modal title="Request a room" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Notice tone="bad">{formError}</Notice>}
        <SelectField label="Preferred room type (optional)" value={preferred} onChange={(e) => setPreferred(e.target.value)} error={fieldErrors.type}>
          <option value="">No preference</option>
          {(types.data ?? []).map((t) => (
            <option key={t} value={t}>
              {statusLabel(t)}
            </option>
          ))}
        </SelectField>
        <TextAreaField label="Anything the warden should know? (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} error={fieldErrors.note} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={ask.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={ask.isPending}>
            Send request
          </Button>
        </div>
      </form>
    </Modal>
  )
}
