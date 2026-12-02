import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { leaveApi, PAGE_SIZE } from '../api/endpoints'
import type { Balance, Leave, LeaveStatus } from '../api/types'
import { useToast } from '../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, SelectField, StatusBadge } from '../components/ui'
import { formatRange, toIso } from '../dates'
import { formatDate, isUpcoming, plural, yearWindow } from '../format'
import { LeaveFormModal } from './LeaveFormModal'

type Filter = LeaveStatus | ''

const filters: { value: Filter; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

function BalanceCard({ b }: { b: Balance }) {
  const share = (n: number) => (b.allocated === 0 ? 0 : Math.min(100, (n / b.allocated) * 100))
  return (
    <li className="card p-4">
      <h3 className="text-sm font-medium text-muted">{b.label}</h3>
      {b.tracked ? (
        <>
          <p className="font-display text-3xl font-medium">
            {b.available} <span className="font-sans text-sm font-normal text-muted">of {b.allocated} left</span>
          </p>
          <div className="mt-2 flex h-1.5 bg-sunken" aria-hidden="true">
            <div className="bg-accent" style={{ width: `${share(b.used)}%` }} />
            <div className="bg-[var(--preparing)]" style={{ width: `${share(b.pending)}%` }} />
          </div>
          <p className="mt-1.5 text-[0.8125rem] text-muted">
            {b.used} used{b.pending > 0 && `, ${b.pending} requested`}
          </p>
        </>
      ) : (
        <>
          <p className="font-display text-3xl font-medium">No limit</p>
          <p className="mt-1.5 text-[0.8125rem] text-muted">Not deducted from a balance</p>
        </>
      )}
    </li>
  )
}

export function MyLeavePage() {
  const [today] = useState(() => new Date())
  const window = yearWindow(today)
  const [year, setYear] = useState(String(window.current))
  const [status, setStatus] = useState<Filter>('')
  const [type, setType] = useState('')
  const [creating, setCreating] = useState(false)
  const [toCancel, setToCancel] = useState<Leave | null>(null)

  const balance = useQuery({ queryKey: ['leave', 'balance', Number(year)], queryFn: () => leaveApi.balance(Number(year)) })
  const types = useQuery({ queryKey: ['leave', 'types'], queryFn: leaveApi.types, staleTime: Infinity })
  const list = useInfiniteQuery({
    queryKey: ['leave', 'mine', status, type],
    queryFn: ({ pageParam }) => leaveApi.mine({ status: status || undefined, type: type || undefined }, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []
  const todayIso = toIso(today)
  // the server sends the latest dates first; what is ahead reads better soonest first
  const upcoming = items.filter((l) => isUpcoming(l, todayIso)).reverse()
  const history = items.filter((l) => !isUpcoming(l, todayIso))
  const filtered = status !== '' || type !== ''

  return (
    <>
      <PageHeader title="My leave" subtitle="Your balance and your requests." actions={<Button onClick={() => setCreating(true)}>Request leave</Button>} />

      <section aria-labelledby="balance">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 id="balance" className="font-display text-2xl font-medium">
            Balance
          </h2>
          <Segmented
            label="Balance year"
            value={year}
            options={[window.first, window.current, window.last].map((y) => ({ value: String(y), label: String(y) }))}
            onChange={setYear}
          />
        </div>
        {balance.isPending ? (
          <LoadingState />
        ) : balance.isError ? (
          <ErrorState message={errorMessage(balance.error)} onRetry={() => balance.refetch()} />
        ) : (
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {balance.data.map((b) => (
              <BalanceCard key={b.leaveType} b={b} />
            ))}
          </ul>
        )}
      </section>

      <div className="mb-4 mt-8 flex flex-wrap items-end justify-between gap-4">
        <Segmented label="Filter by status" value={status} options={filters} onChange={setStatus} className="flex-wrap" />
        <div className="w-52">
          <SelectField label="Leave type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All leave types</option>
            {(types.data ?? []).map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={filtered ? 'No requests match your filters' : 'You haven’t requested any leave yet'} />
      ) : (
        <div className="space-y-6">
          <LeaveGroup title="Upcoming" items={upcoming} onCancel={setToCancel} todayIso={todayIso} />
          <LeaveGroup title="History" items={history} onCancel={setToCancel} todayIso={todayIso} />
        </div>
      )}
      {list.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}

      {creating && <LeaveFormModal onClose={() => setCreating(false)} />}
      {toCancel && <CancelModal leave={toCancel} onClose={() => setToCancel(null)} />}
    </>
  )
}

function LeaveGroup({ title, items, onCancel, todayIso }: { title: string; items: Leave[]; onCancel: (l: Leave) => void; todayIso: string }) {
  if (items.length === 0) return null
  const canCancel = (l: Leave) => l.status === 'PENDING' || (l.status === 'APPROVED' && l.startDate > todayIso)
  return (
    <section aria-label={title}>
      <h2 className="mb-2 font-display text-2xl font-medium">{title}</h2>
      <ul className="card divide-y divide-line">
        {items.map((l) => (
          <li key={l.id} className="flex flex-wrap items-start gap-3 p-4">
            <div className="min-w-0 flex-1 basis-60 space-y-0.5">
              <h3 className="flex flex-wrap items-center gap-3 text-lg font-semibold">
                {formatRange(l.startDate, l.endDate)} <StatusBadge status={l.status} />
              </h3>
              <p className="font-medium">
                {l.leaveTypeLabel}, {plural(l.days, 'working day')}
              </p>
              <p className="text-muted">{l.reason}</p>
              {l.decidedBy && (
                <p className="text-sm text-muted">
                  {l.status === 'REJECTED' ? 'Rejected' : 'Approved'} by {l.decidedByName ?? l.decidedBy} on {formatDate(l.decidedAt)}
                </p>
              )}
              {l.decisionNote && <p className="border-l-2 border-line-strong pl-3">“{l.decisionNote}”</p>}
              {l.cancelledAt && <p className="text-sm text-muted">Cancelled on {formatDate(l.cancelledAt)}</p>}
            </div>
            {canCancel(l) && (
              <Button variant="secondary" compact onClick={() => onCancel(l)} aria-label={`Cancel leave for ${formatRange(l.startDate, l.endDate)}`}>
                Cancel leave
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function CancelModal({ leave, onClose }: { leave: Leave; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const cancel = useMutation({
    mutationFn: () => leaveApi.cancel(leave.id),
    onSuccess: () => toast.success('Leave request cancelled'),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => {
      onClose()
      return queryClient.invalidateQueries()
    },
  })
  const range = formatRange(leave.startDate, leave.endDate)
  return (
    <Modal title="Cancel this leave?" onClose={onClose} dismissOnBackdrop>
      <p className="text-muted">
        {leave.status === 'APPROVED'
          ? `Your approved leave (${range}) will be cancelled and the ${plural(leave.days, 'day')} returned to your balance.`
          : `Your request for ${range} will be withdrawn.`}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
          Keep it
        </Button>
        <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
          Yes, cancel it
        </Button>
      </div>
    </Modal>
  )
}
