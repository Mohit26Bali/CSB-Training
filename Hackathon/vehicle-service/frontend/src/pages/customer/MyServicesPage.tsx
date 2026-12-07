import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { customerApi, PAGE_SIZE } from '../../api/endpoints'
import type { Booking } from '../../api/types'
import { Progress } from '../../components/Progress'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Plate, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { VehiclePhoto } from '../../components/VehiclePhoto'
import { dayRange, formatDate, formatDay, formatMoney } from '../../format'

type Scope = 'upcoming' | 'previous'

const scopes: { value: Scope; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'previous', label: 'Previous' },
]

export function MyServicesPage() {
  const [scope, setScope] = useState<Scope>('upcoming')
  const list = useInfiniteQuery({
    queryKey: ['bookings', 'mine', scope],
    queryFn: ({ pageParam }) => customerApi.mine(scope, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []
  const [cancelling, setCancelling] = useState<Booking | null>(null)

  return (
    <>
      <PageHeader
        title="My services"
        subtitle="Follow each service from booked to done, and see what you paid."
        actions={
          <Link to="/book" className="btn btn-primary">
            Book a service
          </Link>
        }
      />
      <Segmented label="Which services" value={scope} options={scopes} onChange={setScope} className="mb-5 border-b border-line" />
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={scope === 'upcoming' ? 'Nothing booked' : 'No previous services'} hint={scope === 'upcoming' ? 'Book a service for one of your vehicles.' : 'Finished and cancelled services show up here.'} />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-start gap-4 p-4">
              <VehiclePhoto type={b.vehicleType} id={b.vehicleId} className="hidden h-24 w-32 shrink-0 sm:block" />
              <div className="min-w-0 flex-1 basis-60 space-y-1">
                <h2 className="flex flex-wrap items-center gap-3 font-display text-xl font-medium">
                  {b.serviceName} <StatusBadge status={b.status} />
                  {b.late && <StatusBadge status="LATE" label="Running late" />}
                </h2>
                <p className="flex flex-wrap items-center gap-2">
                  <Plate number={b.vehicleNumber} /> {b.vehicleLabel}
                </p>
                <p className="font-semibold">{dayRange(b.startDate, b.endDate)}</p>
                <Progress status={b.status} />
                {b.missed && <p className="text-[var(--preparing)]">The service day has passed. Contact the workshop, or cancel and book again.</p>}
                <p>
                  {b.finalCost != null ? 'Final bill' : 'Estimate'} <span className="font-semibold">{formatMoney(b.finalCost ?? b.estimatedCost)}</span>
                  {b.finalCost != null && <span className="text-muted"> (estimate {formatMoney(b.estimatedCost)})</span>}
                </p>
                {b.notes && <p className="text-muted">Your note: “{b.notes}”</p>}
                {b.workNotes && <p className="text-muted">From the workshop: {b.workNotes}</p>}
                {b.status === 'CANCELLED' && (
                  <p className="font-medium text-bad">
                    Cancelled by {b.cancelledBy === b.customerUsername ? 'you' : 'the workshop'}
                    {b.cancelReason && `: ${b.cancelReason}`}
                  </p>
                )}
                <p className="text-sm text-muted">
                  {b.number}, booked {formatDate(b.createdAt)}
                </p>
              </div>
              {b.canCancel && (
                <Button variant="secondary" compact onClick={() => setCancelling(b)} aria-label={`Cancel booking ${b.number}`}>
                  Cancel booking
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {cancelling && <CancelModal booking={cancelling} onClose={() => setCancelling(null)} />}
    </>
  )
}

function CancelModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const cancel = useMutation({
    mutationFn: () => customerApi.cancel(booking.id, reason),
    onSuccess: (b) => {
      toast.success(`${b.number} is cancelled`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })
  return (
    <Modal title={`Cancel ${booking.number}?`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">
          {booking.serviceName} for {booking.vehicleNumber} on {formatDay(booking.startDate)}. The bay becomes free for other customers.
        </p>
        <TextAreaField label="Reason (optional)" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            Keep it
          </Button>
          <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel booking
          </Button>
        </div>
      </div>
    </Modal>
  )
}
