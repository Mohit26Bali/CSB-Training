/** Display and day-picking helpers with no React in them, so they are easy to test. */

import type { DayLoad } from './api/types'

/** "IN_SERVICE" -> "In service" */
export function statusLabel(status: string): string {
  const text = status.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A date and time, for "booked on". */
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

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parseDay(iso))
}

/** "8 Dec 2026", or "8 Dec 2026 to 9 Dec 2026" */
export function dayRange(start: string, end: string): string {
  return start === end ? formatDay(start) : `${formatDay(start)} to ${formatDay(end)}`
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

export function formatMoney(amount: number): string {
  return money.format(amount)
}

/** "1 day", "3 days" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** A service of `span` days can start on days[index] only if every one of those days is known and has a free bay. */
export function fits(days: DayLoad[], index: number, span: number): boolean {
  const needed = days.slice(index, index + span)
  return needed.length === span && needed.every((d) => d.free > 0)
}
