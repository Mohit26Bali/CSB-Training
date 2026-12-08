/** Display helpers with no React in them, so they are easy to test. */

import type { EventItem, Registration } from './api/types'

/** "TECH_TALK" -> "Tech talk" */
export function statusLabel(status: string): string {
  const text = status.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "Wed 10 Dec 2026" */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))
}

/** "7:00 am" */
export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

/** "10 Dec 2026, 7:00 am" */
export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** "7:00 am to 8:00 am", or with the end date when the event runs past midnight. */
export function timeRange(startsAt: string, endsAt: string): string {
  const sameDay = startsAt.slice(0, 10) === endsAt.slice(0, 10)
  return sameDay ? `${formatTime(startsAt)} to ${formatTime(endsAt)}` : `${formatTime(startsAt)} to ${formatDate(endsAt)}`
}

/** "1 seat", "3 seats" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** The seat situation of an event in words: "12 of 20 seats left", "Full, 3 on the waitlist". */
export function seatsText(e: Pick<EventItem, 'capacity' | 'spotsLeft' | 'waitlisted'>): string {
  if (e.spotsLeft === 0) return e.waitlisted > 0 ? `Full, ${e.waitlisted} on the waitlist` : 'Full'
  return `${e.spotsLeft} of ${plural(e.capacity, 'seat')} left`
}

/** Whole-number percent, kept between 0 and 100. */
export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)))
}

/** How full an event is, 0 to 100. */
export function fillPercent(confirmed: number, capacity: number): number {
  return capacity <= 0 ? 0 : clampPercent((100 * confirmed) / capacity)
}

/** "2026-12-10T07:00:00" -> "2026-12-10T07:00", the value a datetime-local field wants. */
export function toLocalInput(iso: string): string {
  return iso.slice(0, 16)
}

/** Groups events by the day they start, keeping their order: [["Wed 10 Dec 2026", [...]], ...]. */
export function groupByDay<T extends { startsAt: string }>(items: T[]): [string, T[]][] {
  const groups: [string, T[]][] = []
  for (const item of items) {
    const key = formatDay(item.startsAt)
    const last = groups[groups.length - 1]
    if (last && last[0] === key) last[1].push(item)
    else groups.push([key, [item]])
  }
  return groups
}

/** What changed for an employee about a registration, in the order they should read it: null when nothing did. */
export function changeNotice(r: Pick<Registration, 'status' | 'cancelledByOrganiser' | 'eventStatus' | 'eventCancelReason' | 'cancelReason' | 'promotedAt' | 'previousStartsAt' | 'previousVenue' | 'startsAt' | 'venue'>): string | null {
  if (r.status === 'CANCELLED' && r.cancelledByOrganiser) {
    const reason = r.eventStatus === 'CANCELLED' ? r.eventCancelReason : r.cancelReason
    return r.eventStatus === 'CANCELLED' ? `The event was cancelled${reason ? `: ${reason}` : '.'}` : `You were removed${reason ? `: ${reason}` : '.'}`
  }
  if (r.status === 'CONFIRMED' && r.promotedAt) return `You moved up from the waitlist and got a seat on ${formatDate(r.promotedAt)}.`
  if (r.previousStartsAt) {
    const venue = r.previousVenue && r.previousVenue !== r.venue ? ` at ${r.previousVenue}` : ''
    return `This event was moved. It used to start ${formatDate(r.previousStartsAt)}${venue}.`
  }
  return null
}

/** One CSV field: quoted when it needs to be, and a leading = + - or @ is neutralised so a spreadsheet will not run it as a formula. */
export function csvField(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Rows as CSV text, with a header line. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return [header, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n'
}
