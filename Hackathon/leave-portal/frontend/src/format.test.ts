import { describe, expect, it } from 'vitest'
import type { Balance, Leave } from './api/types'
import { formatRange, parseDay, toIso, workingDays } from './dates'
import { awayList, balanceYear, formatDate, isUpcoming, plural, requestPreview, statusLabel, yearWindow } from './format'
import { awayByDay, monthDays, monthKey, shortType } from './month'

const today = new Date(2026, 11, 2)
const annual: Balance = { leaveType: 'ANNUAL', label: 'Annual leave', tracked: true, allocated: 18, used: 4, pending: 1, available: 13 }

describe('years', () => {
  it('allows last year to next year', () => {
    expect(yearWindow(today)).toEqual({ first: 2025, current: 2026, last: 2027 })
  })

  it('takes the balance year from the start date, and none outside the window', () => {
    expect(balanceYear('2027-02-01', today)).toBe(2027)
    expect(balanceYear('2026-12-31', today)).toBe(2026)
    expect(balanceYear('2029-01-01', today)).toBeNull()
    expect(balanceYear('', today)).toBeNull()
  })
})

describe('request preview', () => {
  it('counts working days and says what is left in that year', () => {
    const p = requestPreview('2027-02-01', '2027-02-05', { ...annual, available: 18 }, 2027)
    expect(p.text).toContain('5 working days')
    expect(p.text).toContain('18 days of 2027 annual leave available; 13 left after this')
    expect(p.short).toBe(false)
  })

  it('warns when the balance does not cover it', () => {
    const p = requestPreview('2027-02-01', '2027-02-05', { ...annual, available: 2 }, 2027)
    expect(p.short).toBe(true)
    expect(p.text).toContain('3 too few')
  })

  it('says nothing about a balance for unlimited leave or before the dates are picked', () => {
    expect(requestPreview('', '', undefined, 2026).text).toBe('Pick your dates to see how many working days this uses.')
    expect(requestPreview('2026-12-07', '2026-12-07', { ...annual, tracked: false }, 2026).text).toBe('1 working day (weekends are not counted).')
  })
})

describe('words', () => {
  it('writes statuses, counts and missing dates', () => {
    expect(statusLabel('PENDING')).toBe('Pending')
    expect(plural(1, 'day')).toBe('1 day')
    expect(plural(2, 'day')).toBe('2 days')
    expect(formatDate(null)).toBe('—')
    expect(shortType('Annual leave')).toBe('Annual')
  })

  it('lists who is away and counts the rest', () => {
    const away = ['A', 'B', 'C', 'D', 'E'].map((employeeName) => ({ employeeName, startDate: '2026-12-07', endDate: '2026-12-07' }))
    expect(awayList(away)).toBe(`A (${formatRange('2026-12-07', '2026-12-07')}), B (${formatRange('2026-12-07', '2026-12-07')}), C (${formatRange('2026-12-07', '2026-12-07')}) and 2 more`)
  })

  it('treats waiting or approved leave that is not over as upcoming', () => {
    expect(isUpcoming({ status: 'APPROVED', endDate: '2026-12-02' }, '2026-12-02')).toBe(true)
    expect(isUpcoming({ status: 'PENDING', endDate: '2026-12-01' }, '2026-12-02')).toBe(false)
    expect(isUpcoming({ status: 'CANCELLED', endDate: '2027-01-01' }, '2026-12-02')).toBe(false)
  })
})

describe('calendar', () => {
  it('builds whole weeks starting on Monday', () => {
    const days = monthDays(new Date(2026, 11, 1))
    expect(days.length % 7).toBe(0)
    expect(toIso(days[0])).toBe('2026-11-30')
    expect(toIso(days[days.length - 1])).toBe('2027-01-03')
    expect(monthKey(parseDay('2026-12-01'))).toBe('2026-12')
  })

  it('marks weekdays only', () => {
    const leave = { id: 1, startDate: '2026-12-04', endDate: '2026-12-07' } as Leave // Friday to Monday
    expect([...awayByDay([leave]).keys()]).toEqual(['2026-12-04', '2026-12-07'])
    expect(workingDays('2026-12-04', '2026-12-07')).toBe(2)
  })
})
