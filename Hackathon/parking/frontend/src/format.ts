/** Display helpers with no React in them, so they are easy to test. */

import type { Slot } from './api/types'

/** "MAINTENANCE" -> "Maintenance", "IN_USE" -> "In use" */
export function statusLabel(status: string): string {
  const text = status.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A date and time. */
export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** A date only. */
export function formatDay(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(iso))
}

/** "1 slot", "3 slots" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** 0 -> "Ground floor", 2 -> "Floor 2" */
export function floorName(floor: number): string {
  return floor === 0 ? 'Ground floor' : `Floor ${floor}`
}

const DAY = 24 * 60 * 60 * 1000

/** How long a request has waited: "today", "1 day", "6 days", "3 weeks". `now` is passed in so the result can be tested. */
export function waited(iso: string | null, now: number): string {
  if (!iso) return ''
  const days = Math.max(0, Math.floor((now - new Date(iso).getTime()) / DAY))
  if (days === 0) return 'today'
  if (days < 14) return plural(days, 'day')
  return plural(Math.floor(days / 7), 'week')
}

/** What the admin is told before approving a request ahead of earlier ones: null when nobody is passed over. */
export function skipNotice(position: number | null): string | null {
  if (!position || position <= 1) return null
  const ahead = position - 1
  return `${plural(ahead, 'earlier request')} ${ahead === 1 ? 'is' : 'are'} still waiting. Approving this one first passes ${ahead === 1 ? 'it' : 'them'} over.`
}

/** What the admin is told before giving a slot on another floor than the one asked for: null when it matches or there was no preference. */
export function floorNotice(preferred: number | null, given: number): string | null {
  if (preferred === null || preferred === given) return null
  return `They asked for ${floorName(preferred).toLowerCase()}; this slot is on ${floorName(given).toLowerCase()}.`
}

/** The state of a slot as one word for the map: a held bay is "In use" whatever its own status. */
export function bayState(slot: Pick<Slot, 'status' | 'occupied'>): 'free' | 'used' | 'reserved' | 'closed' {
  if (slot.occupied) return 'used'
  if (slot.status === 'RESERVED') return 'reserved'
  if (slot.status === 'MAINTENANCE') return 'closed'
  return 'free'
}

export const bayWord: Record<ReturnType<typeof bayState>, string> = { free: 'Free', used: 'In use', reserved: 'Reserved', closed: 'Closed' }

/** The classes of a bay tile: its state sets the colour bar and the background. */
export function bayClass(slot: Pick<Slot, 'status' | 'occupied'>): string {
  return `bay bay-${bayState(slot)}`
}

/** "F1-02 · Floor 1" */
export function slotLine(s: Pick<Slot, 'code' | 'floor'>): string {
  return `${s.code} · ${floorName(s.floor)}`
}

/** Whole-number percent bar width, kept between 0 and 100. */
export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)))
}
