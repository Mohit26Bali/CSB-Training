import { Link } from 'react-router-dom'
import { useCart } from '../cart/cart'
import { describeChange } from '../cart/reconcile'
import { DELIVERY_FEE, FREE_DELIVERY_FROM, MIN_ORDER, totals } from '../pricing'
import { formatMoney } from '../format'
import { VegMark } from './DishPhoto'
import { Stepper } from './Stepper'
import { Button } from './ui'

/** Items, tax, delivery and the total. The server works the same sums out again when the order is placed. */
export function Summary({ subtotal }: { subtotal: number }) {
  const t = totals(subtotal)
  return (
    <dl className="space-y-1.5 border-t border-line pt-4">
      <div className="flex justify-between">
        <dt className="text-muted">Items</dt>
        <dd>{formatMoney(t.subtotal)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted">Tax (5%)</dt>
        <dd>{formatMoney(t.tax)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted">Delivery</dt>
        <dd>{t.deliveryFee === 0 ? 'Free' : formatMoney(t.deliveryFee)}</dd>
      </div>
      {t.deliveryFee > 0 && subtotal > 0 && (
        <p className="text-sm text-muted">
          Delivery is {formatMoney(DELIVERY_FEE)}, free from {formatMoney(FREE_DELIVERY_FROM)}.
        </p>
      )}
      <div className="flex justify-between border-t border-line pt-3 text-lg font-semibold">
        <dt>Total</dt>
        <dd>{formatMoney(t.total)}</dd>
      </div>
    </dl>
  )
}

/** What changed on the menu since the dishes were added to the cart (a new price, a dish sold out or back). Shown in the cart and at checkout. */
export function CartNotices() {
  const cart = useCart()
  if (cart.notices.length === 0) return null
  return (
    <div role="status" className="mb-4 border border-[var(--preparing)] bg-[var(--preparing-soft)] p-3 text-[var(--preparing)]">
      <p className="font-semibold">The menu changed since you added these dishes:</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {cart.notices.map((c) => (
          <li key={`${c.kind}-${c.id}`}>{describeChange(c, formatMoney)}</li>
        ))}
      </ul>
      <button type="button" className="mt-1 min-h-11 font-medium underline" onClick={cart.dismissNotices}>
        Got it
      </button>
    </div>
  )
}

/** The cart: the lines, what changed on the menu since they were added, the total and the way to checkout. */
export function CartPanel() {
  const cart = useCart()

  if (cart.lines.length === 0) {
    return (
      <div className="text-muted">
        <p>Nothing yet.</p>
        <p>Add a dish to start an order.</p>
      </div>
    )
  }

  const blocked = cart.hasUnavailable || cart.subtotal < MIN_ORDER

  return (
    <div>
      <CartNotices />

      <ul className="divide-y divide-line">
        {cart.lines.map((l) => (
          <li key={l.id} className={`flex items-center gap-3 py-3 ${l.unavailable ? 'opacity-75' : ''}`}>
            <div className="min-w-0 flex-1">
              <p className="flex items-start gap-2 font-medium leading-snug text-ink">
                <VegMark vegetarian={l.vegetarian} />
                <span className={`min-w-0 break-words ${l.unavailable ? 'line-through' : ''}`}>{l.name}</span>
              </p>
              <p className="text-sm text-muted">{l.unavailable ? 'Sold out right now' : `${formatMoney(l.price)} each`}</p>
            </div>
            {l.unavailable ? (
              <Button variant="secondary" compact onClick={() => cart.remove(l.id)} aria-label={`Remove ${l.name}`}>
                Remove
              </Button>
            ) : (
              <>
                <Stepper quantity={l.quantity} onChange={(n) => cart.setQuantity(l.id, n)} name={l.name} size="sm" />
                <span className="w-16 text-right font-medium">{formatMoney(l.price * l.quantity)}</span>
              </>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-2">
        <Summary subtotal={cart.subtotal} />
      </div>

      {blocked ? (
        <Button block className="mt-5" disabled>
          Checkout
        </Button>
      ) : (
        <Link to="/checkout" className="btn btn-primary btn-block mt-5">
          Checkout
        </Link>
      )}
      {cart.hasUnavailable && <p className="mt-2 text-sm text-[var(--preparing)]">Remove the sold-out dish to continue.</p>}
      {!cart.hasUnavailable && cart.subtotal < MIN_ORDER && (
        <p className="mt-2 text-sm text-[var(--preparing)]">
          The minimum order is {formatMoney(MIN_ORDER)}. Add {formatMoney(MIN_ORDER - cart.subtotal)} more.
        </p>
      )}
      <button type="button" className="mt-2 min-h-11 text-sm text-muted underline underline-offset-4 hover:text-ink" onClick={() => cart.clear()}>
        Empty the cart
      </button>
    </div>
  )
}
