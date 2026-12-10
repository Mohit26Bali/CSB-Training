import type { IdType, Visit } from './api/types'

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

export function formatDay(date: string): string {
  return dayFormat.format(new Date(date.length === 10 ? `${date}T00:00` : date))
}

/** A calendar date in the browser's own zone (toISOString would give yesterday in India until 5:30 in the morning). */
export function localDate(when = new Date(), addDays = 0): string {
  const d = new Date(when.getFullYear(), when.getMonth(), when.getDate() + addDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function expected(v: Pick<Visit, 'expectedDate' | 'expectedTime'>): string {
  return formatDay(v.expectedDate) + (v.expectedTime ? ` at ${v.expectedTime.slice(0, 5)}` : '')
}

export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return hours < 48 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} days`
}

export const ID_TYPES: { value: IdType; label: string }[] = [
  { value: 'AADHAAR', label: 'Aadhaar' },
  { value: 'PAN', label: 'PAN card' },
  { value: 'PASSPORT', label: 'Passport' },
  { value: 'DRIVING_LICENCE', label: 'Driving licence' },
  { value: 'VOTER_ID', label: 'Voter ID' },
  { value: 'OTHER', label: 'Other ID' },
]

export function idText(v: Pick<Visit, 'idType' | 'idLast4'>): string {
  if (!v.idType) return 'Not recorded'
  return `${ID_TYPES.find((t) => t.value === v.idType)?.label ?? v.idType} ending ${v.idLast4}`
}

export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}

const EVENT_TITLES: Record<string, string> = {
  INVITED: 'Invited',
  CHANGED: 'Invitation changed',
  CANCELLED: 'Cancelled',
  WALK_IN: 'Walk-in, let in',
  CHECKED_IN: 'Checked in',
  CHECKED_OUT: 'Checked out',
  REFUSED: 'Entry refused',
  UNDONE: 'Check-in undone',
}

export function eventTitle(type: string): string {
  return EVENT_TITLES[type] ?? statusLabel(type)
}

/** A deterministic pattern of squares from the pass code: it looks like a QR code and is the same every time for one pass. */
export function passPattern(code: string, size = 11): boolean[][] {
  let seed = [...code].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const finder = (r: number, c: number) => {
    const inBox = (r0: number, c0: number) => r >= r0 && r < r0 + 3 && c >= c0 && c < c0 + 3
    return inBox(0, 0) || inBox(0, size - 3) || inBox(size - 3, 0)
  }
  return Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => (finder(r, c) ? !(r % 3 === 1 && c % 3 === 1) : next() > 0.5)))
}
