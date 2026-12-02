/** Display helpers with no React in them, so they are easy to test. */

import { formatRange, parseDay, workingDays } from './dates'
import type { Away, Balance, Leave } from './api/types'

/** "IN_PROGRESS" -> "In progress" */
export function statusLabel(status: string): string {
  const text = status.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A date and time, for "requested on". */
export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** "1 day", "3 days" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** The years leave can be requested for and balances shown: last year to next year, as the server rules. */
export function yearWindow(today: Date): { first: number; current: number; last: number } {
  const current = today.getFullYear()
  return { first: current - 1, current, last: current + 1 }
}

/** The year whose balance a request starting on this date draws on, or null when the date is empty or outside the window. */
export function balanceYear(startDate: string, today: Date): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null
  const year = parseDay(startDate).getFullYear()
  const window = yearWindow(today)
  return year >= window.first && year <= window.last ? year : null
}

/** What the request dialog says under the dates: the days it uses and what that does to the balance of that year. */
export function requestPreview(start: string, end: string, balance: Balance | undefined, year: number | null): { text: string; short: boolean } {
  const days = start && end && end >= start ? workingDays(start, end) : null
  const counted = days === null ? 'Pick your dates to see how many working days this uses.' : `${plural(days, 'working day')} (weekends are not counted).`
  if (!balance || !balance.tracked || year === null) return { text: counted, short: false }
  const name = balance.label.toLowerCase()
  const have = ` You have ${plural(balance.available, 'day')} of ${year} ${name} available`
  if (days === null) return { text: `${counted}${have}.`, short: false }
  const left = balance.available - days
  return left >= 0 ? { text: `${counted}${have}; ${left} left after this.`, short: false } : { text: `${counted}${have}, which is ${-left} too few.`, short: true }
}

/** "Diya Patel (1 Dec 2026), Rohan Mehta (2 Dec 2026 – 3 Dec 2026) and 2 more" */
export function awayList(away: Away[], limit = 3): string {
  const shown = away.slice(0, limit).map((a) => `${a.employeeName} (${formatRange(a.startDate, a.endDate)})`)
  const rest = away.length - shown.length
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', ')
}

/** Leave still ahead: waiting or approved, and not yet over. */
export function isUpcoming(leave: Pick<Leave, 'status' | 'endDate'>, todayIso: string): boolean {
  return (leave.status === 'PENDING' || leave.status === 'APPROVED') && leave.endDate >= todayIso
}
