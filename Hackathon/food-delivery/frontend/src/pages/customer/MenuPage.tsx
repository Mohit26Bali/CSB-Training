import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { customerApi } from '../../api/endpoints'
import { useCart } from '../../cart/cart'
import { CartPanel } from '../../components/CartPanel'
import { DishPhoto, VegMark } from '../../components/DishPhoto'
import { Stepper } from '../../components/Stepper'
import { Button, EmptyState, ErrorState, Field, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { formatMoney, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

export function MenuPage() {
  const [category, setCategory] = useState('')
  const [vegOnly, setVegOnly] = useState(false)
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const cart = useCart()
  const categories = useQuery({ queryKey: ['menu', 'categories'], queryFn: customerApi.categories })
  const menu = useQuery({ queryKey: ['menu', category, vegOnly, q], queryFn: () => customerApi.menu(category, vegOnly, q), placeholderData: (previous) => previous })

  const categoryOptions = [{ value: '', label: 'All' }, ...(categories.data ?? []).map((c) => ({ value: c, label: statusLabel(c) }))]

  return (
    <>
      <PageHeader title="Menu" subtitle="Tax and delivery are added at checkout. You pay when the food arrives." />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-end gap-x-6 gap-y-3">
            <div className="w-full max-w-xs flex-1 basis-60">
              <Field label="Search the menu" type="search" placeholder="Biryani, paneer, chai" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <button type="button" role="switch" aria-checked={vegOnly} onClick={() => setVegOnly((v) => !v)} className="flex min-h-12 items-center gap-2.5 pb-0.5 text-ink">
              <span className={`relative inline-block h-6 w-11 border transition-colors ${vegOnly ? 'border-[var(--veg)] bg-[var(--veg)]' : 'border-line-strong bg-sunken'}`} style={{ borderRadius: 'var(--r-ctl)' }} aria-hidden="true">
                <span className={`absolute top-0.5 size-4 transition-all ${vegOnly ? 'left-[1.375rem] bg-surface' : 'left-0.5 bg-muted'}`} style={{ borderRadius: 'var(--r-ctl)' }} />
              </span>
              <VegMark vegetarian /> Vegetarian only
            </button>
          </div>

          <div className="sticky top-16 z-20 -mx-4 mb-6 overflow-x-auto border-b border-line bg-ground px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <Segmented label="Category" value={category} options={categoryOptions} onChange={setCategory} className="w-max" />
          </div>

          {menu.isPending ? (
            <LoadingState />
          ) : menu.isError ? (
            <ErrorState message={errorMessage(menu.error)} onRetry={() => menu.refetch()} />
          ) : menu.data.length === 0 ? (
            <EmptyState title="No dish matches" hint="Try another word or clear the filters." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {menu.data.map((m) => {
                const inCart = cart.lines.find((l) => l.id === m.id)
                return (
                  <li key={m.id} className="card flex overflow-hidden sm:flex-col">
                    <DishPhoto imageKey={m.imageKey} category={m.category} className="aspect-square w-28 shrink-0 sm:aspect-[4/3] sm:w-full" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="flex min-w-0 items-start gap-2 font-semibold leading-snug text-ink">
                          <span className="mt-0.5">
                            <VegMark vegetarian={m.vegetarian} />
                          </span>
                          {m.name}
                        </h2>
                        <span className="shrink-0 font-semibold">{formatMoney(m.price)}</span>
                      </div>
                      <p className="line-clamp-2 flex-1 text-muted">{m.description}</p>
                      <div className="pt-3">
                        {inCart ? (
                          <Stepper quantity={inCart.quantity} onChange={(n) => cart.setQuantity(m.id, n)} name={m.name} />
                        ) : (
                          <Button compact block onClick={() => cart.add(m)} aria-label={`Add to cart: ${m.name}`}>
                            Add to cart
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <aside aria-label="Your cart" className="hidden lg:block">
          <div className="card sticky top-24 p-5">
            <h2 className="mb-3 font-display text-2xl font-medium">Your order</h2>
            <CartPanel />
          </div>
        </aside>
      </div>
    </>
  )
}
