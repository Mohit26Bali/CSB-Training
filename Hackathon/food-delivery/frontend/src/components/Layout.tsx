import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { adminApi } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { useCart } from '../cart/cart'
import { config, type NavItem } from '../config'
import { formatMoney } from '../format'
import { totals } from '../pricing'
import { ThemeToggle } from './ThemeToggle'
import { Button } from './ui'

function Brand({ to }: { to: string }) {
  return (
    <Link to={to} className="flex min-h-11 items-center gap-2.5 font-display text-xl font-medium text-ink">
      <svg viewBox="0 0 24 24" className="size-6 text-accent" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {config.logo.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      {config.appName}
    </Link>
  )
}

function SkipLink() {
  return (
    <a href="#top" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:bg-surface focus:px-4 focus:py-3 focus:text-ink focus:outline-2 focus:outline-accent">
      Skip to content
    </a>
  )
}

/** The main links. `badge` puts a count on one of them (the kitchen's new orders). */
function NavLinks({ items, direction, badge, onNavigate }: { items: NavItem[]; direction: 'row' | 'column'; badge?: Record<string, number>; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className={direction === 'row' ? 'flex gap-1' : 'flex flex-col'}>
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            direction === 'row'
              ? `flex min-h-11 items-center border-b-2 px-3 font-medium transition-colors ${isActive ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`
              : `flex min-h-12 items-center justify-between border-l-2 px-4 font-medium transition-colors ${isActive ? 'border-accent bg-sunken text-ink' : 'border-transparent text-muted hover:bg-sunken hover:text-ink'}`
          }
        >
          {item.label}
          {badge?.[item.to] ? (
            <span className="min-w-6 bg-accent px-1.5 py-0.5 text-center text-[0.8125rem] font-semibold leading-none text-accent-ink" aria-label={`${badge[item.to]} new`}>
              {badge[item.to]}
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  )
}

function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-expanded={open} aria-controls="mobile-menu" onClick={onClick} className="btn btn-secondary btn-compact sm:hidden lg:hidden">
      {open ? 'Close' : 'Menu'}
    </button>
  )
}

/** Where the phone menu lists the links, the theme switch and sign out. Closes on any tap. */
function MobileSheet({ items, badge, onClose, children }: { items: NavItem[]; badge?: Record<string, number>; onClose: () => void; children?: ReactNode }) {
  const { user, logout } = useAuth()
  return (
    <div id="mobile-menu" className="border-t border-line bg-ground px-4 pb-4 sm:hidden lg:hidden">
      <NavLinks items={items} direction="column" badge={badge} onNavigate={onClose} />
      {children}
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
        <span className="text-muted">{user?.fullname}</span>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button variant="secondary" compact onClick={logout}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- customer */

function CartButton() {
  const cart = useCart()
  const lastCount = useRef(cart.count)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (cart.count !== lastCount.current) setTick((t) => t + 1)
    lastCount.current = cart.count
  }, [cart.count])
  return (
    <Link to="/cart" aria-label={`Cart, ${cart.count} ${cart.count === 1 ? 'item' : 'items'}`} className="relative grid size-11 place-items-center text-ink lg:hidden">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 3h2l.4 2M7 13h10l3-8H5.4M7 13L5.4 5M7 13l-2 4h13" />
        <circle cx="9" cy="20" r="1" />
        <circle cx="17" cy="20" r="1" />
      </svg>
      {cart.count > 0 && (
        <span key={tick} className="count-tick absolute right-0 top-0.5 min-w-5 bg-accent px-1 text-center text-[0.75rem] font-semibold leading-5 text-accent-ink">
          {cart.count}
        </span>
      )}
    </Link>
  )
}

