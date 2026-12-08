import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { guestApi, PAGE_SIZE } from '../../api/endpoints'
import type { Booking } from '../../api/types'
import { RoomPhoto } from '../../components/RoomPhoto'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { cancelDeadline, formatDate, formatMoney, plural, statusLabel, stayText } from '../../format'

type Scope = 'upcoming' | 'past'

const scopes: { value: Scope; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past and cancelled' },
]

export function MyBookingsPage() {
  const [scope, setScope] = useState<Scope>('upcoming')
  const list = useInfiniteQuery({
    queryKey: ['bookings', 'mine', scope],
    queryFn: ({ pageParam }) => guestApi.mine(scope, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []
  const [cancelling, setCancelling] = useState<Booking | null>(null)

  return (
    <>
      <PageHeader
        title="My bookings"
        subtitle="Your requests and stays, and what the hotel decided."
        actions={
          <Link to="/rooms" className="btn btn-primary">
            Find a room
          </Link>
        }
      />
      <Segmented label="Which bookings" value={scope} options={scopes} onChange={setScope} className="mb-5 border-b border-line" />
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={scope === 'upcoming' ? 'No upcoming stays' : 'Nothing here yet'} hint={scope === 'upcoming' ? 'Find a room for your dates.' : 'Past stays and cancelled bookings show up here.'} />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-start gap-4 p-4">
              <RoomPhoto type={b.roomType} id={b.roomId} className="hidden h-24 w-36 shrink-0 sm:block" />
              <div className="min-w-0 flex-1 basis-60 space-y-1">
                <h2 className="flex flex-wrap items-center gap-3 font-display text-xl font-medium">
                  Room {b.roomNumber}, {statusLabel(b.roomType)} <StatusBadge status={b.status} />
                  {b.phase === 'IN_STAY' && <StatusBadge status="IN_STAY" label="You are staying" />}
                </h2>
                <p className="font-semibold">{stayText(b.checkIn, b.checkOut)}</p>
                <p>
                  {plural(b.nights, 'night')}, {plural(b.guests, 'guest')}, <span className="font-semibold">{formatMoney(b.totalPrice)}</span>
                </p>
                {b.specialRequests && <p className="text-muted">Your request: “{b.specialRequests}”</p>}
                {b.status === 'PENDING' && b.phase === 'UPCOMING' && <p className="text-[var(--preparing)]">Waiting for the hotel to confirm.</p>}
                {b.status === 'CONFIRMED' && b.phase === 'UPCOMING' && <p className="text-ready">Confirmed by the hotel.</p>}
                {b.status === 'CANCELLED' && (
                  <p className="font-medium text-bad">
                    Cancelled by {b.cancelledBy === b.customerUsername ? 'you' : b.cancelledBy === 'system' ? 'the hotel (the room went to another guest)' : 'the hotel'}
                    {b.cancelReason && `: ${b.cancelReason}`}
                  </p>
                )}
                {b.canCancel && <p className="text-muted">You can cancel free of charge until {cancelDeadline(b.checkIn)}.</p>}
                <p className="text-sm text-muted">
                  {b.number}, requested {formatDate(b.createdAt)}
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
      {cancelling && <CancelOwnModal booking={cancelling} onClose={() => setCancelling(null)} />}
    </>
  )
}

function CancelOwnModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const cancel = useMutation({
    mutationFn: () => guestApi.cancel(booking.id, reason),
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
          Room {booking.roomNumber}, {stayText(booking.checkIn, booking.checkOut)}. The room becomes available to other guests.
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
