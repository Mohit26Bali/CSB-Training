import { describe, expect, it } from 'vitest'
import type { DayLoad } from './api/types'
import { dayRange, fits, formatDate, formatDay, formatMoney, isoDay, parseDay, plural, statusLabel } from './format'

const load = (...free: number[]): DayLoad[] => free.map((f, i) => ({ date: `2026-12-${10 + i}`, booked: 5 - f, bays: 5, free: Math.max(0, f) }))

describe('day picking', () => {
  it('needs a free bay on every day of the service', () => {
    const days = load(1, 2, 0, 3)
    expect(fits(days, 0, 1)).toBe(true)
    expect(fits(days, 0, 2)).toBe(true)
    expect(fits(days, 1, 2)).toBe(false)
    expect(fits(days, 2, 1)).toBe(false)
  })

  it('refuses a service that would run past the days that are known', () => {
    expect(fits(load(5, 5), 1, 2)).toBe(false)
  })
})

describe('dates and words', () => {
  it('reads a day as the local calendar day', () => {
    expect(isoDay(parseDay('2026-03-01'))).toBe('2026-03-01')
  })

  it('writes one day or a range', () => {
    expect(dayRange('2026-12-08', '2026-12-08')).toBe(formatDay('2026-12-08'))
    expect(dayRange('2026-12-08', '2026-12-09')).toBe(`${formatDay('2026-12-08')} to ${formatDay('2026-12-09')}`)
  })

  it('writes statuses, counts, money and missing dates', () => {
    expect(statusLabel('IN_SERVICE')).toBe('In service')
    expect(plural(1, 'bay')).toBe('1 bay')
    expect(plural(3, 'bay')).toBe('3 bays')
    expect(formatMoney(250000)).toContain('2,50,000')
    expect(formatDate(null)).toBe('—')
  })
})
