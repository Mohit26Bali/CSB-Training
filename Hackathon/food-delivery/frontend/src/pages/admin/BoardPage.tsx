import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { Order, OrderStatus } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { config } from '../../config'
import { ageLabel, ageTone, formatDate, formatMoney, minutesSince, type AgeTone } from '../../format'
import { useDebounced, useNow } from '../../hooks'

const columns: { status: OrderStatus; title: string; action: string; color: string }[] = [
  { status: 'PLACED', title: 'New', action: 'Accept order', color: 'var(--new)' },
  { status: 'ACCEPTED', title: 'Accepted', action: 'Start preparing', color: 'var(--accepted)' },
  { status: 'PREPARING', title: 'Preparing', action: 'Mark ready', color: 'var(--preparing)' },
  { status: 'READY', title: 'Ready', action: 'Mark delivered', color: 'var(--ready)' },
]

type View = 'live' | 'DELIVERED' | 'CANCELLED'

const views: { value: View; label: string }[] = [
  { value: 'live', label: 'Live board' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

const quickReasons = ['Out of stock', 'Kitchen is closing', 'Cannot deliver to that address']

const toneClass: Record<AgeTone, string> = {
  ok: 'text-muted',
  warn: 'bg-[var(--preparing-soft)] px-2 py-0.5 text-[var(--preparing)]',
  late: 'bg-bad-soft px-2 py-0.5 text-bad',
}

/** How long the order has been open. Colour is only a hint: the words say it too. */
function Age({ order, now }: { order: Order; now: number }) {
  const minutes = minutesSince(order.createdAt, now)
  const tone = ageTone(minutes, config.kitchen.warnAfterMinutes, config.kitchen.lateAfterMinutes)
  return (
    <span className={`whitespace-nowrap text-[0.8125rem] font-medium ${toneClass[tone]}`} title={`Placed ${formatDate(order.createdAt)}`}>
      {ageLabel(minutes)}
      {tone === 'late' ? ' · late' : tone === 'warn' ? ' · waiting' : ''}
    </span>
  )
}

export function BoardPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [view, setView] = useState<View>('live')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [cancelling, setCancelling] = useState<Order | null>(null)
  const now = useNow()

  // The live board asks the server for open orders only (a few dozen at most), so each refresh stays small however many orders were ever placed.
  const live = useQuery({
    queryKey: ['admin', 'orders', 'live', q],
    queryFn: () => adminApi.orders({ scope: 'open', search: q }),
    placeholderData: (previous) => previous,
    refetchInterval: 10_000,
    enabled: view === 'live',
  })
  // Delivered and cancelled orders are history: a page at a time, on request.
  const history = useInfiniteQuery({
    queryKey: ['admin', 'orders', 'history', view, q],
    queryFn: ({ pageParam }) => adminApi.orders({ status: view === 'live' ? undefined : view, search: q, page: pageParam, size: PAGE_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
    enabled: view !== 'live',
  })
  const list = view === 'live' ? live : history
  const orders = (view === 'live' ? live.data : history.data?.pages.flat()) ?? []

  const advance = useMutation({
    mutationFn: (o: Order) => adminApi.setStatus(o.id, o.nextStatus as OrderStatus),
    onSuccess: (o) => {
      toast.success(`${o.number} is now ${o.status.toLowerCase()}`)
      queryClient.invalidateQueries()
    },
    onError: (err) => {
      toast.error(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">Orders</h1>
          <p className="text-muted">Move each order one step at a time. The board refreshes every few seconds.</p>
        </div>
        <div className="w-full max-w-xs">
          <Field label="Find an order" type="search" placeholder="FD-1042, customer or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <Segmented label="Board or history" value={view} options={views} onChange={setView} className="mb-5 border-b border-line" />

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : view === 'live' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {columns.map((col) => {
            const inColumn = orders.filter((o) => o.status === col.status)
            return (
              <section key={col.status} aria-labelledby={`col-${col.status}`} className="min-w-0 bg-sunken p-3" style={{ borderTop: `3px solid ${col.color}` }}>
                <h2 id={`col-${col.status}`} className="mb-3 flex items-center justify-between px-1 font-semibold">
                  {col.title}
                  <span className="min-w-7 bg-surface px-2 py-0.5 text-center text-sm font-semibold">{inColumn.length}</span>
                </h2>
                <ul className="space-y-3">
                  {inColumn.length === 0 && <li className="px-1 py-6 text-center text-muted">Nothing here</li>}
                  {inColumn.map((o) => (
                    <li key={o.id} className="card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-lg font-semibold">{o.number}</p>
                        <Age order={o} now={now} />
                      </div>
                      <p className="text-ink">{o.customerName}</p>
                      <ul className="my-3 space-y-0.5">
                        {o.lines.map((l) => (
                          <li key={l.menuItemId}>
                            <span className="font-semibold">{l.quantity} ×</span> {l.name}
                          </li>
                        ))}
                      </ul>
                      {o.notes && <p className="mb-3 border-l-2 border-[var(--preparing)] bg-[var(--preparing-soft)] px-3 py-2 text-[var(--preparing)]">“{o.notes}”</p>}
                      <p className="mb-3 text-muted">
                        {formatMoney(o.total)} · {o.phone}
                      </p>
                      <div className="flex gap-2">
                        <Button compact className="flex-1" loading={advance.isPending && advance.variables?.id === o.id} onClick={() => advance.mutate(o)} aria-label={`${col.action}: ${o.number}`}>
                          {col.action}
                        </Button>
                        {col.status !== 'READY' && (
                          <Button compact variant="secondary" onClick={() => setCancelling(o)} aria-label={`Reject ${o.number}`}>
                            Reject
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState title={view === 'DELIVERED' ? 'Nothing delivered yet' : 'No cancelled orders'} />
      ) : (
        <ul className="card divide-y divide-line">
          {orders.map((o) => (
            <li key={o.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex flex-wrap items-center gap-3 font-semibold">
                  {o.number} <StatusBadge status={o.status} />
                </p>
                <p className="font-semibold">{formatMoney(o.total)}</p>
              </div>
              <p className="text-muted">
                {o.customerName} · {formatDate(o.createdAt)} · {o.itemCount} {o.itemCount === 1 ? 'item' : 'items'}
              </p>
              <p className="text-muted">{o.lines.map((l) => `${l.quantity} × ${l.name}`).join(', ')}</p>
              {o.status === 'CANCELLED' && (
                <p className="mt-1 font-medium text-bad">
                  Cancelled by {o.cancelledBy === o.customerUsername ? 'the customer' : o.cancelledBy}
                  {o.cancelReason && `: ${o.cancelReason}`}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {view !== 'live' && history.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>
            Show older orders
          </Button>
        </div>
      )}
      {cancelling && <RejectModal order={cancelling} onClose={() => setCancelling(null)} />}
    </>
  )
}

function RejectModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const reject = useMutation({
    mutationFn: () => adminApi.cancel(order.id, reason),
    onSuccess: (o) => {
      toast.success(`${o.number} is cancelled`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(err instanceof ApiError && err.fieldErrors.reason ? err.fieldErrors.reason : errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  return (
    <Modal title={`Reject ${order.number}?`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">
          {order.customerName} will see your reason. {order.lines.length} {order.lines.length === 1 ? 'dish' : 'dishes'}, {formatMoney(order.total)}.
        </p>
        <TextAreaField label="Reason for the customer" rows={2} maxLength={300} placeholder="Out of paneer, closing early" value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
          {quickReasons.map((r) => (
            <button key={r} type="button" onClick={() => setReason(r)} className="min-h-11 border border-line-strong bg-surface px-3 text-[0.9375rem] hover:bg-sunken" style={{ borderRadius: 'var(--r-ctl)' }}>
              {r}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={reject.isPending}>
            Keep order
          </Button>
          <Button variant="danger" loading={reject.isPending} onClick={() => reject.mutate()}>
            Reject order
          </Button>
        </div>
      </div>
    </Modal>
  )
}
