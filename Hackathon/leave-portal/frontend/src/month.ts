/** The month grid and who is away on each day. No React, so it is easy to test. */

import type { Leave } from './api/types'
import { parseDay, toIso } from './dates'

/** "2026-12" */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** All cells of the month grid, Monday first, padded with the neighbouring months' days to whole weeks. */
export function monthDays(first: Date): Date[] {
  const start = new Date(first.getFullYear(), first.getMonth(), 1)
  start.setDate(1 - ((start.getDay() + 6) % 7))
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  const days: Date[] = []
  for (let d = new Date(start); d <= last || d.getDay() !== 1; d.setDate(d.getDate() + 1)) days.push(new Date(d))
  return days
}

/** For each weekday, the approved leave covering it. Weekends are not working days, so nobody is "away" on them. */
export function awayByDay(items: Leave[]): Map<string, Leave[]> {
  const map = new Map<string, Leave[]>()
  for (const leave of items) {
    const end = parseDay(leave.endDate)
    for (const d = parseDay(leave.startDate); d <= end; d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 0 || d.getDay() === 6) continue
      const iso = toIso(d)
      map.set(iso, [...(map.get(iso) ?? []), leave])
    }
  }
  return map
}

/** "Annual leave" -> "Annual" */
export function shortType(label: string): string {
  return label.replace(/ leave$/i, '')
}
