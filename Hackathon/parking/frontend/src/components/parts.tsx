import { useId, type ReactNode } from 'react'
import type { Slot } from '../api/types'
import { bayWord, bayState, floorName, plural } from '../format'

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

/** The face of one bay: its code, its state in words and, when someone is parked, the vehicle. Used inside a button or a plain box. */
export function BayFace({ slot, showVehicle }: { slot: Slot; showVehicle?: boolean }) {
  const state = bayState(slot)
  return (
    <>
      <span className="font-semibold text-ink">{slot.code}</span>
      <span className="text-sm text-ink">{bayWord[state]}</span>
      {showVehicle && slot.occupantVehicle && <span className="text-sm text-muted">{slot.occupantVehicle}</span>}
    </>
  )
}

/** "F1-02 · Floor 1" for a radio row, with the bay's kind spelled out. */
function slotRadioText(s: Slot): string {
  return `${s.code} · ${floorName(s.floor)}${s.status === 'RESERVED' ? ' · reserved bay' : ''}`
}

/**
 * Choose one free bay, as radio buttons grouped by floor. The preferred floor comes first, under its own heading; reserved bays are
 * listed last, under a heading that says they need a confirmation.
 */
export function SlotPicker({
  slots,
  value,
  onChange,
  preferredFloor,
  legend,
  error,
}: {
  slots: Slot[]
  value: number | null
  onChange: (id: number) => void
  preferredFloor?: number | null
  legend: string
  error?: string
}) {
  const normal = slots.filter((s) => s.status === 'AVAILABLE')
  const reserved = slots.filter((s) => s.status === 'RESERVED')
  const preferred = preferredFloor == null ? [] : normal.filter((s) => s.floor === preferredFloor)
  const others = preferredFloor == null ? normal : normal.filter((s) => s.floor !== preferredFloor)
  const group = (title: string | null, list: Slot[]) =>
    list.length === 0 ? null : (
      <div>
        {title && <p className="mb-1 mt-3 text-sm font-medium text-muted">{title}</p>}
        <ul className="border border-line-strong">
          {list.map((s) => (
            <li key={s.id} className="border-b border-line last:border-b-0">
              <label className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 ${value === s.id ? 'bg-accent-soft' : 'hover:bg-sunken'}`}>
                <input type="radio" name="slot" checked={value === s.id} onChange={() => onChange(s.id)} className="size-4 accent-[var(--accent)]" />
                <span>{slotRadioText(s)}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    )
  return (
    <fieldset aria-describedby={error ? 'picker-error' : undefined}>
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {slots.length === 0 ? (
        <p className="mt-2 text-muted">No slot is free. Release one or add a slot first.</p>
      ) : (
        <div className="max-h-72 overflow-y-auto" tabIndex={0} role="region" aria-label="Free slots">
          {group(preferredFloor == null ? null : `${floorName(preferredFloor)} (what they asked for)`, preferred)}
          {group(preferredFloor == null ? null : preferred.length ? 'Other floors' : `No free slot on ${floorName(preferredFloor).toLowerCase()}. Other floors:`, others)}
          {group(reserved.length ? `Reserved bays (${plural(reserved.length, 'bay')}, needs your confirmation)` : null, reserved)}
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

