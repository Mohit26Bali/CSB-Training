import { describe, expect, it } from 'vitest'
import { cleanFilter, countOf, coverage, isOpen, isUndecided, localDate, statusLabel } from './format'

describe('words and dates', () => {
  it('names the waiting state plainly', () => {
    expect(statusLabel('NEEDS_INFO')).toBe('Needs information')
    expect(statusLabel('IN_REPAIR')).toBe('In repair')
  })
  it('uses the local calendar date, also just after midnight', () => {
    expect(localDate(new Date(2026, 11, 11, 0, 30))).toBe('2026-12-11')
  })
})

describe('claims', () => {
  it('knows which are open and which undecided', () => {
    expect(isOpen('IN_REPAIR')).toBe(true)
    expect(isOpen('WITHDRAWN')).toBe(false)
    expect(isUndecided('NEEDS_INFO')).toBe(true)
    expect(isUndecided('APPROVED')).toBe(false)
  })
  it('says how long the cover lasts', () => {
    const base = { warrantyEnd: '2027-01-01', warrantyActive: true, expiringSoon: false, daysLeft: 100 }
    expect(coverage(base).tone).toBe('ok')
    expect(coverage({ ...base, expiringSoon: true, daysLeft: 0 }).text).toBe('Last day of warranty')
    expect(coverage({ ...base, warrantyActive: false }).tone).toBe('bad')
  })
  it('counts and filters', () => {
    expect(countOf([{ status: 'PENDING', count: 2 }, { status: 'REJECTED', count: 3 }], '')).toBe(5)
    expect(cleanFilter({ search: ' ', page: 0 })).toEqual({ page: 0 })
  })
})
