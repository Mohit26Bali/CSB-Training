import type { Purchase, PurchaseInput, RequestStatus, StatusTotal } from './api/types'

export function statusLabel(value: string): string {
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

const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDateTime(iso: string | null): string {
  return iso ? timeFormat.format(new Date(iso)) : '—'
}

export function formatDay(iso: string): string {
  return dayFormat.format(new Date(iso))
}

/** The money a request stands for: the price paid once known, otherwise the estimate. */
export function amountOf(r: Pick<Purchase, 'actualTotal' | 'estimatedTotal'>): number {
  return r.actualTotal ?? r.estimatedTotal
}

export const STATUSES: RequestStatus[] = ['PENDING', 'APPROVED', 'ORDERED', 'DELIVERED', 'REJECTED', 'WITHDRAWN', 'CANCELLED']

export function countOf(totals: StatusTotal[] | undefined, status: RequestStatus | ''): number | undefined {
  if (!totals) return undefined
  return totals.filter((t) => !status || t.status === status).reduce((sum, t) => sum + t.count, 0)
}

export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}

const EVENT_TITLES: Record<string, string> = {
  SUBMITTED: 'Asked for',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ORDERED: 'Ordered',
  DELIVERED: 'Delivered',
  WITHDRAWN: 'Withdrawn',
  CANCELLED: 'Cancelled',
}

export function eventTitle(type: string): string {
  return EVENT_TITLES[type] ?? statusLabel(type)
}

export interface RequestForm {
  itemName: string
  category: string
  quantity: string
  estimatedUnitCost: string
  justification: string
}

export const EMPTY_FORM: RequestForm = { itemName: '', category: '', quantity: '1', estimatedUnitCost: '', justification: '' }

/** "Raise again": the same request as a new, editable form. */
export function copyOf(r: Purchase): RequestForm {
  return {
    itemName: r.itemName,
    category: r.category,
    quantity: String(r.quantity),
    estimatedUnitCost: String(r.estimatedUnitCost),
    justification: r.justification,
  }
}

export function toInput(f: RequestForm): PurchaseInput {
  return { ...f, quantity: Number(f.quantity), estimatedUnitCost: Number(f.estimatedUnitCost) }
}

export function estimate(f: Pick<RequestForm, 'quantity' | 'estimatedUnitCost'>): number | null {
  const quantity = Number(f.quantity)
  const cost = Number(f.estimatedUnitCost)
  return Number.isInteger(quantity) && quantity > 0 && cost > 0 ? quantity * cost : null
}
