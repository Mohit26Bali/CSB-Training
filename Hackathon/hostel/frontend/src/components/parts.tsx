import { useId, type ReactNode } from 'react'
import type { Room } from '../api/types'
import { roomLine, statusLabel } from '../format'

/** One square per bed: filled when taken, outlined when free. Decorative: the count is always written next to it. */
export function Beds({ occupied, capacity }: { occupied: number; capacity: number }) {
  const shown = Math.min(capacity, 12)
  return (
    <span aria-hidden="true" className="flex flex-wrap gap-1">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={`bed ${i < occupied ? 'bed-taken' : ''}`} />
      ))}
    </span>
  )
}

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

/**
 * Choose one room from a list, as radio buttons. Rooms of the preferred type come first, under their own heading, so a different
 * type is a visible step away from what the student asked for.
 */
export function RoomPicker({
  rooms,
  value,
  onChange,
  preferred,
  legend,
  error,
}: {
  rooms: Room[]
  value: number | null
  onChange: (id: number) => void
  preferred?: string | null
  legend: string
  error?: string
}) {
  const matching = preferred ? rooms.filter((r) => r.type === preferred) : []
  const others = preferred ? rooms.filter((r) => r.type !== preferred) : rooms
  const group = (title: string | null, list: Room[]) =>
    list.length === 0 ? null : (
      <div>
        {title && <p className="mb-1 mt-3 text-sm font-medium text-muted">{title}</p>}
        <ul className="border border-line-strong">
          {list.map((r) => (
            <li key={r.id} className="border-b border-line last:border-b-0">
              <label className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 ${value === r.id ? 'bg-accent-soft' : 'hover:bg-sunken'}`}>
                <input type="radio" name="room" checked={value === r.id} onChange={() => onChange(r.id)} className="size-4 accent-[var(--accent)]" />
                <span>{roomLine(r)}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    )
  return (
    <fieldset aria-describedby={error ? 'picker-error' : undefined}>
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {rooms.length === 0 ? (
        <p className="mt-2 text-muted">No open room has a free bed. Add a room or mark a resident as left first.</p>
      ) : (
        <div className="max-h-72 overflow-y-auto" tabIndex={0} role="region" aria-label="Rooms with a free bed">
          {group(preferred ? `${statusLabel(preferred)} rooms (what they asked for)` : null, matching)}
          {group(preferred ? (matching.length ? 'Other types' : 'No room of that type has a free bed. Other types:') : null, others)}
        </div>
      )}
      {error && (
        <p id="picker-error" className="mt-1.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}
    </fieldset>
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
