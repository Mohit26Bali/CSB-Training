/** Display helpers with no React in them, so they are easy to test. */

/** "IN_SERVICE" -> "In service" */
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
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(y, m - 1, d))
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export function formatMoney(amount: number): string {
  return money.format(amount)
}

/** "1 day", "3 days" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** "today", "1 day", "6 days": how long a reservation has been waiting. */
export function waitingText(days: number): string {
  return days === 0 ? 'since today' : `for ${plural(days, 'day')}`
}

/** "3 of 4 in": copies on the shelf. */
export function copiesText(available: number, total: number): string {
  return `${available} of ${total} in`
}

/** The "Latest year a book may be published" the server accepts: next year. */
export function latestYear(today: Date): number {
  return today.getFullYear() + 1
}
