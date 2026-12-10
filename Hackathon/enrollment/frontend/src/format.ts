import type { Course, Enrollment, EnrollmentStatus } from './api/types'

export function statusLabel(value: string): string {
  if (value === 'WAITLISTED') return 'On the waiting list'
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

/** A date such as 2026-12-31 is a calendar day, not midnight UTC. */
export function formatDay(iso: string | null): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return dayFormat.format(new Date(y, m - 1, d))
}

export function formatDateTime(iso: string | null): string {
  return iso ? timeFormat.format(new Date(iso)) : '—'
}

export function seatsText(c: Pick<Course, 'capacity' | 'approvedCount' | 'waitlistCount'>): string {
  const left = Math.max(0, c.capacity - c.approvedCount)
  if (left > 0) return `${left} of ${plural(c.capacity, 'seat')} left`
  return c.waitlistCount > 0 ? `Full, ${plural(c.waitlistCount, 'person', 'people')} waiting` : 'Full'
}

export function datesText(c: Pick<Course, 'startDate' | 'enrollmentDeadline'>): string {
  const parts = []
  if (c.startDate) parts.push(`Starts ${formatDay(c.startDate)}`)
  if (c.enrollmentDeadline) parts.push(`ask by ${formatDay(c.enrollmentDeadline)}`)
  const text = parts.join(' · ')
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'No date set'
}

export type SeatAction = 'request' | 'join' | 'again' | 'held' | 'closed'

/** What an employee can do with a course, given their own request on it (if any). */
export function seatAction(course: Pick<Course, 'open' | 'capacity' | 'approvedCount' | 'waitlistCount'>, mine?: Pick<Enrollment, 'status'>): SeatAction {
  if (mine && mine.status !== 'REJECTED' && mine.status !== 'CANCELLED') return 'held'
  if (!course.open) return 'closed'
  if (course.approvedCount >= course.capacity || course.waitlistCount > 0) return 'join'
  return mine ? 'again' : 'request'
}

export const actionLabel: Record<'request' | 'join' | 'again', string> = { request: 'Ask for a seat', join: 'Join the waiting list', again: 'Ask again' }

export type RosterAction = 'approve' | 'reject' | 'remove' | 'completed' | 'absent'

/** What an administrator can do with one request. */
export function adminActions(status: EnrollmentStatus, startDate: string | null, today: string): RosterAction[] {
  const started = !startDate || startDate <= today
  switch (status) {
    case 'PENDING':
      return ['approve', 'reject']
    case 'WAITLISTED':
      return ['reject']
    case 'APPROVED':
      return started ? ['completed', 'absent', 'remove'] : ['remove']
    case 'COMPLETED':
      return ['absent']
    case 'ABSENT':
      return ['completed']
    default:
      return []
  }
}

export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== false && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}
