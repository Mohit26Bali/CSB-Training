import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE, type ScheduleView } from '../../api/endpoints'
import type { Booking } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, Plate, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { dayRange, formatDay, formatMoney } from '../../format'
import { useDebounced } from '../../hooks'

const views: { value: ScheduleView; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'history', label: 'History' },
  { value: 'all', label: 'All' },
]

type Action = { kind: 'complete' | 'cancel'; booking: Booking }

/** Today's work in the order a workshop thinks of it. */
const groups: { title: string; match: (b: Booking) => boolean }[] = [
  { title: 'In service', match: (b) => b.status === 'IN_SERVICE' },
  { title: 'Arriving today', match: (b) => b.status === 'BOOKED' && !b.missed },
  { title: 'Not arrived', match: (b) => b.missed },
]

export function SchedulePage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [view, setView] = useState<ScheduleView>('today')
  const [date, setDate] = useState('')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [action, setAction] = useState<Action | null>(null)
  const list = useInfiniteQuery({
    queryKey: ['admin', 'bookings', view, date, q],
    queryFn: ({ pageParam }) => adminApi.bookings({ view, date, search: q, page: pageParam, size: PAGE_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []

  const start = useMutation({
    mutationFn: (b: Booking) => adminApi.start(b.id),
    onSuccess: (b) => toast.success(`${b.vehicleNumber} is now in service`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(),
  })

  const row = (b: Booking) => (
    <li key={b.id} className="flex flex-wrap items-start gap-3 p-4">
      <div className="min-w-0 flex-1 basis-64 space-y-1">
        <h3 className="flex flex-wrap items-center gap-3 text-lg font-semibold">
          <Plate number={b.vehicleNumber} /> {b.vehicleLabel} <StatusBadge status={b.status} />
          {b.late && <StatusBadge status="LATE" label="Running late" />}
          {b.missed && <StatusBadge status="LATE" label="Not arrived" />}
        </h3>
        <p className="font-medium">
          {b.serviceName} · {dayRange(b.startDate, b.endDate)}
        </p>
        <p className="text-muted">
          {b.customerName} · {b.number} · {b.finalCost != null ? 'final' : 'estimate'} {formatMoney(b.finalCost ?? b.estimatedCost)}
        </p>
        {b.notes && <p className="text-muted">Customer note: “{b.notes}”</p>}
        {b.workNotes && <p className="text-muted">Work notes: {b.workNotes}</p>}
        {b.status === 'CANCELLED' && (
          <p className="font-medium text-bad">
            Cancelled by {b.cancelledBy === b.customerUsername ? 'the customer' : b.cancelledBy}
            {b.cancelReason && `: ${b.cancelReason}`}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 self-center">
        {b.status === 'BOOKED' && b.canStart && (
          <Button compact loading={start.isPending && start.variables?.id === b.id} onClick={() => start.mutate(b)} aria-label={`Start service ${b.number}`}>
            Start service
          </Button>
        )}
        {b.status === 'BOOKED' && !b.canStart && <span className="text-muted">Can start on {formatDay(b.startDate)}</span>}
        {b.status === 'BOOKED' && (
          <Button compact variant="secondary" onClick={() => setAction({ kind: 'cancel', booking: b })} aria-label={`Cancel ${b.number}`}>
            Cancel
          </Button>
        )}
        {b.status === 'IN_SERVICE' && (
          <Button compact onClick={() => setAction({ kind: 'complete', booking: b })} aria-label={`Mark completed ${b.number}`}>
            Mark completed
          </Button>
        )}
      </div>
    </li>
  )

  return (
    <>
      <PageHeader title="Schedule" subtitle="Today first, with the next step for each vehicle." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <Segmented label="Which bookings" value={view} options={views} onChange={setView} className="flex-wrap" />
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <Field label="On day" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="w-60">
            <Field label="Search" type="search" placeholder="Number, owner, service, VS-5001" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {(date || search) && (
            <Button
              variant="secondary"
              onClick={() => {
                setDate('')
                setSearch('')
              }}
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={view === 'today' && !date && !q ? 'Nothing due today' : 'No bookings match'} hint="Try another view, day or search." />
      ) : view === 'today' ? (
        <div className="space-y-6">
          {groups.map((g) => {
            const rows = items.filter(g.match)
            if (rows.length === 0) return null
            return (
              <section key={g.title} aria-label={g.title}>
                <h2 className="mb-2 font-display text-2xl font-medium">{g.title}</h2>
                <ul className="card divide-y divide-line">{rows.map(row)}</ul>
              </section>
            )
          })}
        </div>
      ) : (
        <ul className="card divide-y divide-line">{items.map(row)}</ul>
      )}
      {list.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {action?.kind === 'complete' && <CompleteModal booking={action.booking} onClose={() => setAction(null)} />}
      {action?.kind === 'cancel' && <CancelModal booking={action.booking} onClose={() => setAction(null)} />}
    </>
  )
}

function CompleteModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [cost, setCost] = useState('')
  const [notes, setNotes] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const complete = useMutation({
    mutationFn: () => adminApi.complete(booking.id, cost, notes),
    onSuccess: (b) => {
      toast.success(`${b.vehicleNumber} is ready: ${formatMoney(b.finalCost ?? 0)}`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors)
        setFormError(null)
      } else {
        setFormError(errorMessage(err))
      }
    },
  })
  return (
    <Modal title={`Complete ${booking.number}`} onClose={onClose}>
      <div className="space-y-4">
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        <p className="text-muted">
          {booking.serviceName} for {booking.vehicleNumber}. Estimate {formatMoney(booking.estimatedCost)}.
        </p>
        <Field label="Final cost (₹)" type="number" min={0} placeholder={String(booking.estimatedCost)} value={cost} onChange={(e) => setCost(e.target.value)} error={fieldErrors.finalCost} hint="Leave empty to bill the estimate" />
        <TextAreaField label="Work notes (optional)" rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} error={fieldErrors.workNotes} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={complete.isPending}>
            Not yet
          </Button>
          <Button loading={complete.isPending} onClick={() => complete.mutate()}>
            Complete the job
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function CancelModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const cancel = useMutation({
    mutationFn: () => adminApi.cancel(booking.id, reason),
    onSuccess: (b) => {
      toast.success(`${b.number} is cancelled`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => setError(err instanceof ApiError && err.fieldErrors.reason ? err.fieldErrors.reason : errorMessage(err)),
  })
  return (
    <Modal title={`Cancel ${booking.number}?`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">
          {booking.customerName} will see your reason. {booking.serviceName} for {booking.vehicleNumber} on {formatDay(booking.startDate)}.
        </p>
        <TextAreaField label="Reason" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            Keep booking
          </Button>
          <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel booking
          </Button>
        </div>
      </div>
    </Modal>
  )
}
