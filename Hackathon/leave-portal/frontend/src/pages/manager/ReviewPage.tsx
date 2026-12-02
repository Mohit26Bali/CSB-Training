import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { leaveApi, managerApi, PAGE_SIZE } from '../../api/endpoints'
import type { Leave, LeaveStatus, ReviewContext } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, Segmented, SelectField, StatusBadge, TextAreaField } from '../../components/ui'
import { formatRange } from '../../dates'
import { awayList, formatDate, plural } from '../../format'
import { useDebounced } from '../../hooks'

type Filter = LeaveStatus | ''

const filters: { value: Filter; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: '', label: 'All' },
]

/** What a manager needs in order to decide: what it does to the balance, and who else is already away. */
function Context({ leave, review }: { leave: Leave; review: ReviewContext }) {
  const short = review.remainingAfter !== null && review.remainingAfter < 0
  return (
    <div className="mt-2 space-y-1 border-l-2 border-accent bg-accent-soft p-3">
      <p className={short ? 'font-semibold text-bad' : ''}>
        {review.remaining === null
          ? `${leave.leaveTypeLabel} has no limit.`
          : `${plural(review.remaining, 'day')} of ${leave.leaveTypeLabel.toLowerCase()} left, ${review.remainingAfter} after this.`}
      </p>
      <p className={review.alsoAway.length > 0 ? 'font-semibold' : ''}>
        {review.alsoAway.length === 0 ? 'Nobody else has approved leave on these dates.' : `Also away then: ${awayList(review.alsoAway)}.`}
      </p>
    </div>
  )
}

