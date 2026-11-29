import type { Order } from '../api/types'
import { formatClock } from '../format'

const steps = [
  { key: 'PLACED', label: 'Placed', at: (o: Order) => o.createdAt },
  { key: 'ACCEPTED', label: 'Accepted', at: (o: Order) => o.acceptedAt },
  { key: 'PREPARING', label: 'Preparing', at: (o: Order) => o.preparingAt },
  { key: 'READY', label: 'Ready', at: (o: Order) => o.readyAt },
  { key: 'DELIVERED', label: 'Delivered', at: (o: Order) => o.deliveredAt },
] as const

/** Five steps from placed to delivered, filled up to the current one, with the time each step happened. */
export function OrderProgress({ order }: { order: Order }) {
  if (order.status === 'CANCELLED') {
    return (
      <p className="text-[0.9375rem] font-medium text-bad">
        Cancelled by {order.cancelledBy === order.customerUsername ? 'you' : 'the restaurant'}
        {order.cancelReason && `: ${order.cancelReason}`}
      </p>
    )
  }
  const current = steps.findIndex((s) => s.key === order.status)
  return (
    <ol className="grid grid-cols-5" aria-label={`Order progress: ${steps[current]?.label ?? ''}`}>
      {steps.map((s, i) => {
        const done = i <= current
        const at = s.at(order)
        return (
          <li key={s.key} className="min-w-0 text-center" aria-current={i === current ? 'step' : undefined}>
            <div className="relative flex items-center justify-center">
              {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-1/2 h-0.5 w-full -translate-y-1/2 ${i <= current ? 'bg-accent' : 'bg-line'}`} />}
              <span className={`relative grid size-6 place-items-center text-xs font-semibold ${done ? 'bg-accent text-accent-ink' : 'border border-line-strong bg-surface text-muted'}`} style={{ borderRadius: '999px' }}>
                {done ? '✓' : i + 1}
              </span>
            </div>
            <p className={`mt-1.5 text-[0.8125rem] ${i === current ? 'font-semibold text-ink' : 'text-muted'}`}>{s.label}</p>
            <p className="min-h-4 text-[0.8125rem] text-muted">{at && done ? formatClock(at) : ''}</p>
          </li>
        )
      })}
    </ol>
  )
}
