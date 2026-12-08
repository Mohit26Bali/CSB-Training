/** Display helpers with no React in them, so they are easy to test. */

import type { Room } from './api/types'

/** "DORMITORY" -> "Dormitory", "IN_STAY" -> "In stay" */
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

/** "1 bed", "3 beds" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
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

/** "Aarav", "Aarav and Diya", "Aarav, Diya and 2 others" */
export function nameList(names: string[], limit = 2): string {
  if (names.length <= limit) return names.length === 2 ? `${names[0]} and ${names[1]}` : names.join(', ')
  const rest = names.length - limit
  return `${names.slice(0, limit).join(', ')} and ${rest} ${rest === 1 ? 'other' : 'others'}`
}

/** What a warden is told before approving a request ahead of earlier ones: null when nobody is passed over. */
export function skipNotice(position: number | null): string | null {
  if (!position || position <= 1) return null
  const ahead = position - 1
  return `${plural(ahead, 'earlier request')} ${ahead === 1 ? 'is' : 'are'} still waiting. Approving this one first passes ${ahead === 1 ? 'it' : 'them'} over.`
}

/** What a warden is told before putting a student in a room of another type than they asked for: null when it matches or there was no preference. */
export function typeNotice(preferred: string | null, given: string): string | null {
  if (!preferred || preferred === given) return null
  return `They asked for a ${statusLabel(preferred).toLowerCase()} room; this one is ${statusLabel(given).toLowerCase()}.`
}

/** Beds as text for a room: "1 of 2 beds taken". */
export function bedsText(occupied: number, capacity: number): string {
  return `${occupied} of ${plural(capacity, 'bed')} taken`
}

/** Whole-number percent bar width, kept between 0 and 100. */
export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)))
}

/** "A-103 · Double · floor 1 · 2 beds free" */
export function roomLine(r: Pick<Room, 'number' | 'type' | 'floor' | 'bedsLeft'>): string {
  return `${r.number} · ${statusLabel(r.type)} · floor ${r.floor} · ${plural(r.bedsLeft, 'bed')} free`
}
