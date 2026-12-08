import { describe, expect, it } from 'vitest'
import type { Rival } from './api/types'
import { addDays, cancelDeadline, formatDay, formatMoney, isoDay, parseDay, plural, rivalList, spanColumns, statusLabel, stayText } from './format'

const rival = (guestName: string, checkIn: string, checkOut: string): Rival => ({ number: 'HB-4001', guestName, checkIn, checkOut, requestedAt: '2026-12-01T10:00:00' })

describe('dates', () => {
  it('reads a day as the local calendar day and adds days across months and years', () => {
    expect(isoDay(parseDay('2026-03-01'))).toBe('2026-03-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('names the last day to cancel as the day before check-in', () => {
    expect(cancelDeadline('2026-12-10')).toBe(formatDay('2026-12-09'))
    expect(cancelDeadline('2027-01-01')).toBe(formatDay('2026-12-31'))
  })

  it('writes a stay', () => {
    expect(stayText('2026-12-08', '2026-12-11')).toBe(`${formatDay('2026-12-08')} to ${formatDay('2026-12-11')}`)
  })
})

describe('words', () => {
  it('writes statuses, counts and money', () => {
    expect(statusLabel('IN_STAY')).toBe('In stay')
    expect(plural(1, 'night')).toBe('1 night')
    expect(plural(3, 'night')).toBe('3 nights')
    expect(formatMoney(15000)).toContain('15,000')
  })

  it('lists the other requests and counts the rest', () => {
    const rivals = ['A', 'B', 'C', 'D'].map((n) => rival(n, '2026-12-08', '2026-12-10'))
    expect(rivalList(rivals.slice(0, 2))).toBe(`A (${stayText('2026-12-08', '2026-12-10')}), B (${stayText('2026-12-08', '2026-12-10')})`)
    expect(rivalList(rivals)).toContain('and 1 more')
  })
})

describe('the month grid', () => {
  it('puts a stay on the columns of its nights, leaving the check-out day free', () => {
    expect(spanColumns({ checkIn: '2026-12-03', checkOut: '2026-12-06' }, '2026-12-01', 31)).toEqual({ start: 3, end: 6 })
  })

  it('cuts a stay that crosses a month edge at the edge', () => {
    expect(spanColumns({ checkIn: '2026-11-28', checkOut: '2026-12-02' }, '2026-12-01', 31)).toEqual({ start: 1, end: 2 })
    expect(spanColumns({ checkIn: '2026-12-30', checkOut: '2027-01-03' }, '2026-12-01', 31)).toEqual({ start: 30, end: 32 })
  })
})
