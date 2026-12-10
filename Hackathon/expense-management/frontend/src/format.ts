import type { Expense, ExpenseStatus } from './api/types'

export const RECEIPT_FROM = 500
export const MAX_AMOUNT = 500000
export const MAX_AGE_DAYS = 90

export function statusLabel(value: string): string {
  if (value === 'AWAITING_SECOND') return 'Needs second approval'
  if (value === 'RETURNED') return 'Needs changes'
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function formatMoney(amount: number): string {
  return money.format(amount)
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

export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** The oldest and newest day a claim can be for. */
export function claimDates(now = new Date()): { min: string; max: string } {
  return { min: isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - MAX_AGE_DAYS)), max: isoDay(now) }
}

export function needsReceipt(amount: number): boolean {
  return amount >= RECEIPT_FROM
}

/** Whether this manager can decide the claim: waiting, not their own, and not the one who already gave the first of two approvals. */
export function canDecide(e: Pick<Expense, 'status' | 'employeeUsername' | 'firstApprovedBy'>, me: string): boolean {
  if (e.employeeUsername === me) return false
  if (e.status === 'PENDING') return true
  return e.status === 'AWAITING_SECOND' && e.firstApprovedBy !== me
}

export const REVIEW_TABS: { value: '' | ExpenseStatus; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'AWAITING_SECOND', label: 'Second approval' },
  { value: 'APPROVED', label: 'To pay' },
  { value: 'RETURNED', label: 'Returned' },
  { value: 'PAID', label: 'Paid' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: '', label: 'Everything' },
]

export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== false && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}
