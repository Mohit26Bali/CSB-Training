import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { customerApi, PAGE_SIZE } from '../../api/endpoints'
import type { Order } from '../../api/types'
import { OrderProgress } from '../../components/OrderProgress'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, StatusBadge, TextAreaField } from '../../components/ui'
import { formatDate, formatMoney } from '../../format'

type Scope = 'active' | 'past'

const scopes: { value: Scope; label: string }[] = [
  { value: 'active', label: 'On its way' },
  { value: 'past', label: 'Past orders' },
]

export function OrdersPage() {
  const [scope, setScope] = useState<Scope>('active')
  // Active orders are few, so they are loaded together and refresh themselves. Past orders pile up, so they load a page at a time.
  const active = useQuery({
    queryKey: ['orders', 'mine', 'active'],
    queryFn: () => customerApi.mine('active'),
    placeholderData: (previous) => previous,
    refetchInterval: 15_000,
    enabled: scope === 'active',
  })
  const past = useInfiniteQuery({
    queryKey: ['orders', 'mine', 'past'],
    queryFn: ({ pageParam }) => customerApi.mine('past', pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    enabled: scope === 'past',
  })
  const list = scope === 'active' ? active : past
  const orders = (scope === 'active' ? active.data : past.data?.pages.flat()) ?? []
  const [cancelling, setCancelling] = useState<Order | null>(null)

  return (
    <>
      <PageHeader
        title="My orders"
        subtitle="Orders that are on their way refresh by themselves."
        actions={
          <Link to="/menu" className="btn btn-primary">
            Order food
          </Link>
        }
      />
      <Segmented label="Which orders" value={scope} options={scopes} onChange={setScope} className="mb-5 border-b border-line" />

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : orders.length === 0 ? (
        <EmptyState
          title={scope === 'active' ? 'No order on its way' : 'No past orders yet'}
          action={
            <Link to="/menu" className="btn btn-secondary">
              Browse the menu
            </Link>
          }
        />
      ) : (
        <ul className="space-y-4">
          {orders.map((o) => (
            <li key={o.id} className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-muted">
                    {o.number} · {formatDate(o.createdAt)}
                  </p>
                  <h2 className="mt-1 flex flex-wrap items-center gap-3 text-xl font-semibold">
                    {formatMoney(o.total)} <StatusBadge status={o.status} />
                  </h2>
                </div>
                {o.canCancel && (
                  <Button variant="secondary" compact onClick={() => setCancelling(o)} aria-label={`Cancel order ${o.number}`}>
                    Cancel order
                  </Button>
                )}
              </div>
              <div className="my-5">
                <OrderProgress order={o} />
              </div>
              <ul className="divide-y divide-line border-y border-line">
                {o.lines.map((l) => (
                  <li key={l.menuItemId} className="flex justify-between gap-3 py-2">
                    <span>
                      {l.quantity} × {l.name}
                    </span>
                    <span className="text-muted">{formatMoney(l.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-0.5 text-muted">
                <div className="flex justify-between">
                  <dt>Tax</dt>
                  <dd>{formatMoney(o.tax)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Delivery</dt>
                  <dd>{o.deliveryFee === 0 ? 'Free' : formatMoney(o.deliveryFee)}</dd>
                </div>
              </dl>
              <p className="mt-4 text-muted">Delivering to {o.address}</p>
              {o.notes && <p className="text-muted">Your note: “{o.notes}”</p>}
            </li>
          ))}
        </ul>
      )}
      {scope === 'past' && past.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={past.isFetchingNextPage} onClick={() => past.fetchNextPage()}>
            Show older orders
          </Button>
        </div>
      )}
      {cancelling && <CancelModal order={cancelling} onClose={() => setCancelling(null)} />}
    </>
  )
}

function CancelModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const cancel = useMutation({
    mutationFn: () => customerApi.cancel(order.id, reason),
    onSuccess: (o) => {
      toast.success(`${o.number} is cancelled`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  return (
    <Modal title={`Cancel ${order.number}?`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">You can cancel until the kitchen accepts the order. Nothing is charged: you pay on delivery.</p>
        <TextAreaField label="Reason (optional)" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            Keep order
          </Button>
          <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel order
          </Button>
        </div>
      </div>
    </Modal>
  )
}
