import type { MaintenanceRequest, QueueFilter, RequestEvent, RequestStatus, Technician } from './api/types'

export const ACTIVE_STATUSES: RequestStatus[] = ['OPEN', 'ASSIGNED', 'IN_PROGRESS']

export function isActive(status: RequestStatus): boolean {
  return ACTIVE_STATUSES.includes(status)
}

/** "IN_PROGRESS" to "In progress". */
export function titleCase(value: string): string {
  const text = value.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export const statusLabel = titleCase
export const priorityLabel = titleCase
export const categoryLabel = titleCase

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** A length of time in the unit people use: hours up to two days, then days. */
export function hoursText(hours: number): string {
  const h = Math.max(0, Math.round(hours))
  if (h < 1) return 'under an hour'
  if (h < 48) return plural(h, 'hour')
  return plural(Math.round(h / 24), 'day')
}

/** The target time, from the hours a priority is allowed to take ("4 hours", "3 days"). */
export const targetText = hoursText

/**
 * The server sends times as local time with no zone (the society's), so they are shown as written: the browser parses them as its own
 * local time and shows them the same way, which keeps the wall-clock time even in another time zone.
 */
export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const time = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?(am|pm)/i, (_, m: string) => ' ' + m.toLowerCase())
  return `${date}, ${time}`
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export interface Chip {
  text: string
  tone: 'bad' | 'warn' | 'none'
}

/** Overdue (with how long), or the time it is due by. Nothing for a finished request. */
export function dueChip(r: Pick<MaintenanceRequest, 'status' | 'dueAt' | 'overdue' | 'overdueHours'>): Chip | null {
  if (!isActive(r.status)) return null
  if (r.overdue) return { text: `Overdue by ${hoursText(Math.max(1, r.overdueHours))}`, tone: 'bad' }
  return r.dueAt ? { text: `Due ${formatDateTime(r.dueAt)}`, tone: 'none' } : null
}

/** How long an active request has waited, with the ageing word the API gives. */
export function ageChip(r: Pick<MaintenanceRequest, 'status' | 'ageDays' | 'aging'>): Chip | null {
  if (!isActive(r.status) || !r.aging) return null
  const text = r.ageDays < 1 ? 'Reported today' : `Waiting ${plural(r.ageDays, 'day')}`
  return { text, tone: r.aging === 'STALE' ? 'bad' : r.aging === 'AGING' ? 'warn' : 'none' }
}

/** One plain sentence for a line of the history. */
export function eventSentence(e: Pick<RequestEvent, 'type' | 'actorRole' | 'fromStatus' | 'fromTechnician' | 'toTechnician' | 'internal'>): string {
  switch (e.type) {
    case 'REPORTED':
      return 'Reported'
    case 'ASSIGNED':
      return `Assigned to ${e.toTechnician ?? 'a technician'}`
    case 'REASSIGNED':
      return `Moved from ${e.fromTechnician ?? 'nobody'} to ${e.toTechnician ?? 'a technician'}`
    case 'STARTED':
      return 'Work started'
    case 'RESOLVED':
      return 'Marked resolved'
    case 'REOPENED':
      return e.actorRole === 'RESIDENT' ? 'Reopened by the resident' : 'Sent back for more work'
    case 'CLOSED':
      return e.actorRole === 'RESIDENT' ? 'Confirmed fixed and closed' : 'Closed'
    case 'CANCELLED':
      return 'Cancelled by the resident'
    case 'NOTE':
      return e.internal ? 'Internal note' : 'Note'
    case 'DUPLICATE_OF':
      return 'Closed as a duplicate'
    case 'DUPLICATE_FOUND':
      return 'Another report linked here'
    default:
      return titleCase(e.type)
  }
}

/** The one action a request is waiting for from the manager, to put on its row. */
export type RowAction = 'assign' | 'start' | 'resolve' | 'close'

export function rowAction(status: RequestStatus): RowAction | null {
  switch (status) {
    case 'OPEN':
      return 'assign'
    case 'ASSIGNED':
      return 'start'
    case 'IN_PROGRESS':
      return 'resolve'
    case 'RESOLVED':
      return 'close'
    default:
      return null
  }
}

export const rowActionLabel: Record<RowAction, string> = { assign: 'Assign', start: 'Start work', resolve: 'Resolve', close: 'Close' }

/** Assigning someone whose trade differs needs a confirmation. A generalist (OTHER) and OTHER requests never do. The same rule the server applies. */
export function tradeMismatch(trade: string, category: string): boolean {
  return trade !== 'OTHER' && category !== 'OTHER' && trade !== category
}

/** Technicians to offer for a request: available ones first, then the right trade, then generalists, then the lightest load, then by name. */
export function technicianOptions(technicians: Technician[], category: string): Technician[] {
  const fit = (t: Technician) => (t.trade === category ? 0 : t.trade === 'OTHER' ? 1 : 2)
  return [...technicians].sort(
    (a, b) => Number(b.active) - Number(a.active) || fit(a) - fit(b) || a.activeJobs - b.activeJobs || a.name.localeCompare(b.name),
  )
}

/** The queue's tabs and what each asks the API for. */
export type QueueTab = 'attention' | RequestStatus | 'all'

export const QUEUE_TABS: { id: QueueTab; label: string }[] = [
  { id: 'attention', label: 'Needs attention' },
  { id: 'OPEN', label: 'Open' },
  { id: 'ASSIGNED', label: 'Assigned' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'RESOLVED', label: 'Resolved' },
  { id: 'CLOSED', label: 'Closed' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'all', label: 'Everything' },
]

export function tabFilter(tab: QueueTab): QueueFilter {
  if (tab === 'attention') return { active: true }
  if (tab === 'all') return {}
  return { status: tab }
}

/** Drops what is empty so it is not sent as a parameter. */
export function cleanFilter(filter: QueueFilter): QueueFilter {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(filter)) {
    if (value === undefined || value === null || value === false) continue
    const v = typeof value === 'string' ? value.trim() : value
    if (v === '') continue
    out[key] = v
  }
  return out as QueueFilter
}