export function ReviewPage() {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<Filter>('PENDING')
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [selected, setSelected] = useState<number[]>([])
  const [bulkBusy, setBulkBusy] = useState(false)
  const [toReject, setToReject] = useState<Leave | null>(null)

  const types = useQuery({ queryKey: ['leave', 'types'], queryFn: leaveApi.types, staleTime: Infinity })
  const list = useInfiniteQuery({
    queryKey: ['manager', 'leave', status, type, q],
    queryFn: ({ pageParam }) => managerApi.list({ status: status || undefined, type: type || undefined, search: q || undefined }, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []
  const mayDecide = (l: Leave) => l.status === 'PENDING' && l.employeeUsername !== user?.username
  const decidable = items.filter(mayDecide).map((l) => l.id)
  const chosen = selected.filter((id) => decidable.includes(id))

  const approve = useMutation({
    mutationFn: (id: number) => managerApi.approve(id),
    onSuccess: (l) => toast.success(`Approved ${plural(l.days, 'day')} for ${l.employeeName}`),
    onError: (err) => toast.error(errorMessage(err)),
    // refresh even on failure: a conflict usually means something changed since the list loaded
    onSettled: () => queryClient.invalidateQueries(),
  })

  // One at a time: each approval takes that employee's lock, and one refusal must not stop the rest.
  async function approveSelected() {
    setBulkBusy(true)
    let done = 0
    const failures: string[] = []
    for (const id of chosen) {
      try {
        await managerApi.approve(id)
        done++
      } catch (err) {
        failures.push(errorMessage(err))
      }
    }
    setBulkBusy(false)
    setSelected([])
    queryClient.invalidateQueries()
    if (done > 0) toast.success(`${plural(done, 'request')} approved`)
    if (failures.length > 0) toast.error(`${plural(failures.length, 'request')} could not be approved: ${failures[0]}`)
  }

  const reset = (change: () => void) => {
    setSelected([])
    change()
  }

  return (
    <>
      <PageHeader title="Review requests" subtitle="Approving a request deducts the days from the employee’s balance." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <Segmented label="Filter by status" value={status} options={filters} onChange={(v) => reset(() => setStatus(v))} className="flex-wrap" />
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-60">
            <Field label="Search" type="search" placeholder="Employee or reason" value={search} onChange={(e) => reset(() => setSearch(e.target.value))} />
          </div>
          <div className="w-48">
            <SelectField label="Leave type" value={type} onChange={(e) => reset(() => setType(e.target.value))}>
              <option value="">All leave types</option>
              {(types.data ?? []).map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
      </div>

      {decidable.length > 1 && (
        <div className="card sticky top-16 z-20 mb-4 flex flex-wrap items-center gap-3 p-3 lg:top-0" role="region" aria-label="Approve several">
          <Button variant="secondary" compact onClick={() => setSelected(chosen.length === decidable.length ? [] : decidable)}>
            {chosen.length === decidable.length ? 'Clear selection' : `Select all ${decidable.length}`}
          </Button>
          <Button compact disabled={chosen.length === 0} loading={bulkBusy} onClick={approveSelected}>
            Approve selected{chosen.length > 0 ? ` (${chosen.length})` : ''}
          </Button>
        </div>
      )}

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={type || search ? 'No requests match your filters' : status === 'PENDING' ? 'No requests waiting' : 'Nothing to show'}
          hint={status === 'PENDING' && !type && !search ? 'New leave requests will appear here.' : undefined}
        />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((l) => {
            const own = l.employeeUsername === user?.username
            const range = formatRange(l.startDate, l.endDate)
            return (
              <li key={l.id} className="flex flex-wrap items-start gap-3 p-4">
                {decidable.length > 1 &&
                  (mayDecide(l) ? (
                    <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                      <input
                        type="checkbox"
                        className="size-5 accent-[var(--accent)]"
                        checked={chosen.includes(l.id)}
                        onChange={(e) => setSelected((s) => (e.target.checked ? [...s, l.id] : s.filter((id) => id !== l.id)))}
                      />
                      <span className="sr-only">
                        Select {l.employeeName}, {range}
                      </span>
                    </label>
                  ) : (
                    <span className="block size-11 shrink-0" aria-hidden="true" />
                  ))}
                <div className="min-w-0 flex-1 basis-60 space-y-0.5">
                  <h2 className="flex flex-wrap items-center gap-3 text-lg font-semibold">
                    {l.employeeName} <StatusBadge status={l.status} />
                  </h2>
                  <p className="font-medium">
                    {range} · {l.leaveTypeLabel}, {plural(l.days, 'working day')}
                  </p>
                  <p className="text-muted">{l.reason}</p>
                  <p className="text-sm text-muted">Requested {formatDate(l.submittedAt)}</p>
                  {l.review && <Context leave={l} review={l.review} />}
                  {l.decidedBy && (
                    <p className="text-sm text-muted">
                      {l.status === 'REJECTED' ? 'Rejected' : 'Approved'} by {l.decidedByName ?? l.decidedBy} on {formatDate(l.decidedAt)}
                    </p>
                  )}
                  {l.decisionNote && <p className="border-l-2 border-line-strong pl-3">“{l.decisionNote}”</p>}
                  {l.cancelledAt && <p className="text-sm text-muted">Cancelled by the employee on {formatDate(l.cancelledAt)}</p>}
                </div>
                {l.status === 'PENDING' &&
                  (own ? (
                    <p className="max-w-56 self-center text-muted">Your own request: another manager must decide it.</p>
                  ) : (
                    <div className="flex gap-2 self-center">
                      <Button compact loading={approve.isPending && approve.variables === l.id} disabled={approve.isPending || bulkBusy} onClick={() => approve.mutate(l.id)} aria-label={`Approve ${l.employeeName}, ${range}`}>
                        Approve
                      </Button>
                      <Button compact variant="secondary" disabled={approve.isPending || bulkBusy} onClick={() => setToReject(l)} aria-label={`Reject ${l.employeeName}, ${range}`}>
                        Reject
                      </Button>
                    </div>
                  ))}
              </li>
            )
          })}
        </ul>
      )}
      {list.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {toReject && <RejectModal leave={toReject} onClose={() => setToReject(null)} />}
    </>
  )
}

function RejectModal({ leave, onClose }: { leave: Leave; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const reject = useMutation({
    mutationFn: () => managerApi.reject(leave.id, note),
    onSuccess: () => {
      toast.success(`Rejected ${leave.employeeName}’s request`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(err instanceof ApiError ? (err.fieldErrors.note ?? err.message) : errorMessage(err))
      if (err instanceof ApiError && err.status === 409) queryClient.invalidateQueries()
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    reject.mutate()
  }

  return (
    <Modal title="Reject this request?" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-muted">
          {leave.employeeName} asked for {plural(leave.days, 'day')} of {leave.leaveTypeLabel.toLowerCase()} ({formatRange(leave.startDate, leave.endDate)}).
        </p>
        <TextAreaField label="Message to the employee (optional)" maxLength={255} placeholder="For example: please pick dates after the release" value={note} onChange={(e) => setNote(e.target.value)} error={error ?? undefined} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={reject.isPending}>
            Back
          </Button>
          <Button type="submit" variant="danger" loading={reject.isPending}>
            Reject request
          </Button>
        </div>
      </form>
    </Modal>
  )
}
