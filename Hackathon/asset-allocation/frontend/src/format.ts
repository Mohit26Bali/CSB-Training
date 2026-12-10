import type { Asset, AssetFilter, AssignmentStatus } from './api/types'

/** RETURN_REQUESTED reads as "Return requested". */
export function statusLabel(value: string): string {
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export function formatMoney(amount: number | null): string {
  return amount === null ? 'Not recorded' : money.format(amount)
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })

/** A date such as 2026-12-31 is a calendar day, not midnight UTC, so it is read as local. */
export function formatDay(iso: string | null): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return dayFormat.format(new Date(y, m - 1, d))
}

export function formatDateTime(iso: string | null): string {
  return iso ? timeFormat.format(new Date(iso)) : '—'
}

/** The date a loan can be set to at the latest and the earliest, as yyyy-mm-dd, for the date input. */
export function dueBounds(today: Date, maxDays = 366): { min: string; max: string } {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const shift = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + days)
  return { min: iso(shift(1)), max: iso(shift(maxDays)) }
}

export const REGISTER_TABS: { id: string; label: string }[] = [
  { id: '', label: 'Everything' },
  { id: 'AVAILABLE', label: 'Available' },
  { id: 'ASSIGNED', label: 'Assigned' },
  { id: 'RETURN_REQUESTED', label: 'Return requested' },
  { id: 'IN_REPAIR', label: 'In repair' },
  { id: 'LOST', label: 'Lost' },
  { id: 'RETIRED', label: 'Retired' },
]

/** Drops the empty parts of a filter, so the same view always has the same query key and URL. */
export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && v !== false && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}

export function isFiltered(filter: AssetFilter): boolean {
  return Boolean(filter.category || filter.search?.trim())
}

export type AssetAction = 'assign' | 'checkin' | 'repair' | 'repaired' | 'found'

/** The one action offered on a register row. Everything else is in the asset's drawer. */
export function rowAction(asset: Pick<Asset, 'status'>): AssetAction | null {
  switch (asset.status) {
    case 'AVAILABLE':
      return 'assign'
    case 'ASSIGNED':
    case 'RETURN_REQUESTED':
      return 'checkin'
    case 'IN_REPAIR':
      return 'repaired'
    case 'LOST':
      return 'found'
    default:
      return null
  }
}

export const actionLabel: Record<AssetAction, string> = {
  assign: 'Assign',
  checkin: 'Check in',
  repair: 'Send to repair',
  repaired: 'Repaired',
  found: 'Found',
}

/** How an assignment ended, in words. */
export function outcomeText(status: AssignmentStatus): string {
  switch (status) {
    case 'RETURNED':
      return 'Checked in'
    case 'TRANSFERRED':
      return 'Handed to someone else'
    case 'CANCELLED':
      return 'Hand-over cancelled'
    case 'LOST':
      return 'Reported lost'
    case 'RETURN_REQUESTED':
      return 'Return requested'
    default:
      return 'Held now'
  }
}

export const EVENT_TITLES: Record<string, string> = {
  REGISTERED: 'Registered',
  EDITED: 'Edited',
  STATUS_CHANGED: 'Status changed',
  ASSIGNED: 'Assigned',
  RETURN_REQUESTED: 'Return requested',
  RETURN_WITHDRAWN: 'Return withdrawn',
  CHECKED_IN: 'Checked in',
  TRANSFERRED: 'Transferred',
  CANCELLED: 'Hand-over cancelled',
  DUE_DATE_CHANGED: 'Due date changed',
  LOST: 'Lost',
  FOUND: 'Found',
}
