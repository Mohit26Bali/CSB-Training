import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { customerApi, PAGE_SIZE } from '../../api/endpoints'
import type { Appointment } from '../../api/types'
import { DateBlock } from '../../components/DateBlock'
import { MoveModal } from '../../components/MoveModal'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { formatTime, longDay } from '../../dates'
import { cancelDeadline, formatDate, timeRange } from '../../format'

type Scope = 'upcoming' | 'previous'

const scopes: { value: Scope; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'previous', label: 'Previous' },
]

export function MyAppointmentsPage() {
  const [scope, setScope] = useState<Scope>('upcoming')
  const list = useInfiniteQuery({
    queryKey: ['appointments', 'mine', scope],
    queryFn: ({ pageParam }) => customerApi.mine(scope, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []
  const [cancelling, setCancelling] = useState<Appointment | null>(null)
  const [moving, setMoving] = useState<Appointment | null>(null)
  const toast = useToast()
  const queryClient = useQueryClient()
  const accept = useMutation({
    mutationFn: (id: number) => customerApi.accept(id),
    onSuccess: (a) => toast.success(`${a.number} is confirmed`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(),
  })

  return (
    <>
      <PageHeader
        title="My appointments"
        subtitle="Requests, confirmed visits and your history."
        actions={
          <Link to="/providers" className="btn btn-primary">
            Find a provider
          </Link>
        }
      />
      <Segmented label="Which appointments" value={scope} options={scopes} onChange={setScope} className="mb-5 border-b border-line" />
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={scope === 'upcoming' ? 'No upcoming appointments' : 'Nothing here yet'}
          hint={scope === 'upcoming' ? 'Find a provider and pick an open time.' : 'Past and cancelled appointments show up here.'}
        />
      ) : (
        <ul className="space-y-4">
          {items.map((a) => (
            <li key={a.id} className="card flex flex-wrap gap-4 p-4 sm:p-5">
              <DateBlock start={a.start} muted={a.status === 'CANCELLED' || a.status === 'EXPIRED' || a.phase === 'PAST'} />
              <div className="min-w-0 flex-1 basis-60 space-y-1">
                <p className="text-muted">
                  {a.number} · requested {formatDate(a.createdAt)}
                </p>
                <h2 className="flex flex-wrap items-center gap-3 font-display text-xl font-medium">
                  {a.providerName} <StatusBadge status={a.status} />
                </h2>
                <p className="text-accent">{a.providerTitle}</p>
                <p className="font-semibold">
                  {longDay(a.start)}, {timeRange(a.start, a.end)}
                </p>
                {a.location && <p className="text-muted">{a.location}</p>}
                {a.reason && <p className="text-muted">“{a.reason}”</p>}
                {a.status === 'PENDING' && a.phase === 'UPCOMING' && !a.awaitingCustomer && (
                  <p className="text-[var(--preparing)]">Waiting for the provider to confirm{a.expiresAt && `. Expires ${formatDate(a.expiresAt)} if unanswered`}.</p>
                )}
                {a.awaitingCustomer && <p className="font-semibold text-[var(--preparing)]">The provider proposes this new time. Accept it, or cancel.</p>}
                {a.status === 'CONFIRMED' && a.phase === 'UPCOMING' && <p className="text-ready">Confirmed.</p>}
                {a.status === 'EXPIRED' && <p className="text-muted">The provider did not answer in time.</p>}
                {a.status === 'CANCELLED' && (
                  <p className="font-medium text-bad">
                    Cancelled by {a.cancelledBy === a.customerUsername ? 'you' : 'the provider'}
                    {a.lateCancel && ' (late)'}
                    {a.cancelReason && `: ${a.cancelReason}`}
                  </p>
                )}
                {a.canCancel && !a.cancelIsLate && <p className="text-muted">You can cancel or move it until {cancelDeadline(a.start, a.noticeHours)}.</p>}
                {a.canCancel && a.cancelIsLate && (
                  <p className="text-muted">Less than {a.noticeHours} hours to go: it can no longer be moved, and cancelling is recorded as late.</p>
                )}
              </div>
              {(a.canCancel || a.canAccept) && (
                <div className="flex flex-wrap gap-2 self-start">
                  {a.canAccept && (
                    <Button compact loading={accept.isPending && accept.variables === a.id} onClick={() => accept.mutate(a.id)} aria-label={`Accept new time for ${a.number}`}>
                      Accept new time
                    </Button>
                  )}
                  {a.canReschedule && (
                    <Button variant="secondary" compact onClick={() => setMoving(a)} aria-label={`Move appointment ${a.number}`}>
                      Move
                    </Button>
                  )}
                  {a.canCancel && (
                    <Button variant="secondary" compact onClick={() => setCancelling(a)} aria-label={`Cancel appointment ${a.number}`}>
                      Cancel appointment
                    </Button>
                  )}
                </div>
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
      {cancelling && <CancelOwnModal appointment={cancelling} onClose={() => setCancelling(null)} />}
      {moving && <MoveModal appointment={moving} onClose={() => setMoving(null)} />}
    </>
  )
}

function CancelOwnModal({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const cancel = useMutation({
    mutationFn: () => customerApi.cancel(appointment.id, reason),
    onSuccess: (a) => {
      toast.success(`${a.number} is cancelled`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  return (
    <Modal title={`Cancel ${appointment.number}?`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">
          {appointment.providerName}, {longDay(appointment.start)} at {formatTime(appointment.start)}. The time becomes available to other customers.
          {appointment.cancelIsLate && ' This is inside the notice period, so it will be recorded as a late cancellation.'}
        </p>
        <TextAreaField label="Reason (optional)" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            Keep it
          </Button>
          <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel appointment
          </Button>
        </div>
      </div>
    </Modal>
  )
}
