import type { ClaimStatus, Product, StatusCount } from './api/types'

export function statusLabel(value: string): string {
  if (value === 'NEEDS_INFO') return 'Needs information'
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`
}

const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDateTime(iso: string | null): string {
  return iso ? timeFormat.format(new Date(iso)) : '—'
}

export function formatDay(date: string): string {
  return dayFormat.format(new Date(date.length === 10 ? `${date}T00:00` : date))
}

/** A calendar date in the browser's own zone (toISOString would give yesterday in India until 5:30 in the morning). */
export function localDate(when = new Date()): string {
  return `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}`
}

export const STATUSES: ClaimStatus[] = ['PENDING', 'NEEDS_INFO', 'APPROVED', 'IN_REPAIR', 'COMPLETED', 'REJECTED', 'WITHDRAWN']

export function countOf(totals: StatusCount[] | undefined, status: ClaimStatus | ''): number | undefined {
  if (!totals) return undefined
  return totals.filter((t) => !status || t.status === status).reduce((sum, t) => sum + t.count, 0)
}

export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}

export function isOpen(status: ClaimStatus): boolean {
  return status === 'PENDING' || status === 'NEEDS_INFO' || status === 'APPROVED' || status === 'IN_REPAIR'
}

export function isUndecided(status: ClaimStatus): boolean {
  return status === 'PENDING' || status === 'NEEDS_INFO'
}

export function coverage(p: Pick<Product, 'warrantyActive' | 'expiringSoon' | 'daysLeft' | 'warrantyEnd'>): { text: string; tone: 'bad' | 'warn' | 'ok' } {
  if (!p.warrantyActive) return { text: `Warranty ended ${formatDay(p.warrantyEnd)}`, tone: 'bad' }
  if (p.expiringSoon) return { text: p.daysLeft === 0 ? 'Last day of warranty' : `Ends in ${plural(p.daysLeft, 'day')}`, tone: 'warn' }
  return { text: `Covered until ${formatDay(p.warrantyEnd)}`, tone: 'ok' }
}

const EVENT_TITLES: Record<string, string> = {
  FILED: 'Claim filed',
  MESSAGE: 'Message',
  INFO_REQUESTED: 'Question from the service centre',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  REPAIR_STARTED: 'Repair started',
  COMPLETED: 'Completed',
  WITHDRAWN: 'Withdrawn',
  PRIORITY_CHANGED: 'Priority changed',
  WARRANTY_CORRECTED: 'Warranty corrected',
}

export function eventTitle(type: string): string {
  return EVENT_TITLES[type] ?? statusLabel(type)
}
