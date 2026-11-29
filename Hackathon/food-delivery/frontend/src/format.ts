/** Display helpers with no React in them, so they are easy to test. */

const wholeMoney = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const exactMoney = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Rupees without the ".00" when the amount is whole (a dish at 280 reads "₹280"), with two decimals when it is not (₹281.50). */
export function formatMoney(amount: number): string {
  return Number.isInteger(amount) ? wholeMoney.format(amount) : exactMoney.format(amount)
}

/** "IN_PROGRESS" -> "In progress", "BREADS_AND_RICE" -> "Breads & rice" */
export function statusLabel(status: string): string {
  const text = status.toLowerCase().replace(/_/g, ' ').replace(' and ', ' & ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A date and time in the viewer's own zone: "28 Nov 2026, 1:03 am". The server sends the offset, so this is the right moment anywhere. */
export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** Just the time: "1:03 am" */
export function formatClock(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

/** A calendar date without a time ("2026-11-28"): "28 Nov 2026". */
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(y, m - 1, d))
}

/** Whole minutes between an ISO time and `now` (never negative). */
export function minutesSince(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000))
}

/** "6 min", "1 h 32 min" */
export function ageLabel(minutes: number): string {
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

export type AgeTone = 'ok' | 'warn' | 'late'

/**
 * How long an open order has been waiting, as a colour for the kitchen board. The limits are display defaults (see config.ts), not a
 * business rule: the restaurant has not said how long is too long.
 */
export function ageTone(minutes: number, warnAt: number, lateAt: number): AgeTone {
  return minutes >= lateAt ? 'late' : minutes >= warnAt ? 'warn' : 'ok'
}
