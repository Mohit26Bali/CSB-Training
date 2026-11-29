import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { customerApi } from '../../api/endpoints'
import { keyFor } from '../../api/idempotency'
import type { CheckoutInput } from '../../api/types'
import { useCart } from '../../cart/cart'
import { CartNotices, Summary } from '../../components/CartPanel'
import { VegMark } from '../../components/DishPhoto'
import { useToast } from '../../components/Toast'
import { Button, Field, PageHeader, TextAreaField } from '../../components/ui'
import { formatMoney } from '../../format'

/** Delivery details and a last look at the order, on a page of its own so nothing typed is lost to a stray click. */
export function CheckoutPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const cart = useCart()
  const [form, setForm] = useState<CheckoutInput>({ address: '', phone: '', notes: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  // One key per checkout: sending the same order again (a timeout, a double click) returns the order already made instead of a second one.
  const attempt = useRef<{ key: string; signature: string } | null>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)

  const place = useMutation({
    mutationFn: () => {
      const lines = cart.lines.filter((l) => !l.unavailable).map((l) => ({ menuItemId: l.id, quantity: l.quantity }))
      attempt.current = keyFor(attempt.current, JSON.stringify([lines, form.address.trim(), form.phone, form.notes.trim()]))
      return customerApi.place(lines, form, attempt.current.key)
    },
    onSuccess: (o) => {
      toast.success(`${o.number} placed: ${formatMoney(o.total)}`)
      navigate('/orders')
      cart.clear()
      queryClient.invalidateQueries()
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors)
        const itemProblem = Object.entries(err.fieldErrors).filter(([k]) => k.startsWith('items')).map(([, v]) => v)
        setFormError(itemProblem.length > 0 ? itemProblem.join('. ') : null)
      } else {
        setFieldErrors({})
        setFormError(errorMessage(err))
      }
      queryClient.invalidateQueries({ queryKey: ['menu'] })
    },
  })

  // the first thing that went wrong takes the focus
  useEffect(() => {
    if (formError) errorRef.current?.focus()
  }, [formError])
  useEffect(() => {
    const first = ['address', 'phone', 'notes'].find((k) => fieldErrors[k]) // the order of the fields on the page, not the order the server listed them
    if (first) document.getElementById(`checkout-${first}`)?.focus()
  }, [fieldErrors])

  if (cart.lines.length === 0 && !place.isPending && !place.isSuccess) return <Navigate to="/menu" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (place.isPending) return
    setFieldErrors({})
    setFormError(null)
    try {
      // The cart is compared with the live menu first, so the customer never pays a price they were not shown.
      const changes = await cart.refresh()
      if (changes.some((c) => c.kind === 'price' || c.kind === 'unavailable')) {
        setFormError('The menu changed while you were ordering. Check your order below, then place it again.')
        return
      }
    } catch (err) {
      setFormError(errorMessage(err))
      return
    }
    place.mutate()
  }


  return (
    <>
      <PageHeader title="Checkout" subtitle="Pay on delivery. Nothing is charged online." />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <form id="checkout-form" onSubmit={submit} noValidate className="card space-y-5 p-5 sm:p-6">
          <h2 className="font-display text-2xl font-medium">Delivery details</h2>
          {formError && (
            <p ref={errorRef} tabIndex={-1} role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
              {formError}
            </p>
          )}
          <TextAreaField id="checkout-address" label="Delivery address" rows={3} maxLength={200} autoComplete="street-address" placeholder="Flat, building, area, city" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} error={fieldErrors.address} />
          <Field id="checkout-phone" label="Mobile number" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="10 digits" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, '') }))} error={fieldErrors.phone} />
          <Field id="checkout-notes" label="Note for the kitchen (optional)" maxLength={200} placeholder="Less spicy, no onions" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} error={fieldErrors.notes} />
          <p className="text-sm text-muted" role="status">
            {place.isPending ? 'Placing your order…' : 'You can cancel until the kitchen accepts the order.'}
          </p>
        </form>

        <aside aria-label="Order summary" className="card h-fit p-5 sm:p-6 lg:sticky lg:top-24">
          <h2 className="font-display text-2xl font-medium">Your order</h2>
          <div className="mt-3">
            <CartNotices />
          </div>
          <ul className="divide-y divide-line">
            {cart.lines.map((l) => (
              <li key={l.id} className={`flex items-start justify-between gap-3 py-2.5 ${l.unavailable ? 'opacity-75' : ''}`}>
                <span className="flex min-w-0 items-start gap-2">
                  <span className="mt-0.5">
                    <VegMark vegetarian={l.vegetarian} />
                  </span>
                  <span className={l.unavailable ? 'line-through' : ''}>
                    {l.quantity} × {l.name}
                  </span>
                </span>
                <span className="shrink-0 font-medium">{l.unavailable ? 'Sold out' : formatMoney(l.price * l.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2">
            <Summary subtotal={cart.subtotal} />
          </div>
          <Button type="submit" form="checkout-form" block className="mt-5" loading={place.isPending} disabled={cart.hasUnavailable}>
            Place order
          </Button>
          {cart.hasUnavailable && (
            <p className="mt-2 text-[var(--preparing)]">
              A dish in your order is sold out.{' '}
              <Link to="/cart" className="link">
                Go back and remove it
              </Link>{' '}
              to continue.
            </p>
          )}
          <p className="mt-3">
            <Link to="/menu" className="link">
              Back to the menu
            </Link>
          </p>
        </aside>
      </div>
    </>
  )
}
