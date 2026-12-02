/** Display helpers with no React in them, so they are easy to test. Slot times arrive as wall-clock times at the practice. */

import { formatTime, longDay } from './dates'

/** "IN_PROGRESS" -> "In progress" */
export function statusLabel(status: string): string {
  const text = status.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A date and time for "requested on": "28 Nov 2026, 1:03 am". */
export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** "9:30 am to 10:00 am" */
export function timeRange(start: string, end: string): string {
  return `${formatTime(start)} to ${formatTime(end)}`
}

/** The wall-clock time `hours` before a slot starts, written as "Tue, 2 Dec at 7:00 am". Mirrors the server's cancellation notice. */
export function cancelDeadline(start: string, hours: number): string {
  const [date, time] = start.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const at = new Date(y, m - 1, d, h - hours, min)
  const pad = (n: number) => String(n).padStart(2, '0')
  const local = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}:00`
  return `${longDay(local)} at ${formatTime(local)}`
}

/** "1 slot", "3 slots" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}
