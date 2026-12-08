import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { employeeApi } from '../../api/endpoints'
import type { ParkingRequest } from '../../api/types'
import { Notice } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, SelectField, StatusBadge, TextAreaField } from '../../components/ui'
import { floorName, formatDate, formatDay, waited } from '../../format'
import { useNow } from '../../hooks'

export function MyParkingPage() {
  const now = useNow()
  const [asking, setAsking] = useState(false)
  const [cancelling, setCancelling] = useState<ParkingRequest | null>(null)

  const allocation = useQuery({ queryKey: ['allocation'], queryFn: employeeApi.allocation })
  const requests = useQuery({ queryKey: ['requests', 'mine'], queryFn: employeeApi.myRequests })
  const history = useQuery({ queryKey: ['allocations', 'mine'], queryFn: employeeApi.history })

  if (allocation.isPending || requests.isPending || history.isPending) return <LoadingState />
  if (allocation.isError) return <ErrorState message={errorMessage(allocation.error)} onRetry={() => allocation.refetch()} />
  if (requests.isError) return <ErrorState message={errorMessage(requests.error)} onRetry={() => requests.refetch()} />
  if (history.isError) return <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} />

  const slot = allocation.data
  const pending = requests.data.find((r) => r.status === 'PENDING')
  const past = history.data.filter((a) => !a.active)

  return (
    <>
      <PageHeader title="My parking" subtitle="Your slot now, your requests, and the slots you have had before." />

      {slot ? (
        <section aria-labelledby="home" className="card mb-8 p-6">
          <p className="text-sm font-medium text-muted">You are parked in</p>
          <h2 id="home" className="mt-1 font-display text-4xl font-medium">
            Slot {slot.slotCode}
          </h2>
          <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted">Where</dt>
              <dd className="font-medium">{floorName(slot.floor)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Vehicle</dt>
              <dd className="font-medium">{slot.vehicleNumber}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Since</dt>
              <dd className="font-medium">{formatDay(slot.allocatedAt)}</dd>
            </div>
          </dl>
          {slot.slotStatus === 'RESERVED' && <p className="mt-4 text-muted">This is a reserved bay.</p>}
          {slot.movedFrom && <p className="mt-2 text-muted">The parking desk moved you here from slot {slot.movedFrom}.</p>}
        </section>
      ) : pending ? (
        <section aria-labelledby="waiting" className="card mb-8 border-l-4 border-l-[var(--preparing)] p-6">
          <h2 id="waiting" className="font-display text-2xl font-medium">
            Your request is waiting
          </h2>
          <p className="mt-2">
            You are number {pending.queuePosition} in the queue for {pending.vehicleNumber}. It has waited {waited(pending.createdAt, now)}. The parking desk picks the slot.
          </p>
        </section>
      ) : (
        <section aria-labelledby="none" className="card mb-8 p-6">
          <h2 id="none" className="font-display text-2xl font-medium">
            You do not have a slot yet
          </h2>
          <p className="mt-2 text-muted">Send a request with your vehicle number and the parking desk will allocate one when a slot is free.</p>
          <div className="mt-4">
            <Button onClick={() => setAsking(true)}>Request a slot</Button>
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
                    Vehicle {r.vehicleNumber} · {r.preferredFloor === null ? 'no preferred floor' : `prefers ${floorName(r.preferredFloor).toLowerCase()}`} · sent {formatDate(r.createdAt)}
                  </span>
                </div>
                {r.note && <p className="mt-2">“{r.note}”</p>}
                {r.status === 'APPROVED' && r.slotCode && (
                  <p className="mt-2 text-[var(--ready)]">
                    Allocated slot {r.slotCode}
                    {r.floorDiffers && r.slotFloor !== null ? ` (on ${floorName(r.slotFloor).toLowerCase()}, not the floor you asked for)` : ''}
                    {r.slotReserved ? ' (a reserved bay)' : ''}
                  </p>
                )}
                {r.status === 'REJECTED' && r.decisionReason && <p className="mt-2 text-bad">Reason: {r.decisionReason}</p>}
                {r.status === 'CANCELLED' && r.decisionReason && <p className="mt-2 text-muted">Your reason: {r.decisionReason}</p>}
                {r.status === 'PENDING' && <p className="mt-2 font-medium">Number {r.queuePosition} in the queue</p>}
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

      {past.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 font-display text-2xl font-medium">Slots I have had</h2>
          <ul className="space-y-2">
            {past.map((a) => (
              <li key={a.id} className="card p-4">
                <p className="font-medium">
                  Slot {a.slotCode} · {floorName(a.floor).toLowerCase()} · {a.vehicleNumber}
                </p>
                <p className="text-muted">
                  {formatDay(a.allocatedAt)} to {formatDay(a.releasedAt)}
                  {a.releaseReason ? `: ${a.releaseReason}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      {asking && <AskModal onClose={() => setAsking(false)} />}
      {cancelling && <CancelModal request={cancelling} onClose={() => setCancelling(null)} />}
    </>
  )
}

function CancelModal({ request, onClose }: { request: ParkingRequest; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const cancel = useMutation({
    mutationFn: () => employeeApi.cancel(request.id, reason),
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
        <p className="text-muted">You lose your place in the queue (number {request.queuePosition}).</p>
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
  const floors = useQuery({ queryKey: ['floors'], queryFn: employeeApi.floors })
  const [vehicle, setVehicle] = useState('')
  const [floor, setFloor] = useState<number | ''>('')
  const [note, setNote] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const ask = useMutation({
    mutationFn: () => employeeApi.ask(vehicle, floor, note),
    onSuccess: (r) => {
      toast.success(`Request sent. You are number ${r.queuePosition} in the queue`)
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
    <Modal title="Request a slot" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Notice tone="bad">{formError}</Notice>}
        <Field
          label="Vehicle number"
          placeholder="MH12AB1234"
          maxLength={15}
          value={vehicle}
          onChange={(e) => setVehicle(e.target.value)}
          error={fieldErrors.vehicleNumber}
          hint="Spaces and dashes are fine."
          autoComplete="off"
        />
        <SelectField label="Preferred floor (optional)" value={String(floor)} onChange={(e) => setFloor(e.target.value === '' ? '' : Number(e.target.value))} error={fieldErrors.preferredFloor}>
          <option value="">No preference</option>
          {(floors.data ?? []).map((f) => (
            <option key={f} value={f}>
              {floorName(f)}
            </option>
          ))}
        </SelectField>
        <TextAreaField label="Anything the parking desk should know? (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} error={fieldErrors.note} />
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
