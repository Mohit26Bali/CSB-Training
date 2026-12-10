import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { providerApi } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { config, type NavItem } from '../config'
import { Notices } from './Notices'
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

/** The main links. `badge` puts a count on one of them (the provider's requests waiting to be confirmed). */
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
              ? `flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3 font-medium transition-colors ${isActive ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`
              : `flex min-h-12 items-center justify-between gap-2 border-l-2 px-4 font-medium transition-colors ${isActive ? 'border-accent bg-sunken text-ink' : 'border-transparent text-muted hover:bg-sunken hover:text-ink'}`
          }
        >
          {item.label}
          {badge?.[item.to] ? (
            <span className="min-w-6 bg-accent px-1.5 py-0.5 text-center text-[0.8125rem] font-semibold leading-none text-accent-ink">
              <span className="sr-only">, </span>
              {badge[item.to]}
              <span className="sr-only"> waiting</span>
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  )
}

function useMenu() {
  const { pathname } = useLocation()
  const [openAt, setOpenAt] = useState<string | null>(null) // the page the menu was opened on: a different page means closed
  const open = openAt === pathname
  return { open, toggle: () => setOpenAt(open ? null : pathname), close: () => setOpenAt(null) }
}

function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-expanded={open} aria-controls="mobile-menu" onClick={onClick} className="btn btn-secondary btn-compact sm:hidden">
      {open ? 'Close' : 'Menu'}
    </button>
  )
}

/** Where the phone menu lists the links, the theme switch and sign out. Closes on any tap. */
function MobileSheet({ items, badge, onClose }: { items: NavItem[]; badge?: Record<string, number>; onClose: () => void }) {
  const { user, logout } = useAuth()
  return (
    <div id="mobile-menu" className="border-t border-line bg-ground px-4 pb-4 sm:hidden">
      <NavLinks items={items} direction="column" badge={badge} onNavigate={onClose} />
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

function Main({ children, className }: { children: ReactNode; className: string }) {
  return (
    <main id="top" tabIndex={-1} className={className}>
      {children}
    </main>
  )
}

/* ---------------------------------------------------------------- customer */
function CustomerFrame() {
  const { user, logout } = useAuth()
  const menu = useMenu()
  const items = config.nav.CUSTOMER
  return (
    <div className="min-h-dvh">
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-line bg-ground">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:gap-6 sm:px-6">
          <Brand to="/providers" />
          <div className="hidden sm:block">
            <NavLinks items={items} direction="row" />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <span className="mr-2 hidden text-muted lg:block">{user?.fullname}</span>
            <Notices />
            <div className="hidden items-center gap-1 sm:flex">
              <ThemeToggle />
              <Button variant="secondary" compact onClick={logout}>
                Sign out
              </Button>
            </div>
            <MenuButton open={menu.open} onClick={menu.toggle} />
          </div>
        </div>
        {menu.open && <MobileSheet items={items} onClose={menu.close} />}
      </header>
      <Main className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6">
        <Outlet />
      </Main>
    </div>
  )
}

/* ---------------------------------------------------------------- provider */
function usePendingCount(): number {
  // the dashboard's own query, so asking for it here costs nothing extra
  const dash = useQuery({ queryKey: ['provider', 'dashboard'], queryFn: providerApi.dashboard, refetchInterval: 30_000, staleTime: 10_000 })
  return dash.data?.pending ?? 0
}

function StaffFrame({ badge, home, notices }: { badge?: Record<string, number>; home: string; notices?: boolean }) {
  const { user, logout } = useAuth()
  const menu = useMenu()
  const role = user!.role
  const items = config.nav[role]
  return (
    <div className="min-h-dvh lg:pl-60">
      <SkipLink />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface lg:flex">
        <div className="px-4 py-5">
          <Brand to={home} />
          <p className="mt-1 pl-8 text-sm text-muted">Practice</p>
        </div>
        <div className="flex-1">
          <NavLinks items={items} direction="column" badge={badge} />
        </div>
        <div className="border-t border-line p-4">
          <p className="font-medium text-ink">{user?.fullname}</p>
          <p className="text-sm text-muted">{config.roleLabels[role]}</p>
          {notices && (
            <div className="mt-3">
              <Notices />
            </div>
          )}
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
          <Brand to={home} />
          <div className="flex items-center gap-1">
            {notices && <Notices />}
            <div className="hidden items-center gap-1 sm:flex">
              <ThemeToggle />
              <Button variant="secondary" compact onClick={logout}>
                Sign out
              </Button>
            </div>
            <MenuButton open={menu.open} onClick={menu.toggle} />
          </div>
        </div>
        <div className="hidden overflow-x-auto border-t border-line px-4 sm:block sm:px-6">
          <NavLinks items={items} direction="row" badge={badge} />
        </div>
        {menu.open && <MobileSheet items={items} badge={badge} onClose={menu.close} />}
      </header>

      <Main className="px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <Outlet />
      </Main>
    </div>
  )
}

function ProviderFrame() {
  return <StaffFrame home="/provider" notices badge={{ '/provider/appointments': usePendingCount() }} />
}

/** App frame: the customer sees a top bar; a provider and the administrator a side rail. */
export function Layout() {
  const { user } = useAuth()
  if (!user) return null
  if (user.role === 'ADMIN') return <StaffFrame home="/admin" />
  return user.role === 'SERVICE_PROVIDER' ? <ProviderFrame /> : <CustomerFrame />
}
