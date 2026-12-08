import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { loanApi, PAGE_SIZE } from '../../api/endpoints'
import type { Loan } from '../../api/types'
import { BookCover } from '../../components/BookCover'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, StatusBadge } from '../../components/ui'
import { formatDate, formatDay, formatMoney, plural } from '../../format'

function LoanRow({ loan, onCancel }: { loan: Loan; onCancel?: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-4 p-4">
      <BookCover title={loan.bookTitle} author={loan.bookAuthor} category={loan.category} className="hidden h-24 w-16 shrink-0 sm:flex" />
      <div className="min-w-0 flex-1 basis-60 space-y-0.5">
        <h3 className="flex flex-wrap items-center gap-3 font-display text-xl font-medium">
          {loan.bookTitle} <StatusBadge status={loan.overdue ? 'OVERDUE' : loan.status} />
        </h3>
        <p>{loan.bookAuthor}</p>
        {loan.status === 'RESERVED' && <p className="text-muted">Reserved {formatDate(loan.reservedAt)}. Collect it from the desk.</p>}
        {loan.status === 'ISSUED' && loan.dueDate && (
          <p className={loan.overdue ? 'font-semibold text-bad' : 'font-medium'}>
            {loan.overdue ? `${plural(loan.daysOverdue, 'day')} overdue (due ${formatDay(loan.dueDate)}). Fine so far ${formatMoney(loan.fine)}.` : `Due ${formatDay(loan.dueDate)}`}
          </p>
        )}
        {loan.status === 'RETURNED' && (
          <p className="text-muted">
            Returned {formatDate(loan.returnedAt)}
            {loan.fine > 0 && `. A fine of ${formatMoney(loan.fine)} was charged.`}
          </p>
        )}
        {loan.status === 'CANCELLED' && (
          <p className="text-muted">
            Cancelled by {loan.cancelledBy === loan.memberUsername ? 'you' : 'the library desk'}
            {loan.cancelReason && `: ${loan.cancelReason}`}
          </p>
        )}
      </div>
      {onCancel && (
        <Button variant="secondary" compact onClick={onCancel} aria-label={`Cancel reservation for ${loan.bookTitle}`}>
          Cancel reservation
        </Button>
      )}
    </li>
  )
}

export function ShelfPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [cancelling, setCancelling] = useState<Loan | null>(null)
  const active = useQuery({ queryKey: ['loans', 'mine', 'active'], queryFn: () => loanApi.mine('active') })
  const history = useInfiniteQuery({
    queryKey: ['loans', 'mine', 'history'],
    queryFn: ({ pageParam }) => loanApi.mine('history', pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
  })

  const cancel = useMutation({
    mutationFn: (l: Loan) => loanApi.cancel(l.id),
    onSuccess: (l) => toast.success(`Reservation for “${l.bookTitle}” cancelled`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => {
      setCancelling(null)
      queryClient.invalidateQueries()
    },
  })

  if (active.isPending) return <LoadingState />
  if (active.isError) return <ErrorState message={errorMessage(active.error)} onRetry={() => active.refetch()} />

  const out = active.data.filter((l) => l.status === 'ISSUED').sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  const reserved = active.data.filter((l) => l.status === 'RESERVED')
  const owed = out.reduce((sum, l) => sum + l.fine, 0)
  const past = history.data?.pages.flat() ?? []

  return (
    <>
      <PageHeader title="My shelf" subtitle="What you have, what is waiting for you and what you have read." />

      {out.some((l) => l.overdue) && (
        <p role="alert" className="mb-6 border border-bad bg-bad-soft p-4 font-medium text-bad">
          You have overdue books. Return them to stop the fine growing (now {formatMoney(owed)}). You cannot reserve more books until then.
        </p>
      )}

      <section aria-labelledby="out" className="mb-8">
        <h2 id="out" className="mb-2 font-display text-2xl font-medium">
          On loan ({out.length})
        </h2>
        {out.length === 0 ? (
          <EmptyState
            title="Nothing on loan"
            action={
              <Link to="/catalogue" className="btn btn-secondary">
                Browse the catalogue
              </Link>
            }
          />
        ) : (
          <ul className="card divide-y divide-line">
            {out.map((l) => (
              <LoanRow key={l.id} loan={l} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="reserved" className="mb-8">
        <h2 id="reserved" className="mb-2 font-display text-2xl font-medium">
          Reserved ({reserved.length})
        </h2>
        {reserved.length === 0 ? (
          <p className="text-muted">No reservations waiting at the desk.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {reserved.map((l) => (
              <LoanRow key={l.id} loan={l} onCancel={() => setCancelling(l)} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history">
        <h2 id="history" className="mb-2 font-display text-2xl font-medium">
          History
        </h2>
        {history.isPending ? (
          <LoadingState />
        ) : history.isError ? (
          <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} />
        ) : past.length === 0 ? (
          <p className="text-muted">Returned and cancelled books show up here.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {past.map((l) => (
              <LoanRow key={l.id} loan={l} />
            ))}
          </ul>
        )}
        {history.hasNextPage && (
          <div className="mt-6 flex justify-center">
            <Button variant="secondary" loading={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>
              Show more
            </Button>
          </div>
        )}
      </section>

      {cancelling && (
        <Modal title="Cancel this reservation?" onClose={() => setCancelling(null)} dismissOnBackdrop>
          <p className="text-muted">The copy of “{cancelling.bookTitle}” goes back on the shelf for other members.</p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setCancelling(null)} disabled={cancel.isPending}>
              Keep it
            </Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate(cancelling)}>
              Cancel reservation
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
