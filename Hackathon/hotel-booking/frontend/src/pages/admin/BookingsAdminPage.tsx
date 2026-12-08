import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { Booking, BookingStatus } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { formatDate, formatMoney, plural, rivalList, statusLabel, stayText } from '../../format'
import { useDebounced } from '../../hooks'

type Filter = BookingStatus | ''

const filters: { value: Filter; label: string }[] = [
  { value: 'PENDING', label: 'Waiting' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: '', label: 'All' },
]

export function BookingsAdminPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<Filter>('PENDING')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [cancelling, setCancelling] = useState<Booking | null>(null)
  const list = useInfiniteQuery({
    queryKey: ['admin', 'bookings', status, q],
    queryFn: ({ pageParam }) => adminApi.bookings(status || undefined, q, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []

  const confirm = useMutation({
    mutationFn: (b: Booking) => adminApi.confirm(b.id),
    onSuccess: (b) => toast.success(b.autoCancelled > 0 ? `${b.number} confirmed. ${plural(b.autoCancelled, 'other request')} for those nights released` : `${b.number} confirmed`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(),
  })

  return (
    <>
      <PageHeader title="Bookings" subtitle="Waiting requests come first, soonest check-in on top." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <Segmented label="Filter by status" value={status} options={filters} onChange={setStatus} className="flex-wrap" />
        <div className="w-64 max-w-full">
          <Field label="Search" type="search" placeholder="Guest, room or HB-4012" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={status === 'PENDING' && !search ? 'No requests waiting' : 'Nothing to show'} />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1 basis-64 space-y-1">
                <h2 className="flex flex-wrap items-center gap-3 text-lg font-semibold">
                  {b.customerName} <StatusBadge status={b.status} />
                  {b.phase === 'IN_STAY' && <StatusBadge status="IN_STAY" label="In the hotel" />}
                </h2>
                <p className="font-medium">
                  {statusLabel(b.roomType)} room {b.roomNumber}, {stayText(b.checkIn, b.checkOut)}
                </p>
                <p className="text-muted">
                  {plural(b.nights, 'night')}, {plural(b.guests, 'guest')}, {formatMoney(b.totalPrice)}. {b.number}, requested {formatDate(b.createdAt)}
                  {b.confirmedBy && `, confirmed by ${b.confirmedBy}`}
                </p>
                {b.specialRequests && <p className="text-muted">“{b.specialRequests}”</p>}
                {b.status === 'PENDING' && b.conflictsWith && (
                  <p className="border-l-2 border-bad bg-bad-soft p-2 font-semibold text-bad">
                    This room is already confirmed for {b.conflictsWith.guestName} ({stayText(b.conflictsWith.checkIn, b.conflictsWith.checkOut)}). This request cannot be confirmed.
                  </p>
                )}
                {b.status === 'PENDING' && b.rivals.length > 0 && (
                  <p className="border-l-2 border-accent bg-accent-soft p-2">
                    <span className="font-semibold">{plural(b.rivals.length, 'other request')} for this room on these nights:</span> {rivalList(b.rivals)}. Confirming this one releases{' '}
                    {b.rivals.length === 1 ? 'it' : 'them'}.
                  </p>
                )}
                {b.status === 'CANCELLED' && (
                  <p className="font-medium text-bad">
                    Cancelled by {b.cancelledBy === b.customerUsername ? 'the guest' : b.cancelledBy === 'system' ? 'the system' : b.cancelledBy}
                    {b.cancelReason && `: ${b.cancelReason}`}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 self-center">
                {b.status === 'PENDING' && (
                  <Button compact loading={confirm.isPending && confirm.variables?.id === b.id} disabled={confirm.isPending || b.conflictsWith !== null} onClick={() => confirm.mutate(b)} aria-label={`Confirm ${b.number}`}>
                    Confirm
                  </Button>
                )}
                {b.status !== 'CANCELLED' && b.phase !== 'PAST' && (
                  <Button compact variant="secondary" onClick={() => setCancelling(b)} aria-label={`Cancel ${b.number}`}>
                    Cancel
                  </Button>
                )}
              </div>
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
    mutationFn: () => adminApi.cancel(booking.id, reason),
    onSuccess: (b) => {
      toast.success(`${b.number} cancelled`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(err instanceof ApiError ? (err.fieldErrors.reason ?? err.message) : errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  return (
    <Modal title={`Cancel ${booking.number}?`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">
          {booking.customerName}, room {booking.roomNumber}, {stayText(booking.checkIn, booking.checkOut)}. The guest will see your reason.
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
