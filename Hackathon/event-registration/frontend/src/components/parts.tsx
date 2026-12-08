import { useId, type ReactNode } from 'react'
import { fillPercent } from '../format'

/** A callout that is never only colour: it always says what it is about in words. */
export function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'info' | 'bad'; children: ReactNode }) {
  const style =
    tone === 'bad'
      ? 'border-bad bg-bad-soft text-bad'
      : tone === 'info'
        ? 'border-[var(--new)] bg-[var(--new-soft)] text-[var(--new)]'
        : 'border-[var(--preparing)] bg-[var(--preparing-soft)] text-[var(--preparing)]'
  return (
    <p role={tone === 'bad' ? 'alert' : undefined} className={`border p-3 text-[0.9375rem] font-medium ${style}`}>
      {children}
    </p>
  )
}

/** Previous and next for a list that does not know its total: next is on while the page came back full. */
export function Pager({ page, onPage, count, size }: { page: number; onPage: (page: number) => void; count: number; size: number }) {
  if (page === 0 && count < size) return null
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      <button type="button" className="btn btn-secondary btn-compact" disabled={page === 0} onClick={() => onPage(page - 1)}>
        Previous page
      </button>
      <span className="text-muted">Page {page + 1}</span>
      <button type="button" className="btn btn-secondary btn-compact" disabled={count < size} onClick={() => onPage(page + 1)}>
        Next page
      </button>
    </nav>
  )
}

export function SearchBox({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  const id = useId()
  return (
    <div className="min-w-0 flex-1 sm:max-w-sm">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <input id={id} type="search" className="control" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/** A checkbox row with a visible label, 44 px to tap. */
export function Confirm({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 accent-[var(--accent)]" />
      <span>{children}</span>
    </label>
  )
}

/** A seat bar: the width is the share of seats taken. It is decoration only: the seats are always written out next to it. */
export function SeatBar({ confirmed, capacity }: { confirmed: number; capacity: number }) {
  const full = confirmed >= capacity
  return (
    <div aria-hidden="true" className={`seatbar ${full ? 'seatbar-full' : ''}`}>
      <span style={{ width: `${fillPercent(confirmed, capacity)}%` }} />
    </div>
  )
}
