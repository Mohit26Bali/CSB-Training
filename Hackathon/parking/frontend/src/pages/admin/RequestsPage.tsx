import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { ParkingRequest, RequestStatus } from '../../api/types'
import { Confirm, Notice, Pager, SearchBox, SlotPicker } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { floorName, floorNotice, formatDate, plural, skipNotice, waited } from '../../format'
import { useDebounced, useNow } from '../../hooks'

type Tab = '' | RequestStatus
const tabs: { value: Tab; label: string }[] = [
  { value: 'PENDING', label: 'Waiting' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: '', label: 'All' },
]

export function RequestsPage() {
  const now = useNow()
  const [tab, setTab] = useState<Tab>('PENDING')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const [allocating, setAllocating] = useState<ParkingRequest | null>(null)
  const [rejecting, setRejecting] = useState<ParkingRequest[] | null>(null)
  const term = useDebounced(search.trim())

  const list = useQuery({
    queryKey: ['admin', 'requests', tab, term, page],
    queryFn: () => adminApi.requests({ status: tab || undefined, search: term || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const rows = list.data ?? []
  const waiting = rows.filter((r) => r.status === 'PENDING')
  const chosen = waiting.filter((r) => ticked.has(r.id))
  const toggle = (id: number) =>
    setTicked((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })

  return (
    <>
      <PageHeader title="Requests" subtitle="Employees waiting for a slot come first, oldest first. That is the queue." />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <Segmented
          label="Filter by status"
          value={tab}
          onChange={(v) => {
            setTab(v)
            setPage(0)
            setTicked(new Set())
          }}
          options={tabs}
          className="min-w-0 max-w-full overflow-x-auto"
        />
        <div className="w-full pb-3 sm:w-auto sm:min-w-72">
          <SearchBox
            label="Search by employee, vehicle or slot"
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
          />
        </div>
      </div>

      {waiting.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Confirm checked={chosen.length === waiting.length} onChange={(on) => setTicked(on ? new Set(waiting.map((r) => r.id)) : new Set())}>
            Select all {waiting.length} waiting on this page
          </Confirm>
          {chosen.length > 0 && (
            <div className="flex items-center gap-2">
              <span aria-live="polite" className="text-muted">
                {chosen.length} selected
              </span>
              <Button variant="danger" compact onClick={() => setRejecting(chosen)}>
                Reject selected
              </Button>
            </div>
          )}
        </div>
      )}

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={term ? 'No request matches that search' : tab === 'PENDING' ? 'Nobody is waiting' : 'Nothing to show'} hint={term ? 'Try a name, a vehicle number or a slot code.' : undefined} />
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="card flex flex-wrap items-start gap-x-4 gap-y-3 p-4">
              {r.status === 'PENDING' && (
                <label className="-m-1 grid size-11 shrink-0 cursor-pointer place-items-center">
                  <input type="checkbox" checked={ticked.has(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-[var(--accent)]" />
                  <span className="sr-only">Select {r.employeeName}</span>
                </label>
              )}
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">{r.employeeName}</h2>
                  <StatusBadge status={r.status} />
                  {r.queuePosition && (
                    <span className="text-sm font-medium text-ink">
                      Place {r.queuePosition} in line, waiting {waited(r.createdAt, now)}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-muted">
                  Vehicle {r.vehicleNumber} · {r.preferredFloor === null ? 'no preferred floor' : `prefers ${floorName(r.preferredFloor).toLowerCase()}`} · sent {formatDate(r.createdAt)}
                </p>
                {r.note && <p className="mt-1">“{r.note}”</p>}
                {r.status === 'APPROVED' && (
                  <div className="mt-2 space-y-1">
                    <p className="text-[var(--ready)]">
                      Slot {r.slotCode} ({r.slotFloor !== null ? floorName(r.slotFloor).toLowerCase() : ''}), approved by {r.decidedBy} on {formatDate(r.decidedAt)}
                    </p>
                    {r.skippedAhead > 0 && <p className="text-sm text-[var(--preparing)]">Approved ahead of {plural(r.skippedAhead, 'earlier request')}.</p>}
                    {r.floorDiffers && <p className="text-sm text-[var(--preparing)]">A different floor from the one they asked for.</p>}
                    {r.slotReserved && <p className="text-sm text-[var(--preparing)]">A reserved bay.</p>}
                  </div>
                )}
                {r.status === 'REJECTED' && (
                  <p className="mt-2 text-bad">
                    Rejected by {r.decidedBy}: {r.decisionReason}
                  </p>
                )}
                {r.status === 'CANCELLED' && (
                  <p className="mt-2 text-muted">
                    Cancelled by {r.decidedBy ?? 'the employee'}
                    {r.decisionReason ? `: ${r.decisionReason}` : ''}
                  </p>
                )}
              </div>
              {r.status === 'PENDING' && (
                <div className="flex gap-2">
                  <Button compact onClick={() => setAllocating(r)}>
                    Allocate a slot
                  </Button>
                  <Button variant="secondary" compact onClick={() => setRejecting([r])}>
                    Reject
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {allocating && <AllocateModal request={allocating} onClose={() => setAllocating(null)} />}
      {rejecting && (
        <RejectModal
          requests={rejecting}
          onClose={(done) => {
            setRejecting(null)
            if (done) setTicked(new Set())
          }}
        />
      )}
    </>
  )
}

function AllocateModal({ request, onClose }: { request: ParkingRequest; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const slots = useQuery({ queryKey: ['admin', 'slots', 'free'], queryFn: () => adminApi.slots() })
  const free = (slots.data ?? []).filter((s) => !s.occupied && s.status !== 'MAINTENANCE')
  const [slotId, setSlotId] = useState<number | null>(null)
  const [okFloor, setOkFloor] = useState(false)
  const [okLine, setOkLine] = useState(false)
  const [okReserved, setOkReserved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const slot = free.find((s) => s.id === slotId)
  const floorText = slot ? floorNotice(request.preferredFloor, slot.floor) : null
  const lineText = skipNotice(request.queuePosition)
  const reserved = slot?.status === 'RESERVED'
  const ready = slot !== undefined && (!floorText || okFloor) && (!lineText || okLine) && (!reserved || okReserved)

  const approve = useMutation({
    mutationFn: () => adminApi.approve(request.id, slotId as number, okReserved),
    onSuccess: (r) => {
      toast.success(`${r.employeeName} now has slot ${r.slotCode}`)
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
    approve.mutate()
  }

  return (
    <Modal title={`Allocate a slot to ${request.employeeName}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-muted">
          Vehicle {request.vehicleNumber}. {request.preferredFloor === null ? 'No preferred floor.' : `Prefers ${floorName(request.preferredFloor).toLowerCase()}.`}{' '}
          {request.queuePosition ? `Place ${request.queuePosition} in line.` : ''}
        </p>
        {error && <Notice tone="bad">{error}</Notice>}
        {slots.isPending ? (
          <LoadingState />
        ) : (
          <SlotPicker
            slots={free}
            value={slotId}
            onChange={(id) => {
              setSlotId(id)
              setOkFloor(false)
              setOkReserved(false)
            }}
            preferredFloor={request.preferredFloor}
            legend="Slot"
          />
        )}
        {floorText && (
          <>
            <Notice>{floorText}</Notice>
            <Confirm checked={okFloor} onChange={setOkFloor}>
              Allocate a slot on a different floor
            </Confirm>
          </>
        )}
        {reserved && (
          <>
            <Notice>Slot {slot?.code} is a reserved bay.</Notice>
            <Confirm checked={okReserved} onChange={setOkReserved}>
              Give a reserved bay
            </Confirm>
          </>
        )}
        {lineText && (
          <>
            <Notice>{lineText}</Notice>
            <Confirm checked={okLine} onChange={setOkLine}>
              Approve ahead of the line
            </Confirm>
          </>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={approve.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={approve.isPending} disabled={!ready}>
            Allocate
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** Reject one request, or several with the same reason (the employee sees it). */
function RejectModal({ requests, onClose }: { requests: ParkingRequest[]; onClose: (done: boolean) => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const reject = useMutation({
    mutationFn: async () => {
      const results = await Promise.allSettled(requests.map((r) => adminApi.reject(r.id, reason)))
      const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]
      if (failed.length === results.length) throw failed[0].reason
      return { done: results.length - failed.length, failed: failed.length }
    },
    onSuccess: ({ done, failed }) => {
      toast.success(requests.length === 1 ? `Rejected ${requests[0].employeeName}’s request` : `Rejected ${plural(done, 'request')}`)
      if (failed > 0) toast.error(`${plural(failed, 'request')} could not be rejected. Someone may have decided it already.`)
      queryClient.invalidateQueries()
      onClose(true)
    },
    onError: (err) => setError(err instanceof ApiError ? (err.fieldErrors.reason ?? err.message) : errorMessage(err)),
  })

  return (
    <Modal title={requests.length === 1 ? `Reject ${requests[0].employeeName}’s request` : `Reject ${requests.length} requests`} onClose={() => onClose(false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          reject.mutate()
        }}
        noValidate
        className="space-y-4"
      >
        {requests.length > 1 && <p className="text-muted">The same reason goes to each of them: {requests.map((r) => r.employeeName).join(', ')}.</p>}
        <TextAreaField label="Reason (the employee sees this)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onClose(false)} disabled={reject.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={reject.isPending}>
            Reject
          </Button>
        </div>
      </form>
    </Modal>
  )
}

