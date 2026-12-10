import type { Comment, Ticket, TicketEvent, TicketStatus } from './api/types'

export function statusLabel(value: string): string {
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`
}

const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

export function formatDateTime(iso: string | null): string {
  return iso ? timeFormat.format(new Date(iso)) : '—'
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

export function formatDay(iso: string): string {
  return dayFormat.format(new Date(iso))
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export type Tone = 'bad' | 'warn' | 'ok' | 'none'

/** The deadline in words: the state first, so it never depends on colour. */
export function slaText(t: Pick<Ticket, 'slaState' | 'dueAt' | 'status'>, forEmployee = false): { text: string; tone: Tone } | null {
  switch (t.slaState) {
    case 'PAUSED':
      return t.status === 'CANCELLED' ? null : { text: `Clock paused: waiting for ${forEmployee ? 'your reply' : 'the employee'}`, tone: 'warn' }
    case 'BREACHED':
      return { text: `Overdue: was due ${formatDateTime(t.dueAt)}`, tone: 'bad' }
    case 'AT_RISK':
      return { text: `At risk: due ${formatDateTime(t.dueAt)}`, tone: 'warn' }
    case 'ON_TRACK':
      return { text: `Due ${formatDateTime(t.dueAt)}`, tone: 'none' }
    case 'MET':
      return { text: 'Resolved in time', tone: 'ok' }
    case 'MISSED':
      return { text: 'Resolved late', tone: 'bad' }
    default:
      return null
  }
}

export function employeePrompt(t: Pick<Ticket, 'status' | 'employeeActions'>): string | null {
  if (t.status === 'WAITING_ON_EMPLOYEE') return 'We need your answer to carry on.'
  if (t.status === 'RESOLVED') return t.employeeActions.includes('REOPEN') ? 'Did that fix it? Confirm, or tell us it is still broken.' : 'Did that fix it? You can confirm it.'
  return null
}

export const QUEUE_TABS: { id: string; label: string }[] = [
  { id: 'active', label: 'Needs attention' },
  { id: 'OPEN', label: 'Open' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'WAITING_ON_EMPLOYEE', label: 'Waiting' },
  { id: 'RESOLVED', label: 'Resolved' },
  { id: 'CLOSED', label: 'Closed' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'all', label: 'Everything' },
]

export function tabFilter(tab: string): { status?: TicketStatus; active?: boolean } {
  if (tab === 'active') return { active: true }
  if (tab === 'all') return {}
  return { status: tab as TicketStatus }
}

export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== false && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}

export function moveLabel(from: TicketStatus, to: TicketStatus): string {
  switch (to) {
    case 'IN_PROGRESS':
      return from === 'OPEN' ? 'Start work' : from === 'RESOLVED' ? 'Reopen' : 'Resume work'
    case 'WAITING_ON_EMPLOYEE':
      return 'Ask the employee'
    case 'RESOLVED':
      return 'Resolve'
    case 'CLOSED':
      return 'Close'
    default:
      return statusLabel(to)
  }
}

const EVENT_TITLES: Record<string, string> = {
  RAISED: 'Ticket raised',
  ASSIGNED: 'Assigned',
  UNASSIGNED: 'Put back in the queue',
  STARTED: 'Work started',
  WAITING: 'Question for the employee',
  RESUMED: 'Back to work',
  RESOLVED: 'Resolved',
  REOPENED: 'Reopened',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
  TRIAGED: 'Details corrected',
  ATTACHED: 'File added',
}

export interface Entry {
  key: string
  title: string
  who: string
  agent: boolean
  at: string
  text: string | null
  kind: 'message' | 'note' | 'event'
}

/** Messages and decisions in one line of time, oldest first. */
export function conversation(comments: Comment[], events: TicketEvent[]): Entry[] {
  const messages: Entry[] = comments.map((c) => ({
    key: `c${c.id}`,
    title: c.internal ? 'Internal note' : c.authorRole === 'EMPLOYEE' ? 'Employee wrote' : 'Support replied',
    who: c.authorName,
    agent: c.authorRole === 'SUPPORT_AGENT',
    at: c.createdAt,
    text: c.body,
    kind: c.internal ? 'note' : 'message',
  }))
  const decisions: Entry[] = events.map((e) => ({
    key: `e${e.id}`,
    title: EVENT_TITLES[e.type] ?? statusLabel(e.type),
    who: e.actorName,
    agent: e.actorRole === 'SUPPORT_AGENT',
    at: e.at,
    text: e.note,
    kind: 'event',
  }))
  return [...messages, ...decisions].sort((a, b) => a.at.localeCompare(b.at))
}
