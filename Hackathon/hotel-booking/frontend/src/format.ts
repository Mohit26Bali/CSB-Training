/** Display helpers with no React in them, so they are easy to test. */

import type { Rival, Span } from './api/types'

/** "STANDARD" -> "Standard" */
export function statusLabel(status: string): string {
  const text = status.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A date and time. */
export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** "yyyy-MM-dd" as a local date, so it never shifts by a day. */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(iso: string, days: number): string {
  const d = parseDay(iso)
  d.setDate(d.getDate() + days)
  return isoDay(d)
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parseDay(iso))
}

/** "8 Dec to 11 Dec 2026" */
export function stayText(checkIn: string, checkOut: string): string {
  return `${formatDay(checkIn)} to ${formatDay(checkOut)}`
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export function formatMoney(amount: number): string {
  return money.format(amount)
}

/** "1 night", "3 nights" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** The last day a guest can cancel: the day before check-in. */
export function cancelDeadline(checkIn: string): string {
  return formatDay(addDays(checkIn, -1))
}

/** "Guest 2 (8 Dec 2026 to 11 Dec 2026), Guest 3 (...)" */
export function rivalList(rivals: Rival[], limit = 3): string {
  const shown = rivals.slice(0, limit).map((r) => `${r.guestName} (${stayText(r.checkIn, r.checkOut)})`)
  const rest = rivals.length - shown.length
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', ')
}

/** The columns a stay covers in a month grid (1-based, end exclusive). The check-out day itself is free. */
export function spanColumns(span: Pick<Span, 'checkIn' | 'checkOut'>, first: string, days: number): { start: number; end: number } {
  const monthStart = parseDay(first)
  const inDate = parseDay(span.checkIn)
  const outDate = parseDay(span.checkOut)
  const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1)
  const start = inDate < monthStart ? 1 : inDate.getDate()
  const end = outDate >= monthEnd ? days + 1 : outDate.getDate()
  return { start, end: Math.max(end, start + 1) }
}
