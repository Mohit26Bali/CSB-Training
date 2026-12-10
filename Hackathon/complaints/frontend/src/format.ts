import type { Complaint, ComplaintStatus, TimelineEvent } from './api/types'

/** WAITING_ON_CUSTOMER reads as "Waiting on customer". */
export function statusLabel(value: string): string {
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

export function formatDay(iso: string | null): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return dayFormat.format(new Date(y, m - 1, d))
}

export function hoursText(hours: number): string {
  return hours < 48 ? plural(Math.round(hours), 'hour') : plural(Math.round(hours / 24), 'day')
}

/** What the customer is told about where their complaint stands. */
export function customerPrompt(c: Pick<Complaint, 'status' | 'customerActions'>): string | null {
  if (c.status === 'WAITING_ON_CUSTOMER') return 'We need your answer to carry on.'
  if (c.status === 'RESOLVED') return c.customerActions.includes('REOPEN') ? 'Is it fixed? Confirm, or tell us it is not.' : 'Is it fixed? You can confirm it.'
  return null
}

export type TargetTone = 'bad' | 'warn' | 'none'

/** The next promise the desk has made, in words. Nothing while waiting for the customer or once it is finished. */
export function targetText(
  c: Pick<Complaint, 'status' | 'firstRespondedAt' | 'responseDueAt' | 'resolutionDueAt' | 'overdue'>,
  forCustomer = false,
): { text: string; tone: TargetTone } | null {
  if (c.status === 'WAITING_ON_CUSTOMER') return { text: `Clock paused: waiting for ${forCustomer ? 'your reply' : 'the customer'}`, tone: 'warn' }
  if (c.status !== 'OPEN' && c.status !== 'IN_PROGRESS') return null
  const first = !c.firstRespondedAt
  const due = first ? c.responseDueAt : c.resolutionDueAt
  if (!due) return null
  const what = first ? 'First reply' : 'Resolution'
  return c.overdue ? { text: `Overdue: ${what.toLowerCase()} was due ${formatDateTime(due)}`, tone: 'bad' } : { text: `${what} due ${formatDateTime(due)}`, tone: 'none' }
}

export const QUEUE_TABS: { id: string; label: string }[] = [
  { id: 'active', label: 'Needs attention' },
  { id: 'OPEN', label: 'Open' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'WAITING_ON_CUSTOMER', label: 'Waiting' },
  { id: 'RESOLVED', label: 'Resolved' },
  { id: 'CLOSED', label: 'Closed' },
  { id: 'WITHDRAWN', label: 'Withdrawn' },
  { id: 'all', label: 'Everything' },
]

export function tabFilter(tab: string): { status?: ComplaintStatus; active?: boolean } {
  if (tab === 'active') return { active: true }
  if (tab === 'all') return {}
  return { status: tab as ComplaintStatus }
}

/** Drops the empty parts of a filter, so the same view always has the same query key. */
export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== false && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}

/** What each agent move is called, depending on where the complaint is now. */
export function moveLabel(from: ComplaintStatus, to: ComplaintStatus): string {
  switch (to) {
    case 'IN_PROGRESS':
      return from === 'OPEN' ? 'Start work' : from === 'RESOLVED' ? 'Reopen' : 'Resume work'
    case 'WAITING_ON_CUSTOMER':
      return 'Ask the customer'
    case 'RESOLVED':
      return 'Resolve'
    case 'CLOSED':
      return 'Close'
    default:
      return statusLabel(to)
  }
}

/** The headline of one line of the timeline. */
export function eventTitle(e: Pick<TimelineEvent, 'type' | 'status' | 'note' | 'actorRole'>): string {
  switch (e.type) {
    case 'FILED':
      return 'Complaint filed'
    case 'ASSIGNED':
      return e.note ?? 'Assigned'
    case 'FEEDBACK':
      return 'Rating'
    case 'REPLY':
      return e.actorRole === 'CUSTOMER' ? 'Customer wrote' : 'Support replied'
    case 'NOTE':
      return 'Internal note'
    case 'TRIAGED':
      return 'Details corrected'
    default:
      if (e.status === 'IN_PROGRESS') return 'Being worked on'
      if (e.status === 'WAITING_ON_CUSTOMER') return 'Question for the customer'
      return statusLabel(e.status ?? 'Updated')
  }
}
