import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { PAGE_SIZE, providerApi } from '../../api/endpoints'
import type { Appointment, AppointmentStatus } from '../../api/types'
import { DateBlock } from '../../components/DateBlock'
import { MoveModal } from '../../components/MoveModal'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { longDay } from '../../dates'
import { formatDate, plural, timeRange } from '../../format'
import { useDebounced } from '../../hooks'
import { CancelModal } from './CancelModal'
import { useConfirm } from './useConfirm'

type Filter = AppointmentStatus | ''

const filters: { value: Filter; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'To confirm' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'COMPLETED', label: 'Attended' },
  { value: 'NO_SHOW', label: 'No-show' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
]

export function AppointmentsPage() {
  const [status, setStatus] = useState<Filter>('')
  const [date, setDate] = useState('')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [selected, setSelected] = useState<number[]>([])
  const [cancelling, setCancelling] = useState<Appointment | null>(null)
  const [moving, setMoving] = useState<Appointment | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const toast = useToast()
  const queryClient = useQueryClient()
  const confirm = useConfirm()

  const list = useInfiniteQuery({
    queryKey: ['provider', 'appointments', status, date, q],
    queryFn: ({ pageParam }) => providerApi.appointments({ status: status || undefined, date, search: q, page: pageParam, size: PAGE_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []
  const confirmable = items.filter((a) => a.canConfirm).map((a) => a.id)
  const chosen = selected.filter((id) => confirmable.includes(id))

  const reset = (change: () => void) => {
    setSelected([])
    change()
  }

  const record = async (a: Appointment, outcome: 'COMPLETED' | 'NO_SHOW') => {
    try {
      await providerApi.outcome(a.id, outcome)
      toast.success(`${a.number} recorded`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
    queryClient.invalidateQueries()
  }

  // One at a time: each confirmation locks its own slot, and a failure (someone cancelled meanwhile) must not stop the rest.
  async function confirmSelected() {
    setBulkBusy(true)
    let done = 0
    const failures: string[] = []
    for (const id of chosen) {
      try {
        await providerApi.confirm(id)
        done++
      } catch (err) {
        failures.push(errorMessage(err))
      }
    }
    setBulkBusy(false)
    setSelected([])
    queryClient.invalidateQueries()
    if (done > 0) toast.success(`${plural(done, 'appointment')} confirmed`)
    if (failures.length > 0) toast.error(`${plural(failures.length, 'appointment')} could not be confirmed: ${failures[0]}`)
  }

  return (
    <>
      <PageHeader title="Appointments" subtitle="Requests waiting for you come first." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <Segmented label="Filter by status" value={status} options={filters} onChange={(v) => reset(() => setStatus(v))} className="flex-wrap" />
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <Field label="On day" type="date" value={date} onChange={(e) => reset(() => setDate(e.target.value))} />
          </div>
          <div className="w-60">
            <Field label="Search" type="search" placeholder="Customer, note or AP-3053" value={search} onChange={(e) => reset(() => setSearch(e.target.value))} />
          </div>
          {(date || search) && (
            <Button variant="secondary" onClick={() => reset(() => { setDate(''); setSearch('') })}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {confirmable.length > 0 && (
        <div className="card sticky top-16 z-20 mb-4 flex flex-wrap items-center gap-3 p-3 lg:top-0" role="region" aria-label="Confirm several">
          <Button variant="secondary" compact onClick={() => setSelected(chosen.length === confirmable.length ? [] : confirmable)}>
            {chosen.length === confirmable.length ? 'Clear selection' : `Select all ${confirmable.length} to confirm`}
          </Button>
          <Button compact disabled={chosen.length === 0} loading={bulkBusy} onClick={confirmSelected}>
            Confirm selected{chosen.length > 0 ? ` (${chosen.length})` : ''}
          </Button>
        </div>
      )}

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No appointments match" hint="Try another status, day or search." />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((a) => (
            <li key={a.id} className="flex flex-wrap items-start gap-4 p-4">
              <div className="flex items-start gap-1">
                {a.canConfirm ? (
                  <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      className="size-5 accent-[var(--accent)]"
                      checked={chosen.includes(a.id)}
                      onChange={(e) => setSelected((s) => (e.target.checked ? [...s, a.id] : s.filter((id) => id !== a.id)))}
                    />
                    <span className="sr-only">Select {a.number} to confirm</span>
                  </label>
                ) : (
                  <span className="block size-11 shrink-0" aria-hidden="true" />
                )}
                <DateBlock start={a.start} muted={a.status === 'CANCELLED' || a.status === 'EXPIRED' || a.phase === 'PAST'} />
              </div>
              <div className="min-w-0 flex-1 basis-56 space-y-0.5">
                <h2 className="flex flex-wrap items-center gap-3 text-lg font-semibold">
                  {a.customerName} <StatusBadge status={a.status} />
                  {a.phase === 'PAST' && (a.status === 'CONFIRMED' || a.status === 'PENDING') && <StatusBadge status="PAST" label="Past" />}
                </h2>
                <p className="font-medium">
                  {longDay(a.start)}, {timeRange(a.start, a.end)}
                </p>
                <p className="text-muted">
                  {a.number} · requested {formatDate(a.createdAt)}
                </p>
                {a.reason && <p className="text-muted">“{a.reason}”</p>}
                {a.awaitingCustomer && <p className="text-[var(--preparing)]">Waiting for the customer to accept the time you proposed.</p>}
                {a.status === 'PENDING' && !a.awaitingCustomer && a.expiresAt && a.phase === 'UPCOMING' && <p className="text-muted">Expires {formatDate(a.expiresAt)} if unanswered</p>}
                {a.lateCancel && <p className="font-medium text-bad">Cancelled late</p>}
                {a.status === 'CANCELLED' && (
                  <p className="font-medium text-bad">
                    Cancelled by {a.cancelledBy === a.customerUsername ? 'the customer' : a.cancelledBy}
                    {a.cancelReason && `: ${a.cancelReason}`}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 self-center">
                {a.canConfirm && (
                  <Button compact loading={confirm.isPending && confirm.variables === a.id} onClick={() => confirm.mutate(a.id)} aria-label={`Confirm ${a.number}`}>
                    Confirm
                  </Button>
                )}
                {a.canRecordOutcome && a.status !== 'COMPLETED' && (
                  <Button compact onClick={() => void record(a, 'COMPLETED')} aria-label={`Attended ${a.number}`}>
                    Attended
                  </Button>
                )}
                {a.canRecordOutcome && a.status !== 'NO_SHOW' && (
                  <Button compact variant="secondary" onClick={() => void record(a, 'NO_SHOW')} aria-label={`No-show ${a.number}`}>
                    No-show
                  </Button>
                )}
                {a.canReschedule && (
                  <Button compact variant="secondary" onClick={() => setMoving(a)} aria-label={`Move ${a.number}`}>
                    Move
                  </Button>
                )}
                {(a.status === 'PENDING' || a.status === 'CONFIRMED') && a.phase !== 'PAST' && (
                  <Button compact variant="secondary" onClick={() => setCancelling(a)} aria-label={`Cancel ${a.number}`}>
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
      {cancelling && <CancelModal appointment={cancelling} onClose={() => setCancelling(null)} />}
      {moving && <MoveModal appointment={moving} asProvider onClose={() => setMoving(null)} />}
    </>
  )
}