/** On a phone, the way to the cart stays at the foot of the menu once something is in it. */
function CartBar() {
  const cart = useCart()
  const { pathname } = useLocation()
  if (pathname !== '/menu' || cart.count === 0) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ground px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
      <Link to="/cart" className="btn btn-primary btn-block">
        View cart · {cart.count} {cart.count === 1 ? 'item' : 'items'} · {formatMoney(totals(cart.subtotal).total)}
      </Link>
    </div>
  )
}

function CustomerFrame() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const [openAt, setOpenAt] = useState<string | null>(null)   // the page the menu was opened on: a different page means closed
  const open = openAt === pathname
  const setOpen = (next: boolean | ((was: boolean) => boolean)) => setOpenAt((typeof next === 'function' ? next(open) : next) ? pathname : null)
  const cart = useCart()
  const items = config.nav.CUSTOMER
  const barShown = pathname === '/menu' && cart.count > 0

  return (
    <div className="min-h-dvh">
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-line bg-ground">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:gap-6 sm:px-6">
          <Brand to="/menu" />
          <div className="hidden sm:block">
            <NavLinks items={items} direction="row" />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <CartButton />
            <span className="mr-2 hidden text-muted md:block">{user?.fullname}</span>
            <div className="hidden items-center gap-1 sm:flex">
              <ThemeToggle />
              <Button variant="secondary" compact onClick={logout}>
                Sign out
              </Button>
            </div>
            <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
          </div>
        </div>
        {open && <MobileSheet items={items} onClose={() => setOpen(false)} />}
      </header>
      <main id="top" tabIndex={-1} className={`mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:pb-12 ${barShown ? 'pb-28' : 'pb-12'}`}>
        <Outlet />
      </main>
      <CartBar />
    </div>
  )
}

/* ---------------------------------------------------------------- kitchen */

function useNewOrderCount(): number {
  // the same query the board runs, so asking for it here costs nothing extra
  const live = useQuery({
    queryKey: ['admin', 'orders', 'live', ''],
    queryFn: () => adminApi.orders({ scope: 'open', search: '' }),
    refetchInterval: 10_000,
    staleTime: 5_000,
  })
  return (live.data ?? []).filter((o) => o.status === 'PLACED').length
}

function KitchenFrame() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === pathname
  const setOpen = (next: boolean | ((was: boolean) => boolean)) => setOpenAt((typeof next === 'function' ? next(open) : next) ? pathname : null)
  const items = config.nav.RESTAURANT_ADMIN
  const badge = { '/admin': useNewOrderCount() }

  return (
    <div className="min-h-dvh lg:pl-60">
      <SkipLink />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface lg:flex">
        <div className="px-4 py-5">
          <Brand to="/admin" />
          <p className="mt-1 pl-8 text-sm text-muted">Kitchen</p>
        </div>
        <div className="flex-1">
          <NavLinks items={items} direction="column" badge={badge} />
        </div>
        <div className="border-t border-line p-4">
          <p className="font-medium text-ink">{user?.fullname}</p>
          <p className="text-sm text-muted">{config.roleLabels.RESTAURANT_ADMIN}</p>
          <div className="mt-3 flex items-center gap-1">
            <ThemeToggle />
            <Button variant="secondary" compact onClick={logout}>
              Sign out
            </Button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-40 border-b border-line bg-ground lg:hidden">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <Brand to="/admin" />
          <div className="hidden items-center gap-3 sm:flex">
            <NavLinks items={items} direction="row" />
            <ThemeToggle />
            <Button variant="secondary" compact onClick={logout}>
              Sign out
            </Button>
          </div>
          <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
        </div>
        {open && <MobileSheet items={items} badge={badge} onClose={() => setOpen(false)} />}
      </header>

      <main id="top" tabIndex={-1} className="px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  )
}

/** App frame: the customer sees a top bar with the cart, the kitchen sees a side rail with its live count. */
export function Layout() {
  const { user } = useAuth()
  if (!user) return null
  return user.role === 'RESTAURANT_ADMIN' ? <KitchenFrame /> : <CustomerFrame />
}
