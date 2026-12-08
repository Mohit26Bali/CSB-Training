import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { librarianApi, PAGE_SIZE, type DeskView } from '../../api/endpoints'
import type { Loan } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { formatDate, formatDay, formatMoney, plural, waitingText } from '../../format'
import { useDebounced } from '../../hooks'

const views: { value: DeskView; label: string }[] = [
  { value: 'handover', label: 'To hand over' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'onloan', label: 'On loan' },
  { value: 'returned', label: 'Returned' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
]

export function LoansPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [view, setView] = useState<DeskView>('handover')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [returning, setReturning] = useState<Loan | null>(null)
  const [releasing, setReleasing] = useState<Loan | null>(null)

  const list = useInfiniteQuery({
    queryKey: ['librarian', 'loans', view, q],
    queryFn: ({ pageParam }) => librarianApi.loans({ view, search: q, page: pageParam, size: PAGE_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []

  const issue = useMutation({
    mutationFn: (l: Loan) => librarianApi.issue(l.id),
    onSuccess: (l) => toast.success(`Issued “${l.bookTitle}” to ${l.memberName}, due ${formatDay(l.dueDate!)}`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(),
  })
  const giveBack = useMutation({
    mutationFn: (l: Loan) => librarianApi.giveBack(l.id),
    onSuccess: (l) => toast.success(l.fine > 0 ? `Returned. A fine of ${formatMoney(l.fine)} is recorded` : `“${l.bookTitle}” is back on the shelf`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => {
      setReturning(null)
      queryClient.invalidateQueries()
    },
  })

  return (
    <>
      <PageHeader title="Reservations and loans" subtitle="Hand over reserved books, release stale reservations and take returns." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <Segmented label="Which loans" value={view} options={views} onChange={setView} className="flex-wrap" />
        <div className="w-64 max-w-full">
          <Field label="Search" type="search" placeholder="Member or book" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={search ? 'Nothing matches your search' : view === 'handover' ? 'No reservations waiting' : view === 'overdue' ? 'Nothing is overdue' : 'Nothing to show'} />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((l) => (
            <li key={l.id} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1 basis-64 space-y-0.5">
                <h2 className="flex flex-wrap items-center gap-3 text-lg font-semibold">
                  {l.bookTitle} <StatusBadge status={l.overdue ? 'OVERDUE' : l.status} />
                </h2>
                <p>
                  {l.memberName} <span className="text-muted">({l.memberUsername})</span>
                </p>
                <p className="text-muted">
                  Reserved {formatDate(l.reservedAt)}
                  {l.issuedAt && `, issued ${formatDate(l.issuedAt)} by ${l.issuedBy}`}
                  {l.dueDate && l.status === 'ISSUED' && `, due ${formatDay(l.dueDate)}`}
                  {l.returnedAt && `, returned ${formatDate(l.returnedAt)}`}
                  {l.status === 'RETURNED' && l.fine > 0 && `, fine ${formatMoney(l.fine)}`}
                </p>
                {l.status === 'RESERVED' && <p className={l.daysWaiting >= 3 ? 'font-semibold' : ''}>Waiting {waitingText(l.daysWaiting)}</p>}
                {l.memberHasOverdue && <p className="font-semibold text-bad">This member has a book overdue.</p>}
                {l.overdue && (
                  <p className="font-semibold text-bad">
                    {plural(l.daysOverdue, 'day')} late, fine {formatMoney(l.fine)}
                  </p>
                )}
                {l.status === 'CANCELLED' && (
                  <p className="text-muted">
                    Cancelled by {l.cancelledBy === l.memberUsername ? 'the member' : l.cancelledBy}
                    {l.cancelReason && `: ${l.cancelReason}`}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 self-center">
                {l.status === 'RESERVED' && (
                  <>
                    <Button compact loading={issue.isPending && issue.variables?.id === l.id} disabled={issue.isPending} onClick={() => issue.mutate(l)} aria-label={`Issue ${l.bookTitle} to ${l.memberName}`}>
                      Issue
                    </Button>
                    <Button compact variant="secondary" onClick={() => setReleasing(l)} aria-label={`Cancel the reservation of ${l.bookTitle} for ${l.memberName}`}>
                      Cancel
                    </Button>
                  </>
                )}
                {l.status === 'ISSUED' && (
                  <Button compact variant={l.overdue ? 'danger' : 'primary'} onClick={() => setReturning(l)} aria-label={`Take return of ${l.bookTitle} from ${l.memberName}`}>
                    Take return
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

      {returning && (
        <Modal title="Take this book back?" onClose={() => setReturning(null)} dismissOnBackdrop>
          <p className="text-muted">
            “{returning.bookTitle}” from {returning.memberName}.
            {returning.fine > 0 && ` It is ${plural(returning.daysOverdue, 'day')} late: a fine of ${formatMoney(returning.fine)} will be recorded.`}
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setReturning(null)} disabled={giveBack.isPending}>
              Not yet
            </Button>
            <Button loading={giveBack.isPending} onClick={() => giveBack.mutate(returning)}>
              Take return
            </Button>
          </div>
        </Modal>
      )}
      {releasing && <ReleaseModal loan={releasing} onClose={() => setReleasing(null)} />}
    </>
  )
}

function ReleaseModal({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const release = useMutation({
    mutationFn: () => librarianApi.cancel(loan.id, reason),
    onSuccess: (l) => {
      toast.success(`Reservation for “${l.bookTitle}” cancelled and the copy is free`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })
  return (
    <Modal title="Cancel this reservation?" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">
          “{loan.bookTitle}” for {loan.memberName}, waiting {waitingText(loan.daysWaiting)}. The member sees your reason.
        </p>
        <TextAreaField label="Reason (optional)" rows={2} maxLength={300} placeholder="For example: not collected within a week" value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={release.isPending}>
            Keep it
          </Button>
          <Button variant="danger" loading={release.isPending} onClick={() => release.mutate()}>
            Cancel reservation
          </Button>
        </div>
      </div>
    </Modal>
  )
}
