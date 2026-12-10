import { describe, expect, it } from 'vitest'
import { cleanFilter, dueBounds, formatDay, formatMoney, isFiltered, outcomeText, plural, rowAction, statusLabel } from './format'

describe('labels', () => {
  it('reads enum values as words', () => {
    expect(statusLabel('RETURN_REQUESTED')).toBe('Return requested')
    expect(statusLabel('IN_REPAIR')).toBe('In repair')
  })
  it('counts in words', () => {
    expect(plural(1, 'asset')).toBe('1 asset')
    expect(plural(2, 'person', 'people')).toBe('2 people')
  })
  it('names how an assignment ended', () => {
    expect(outcomeText('TRANSFERRED')).toBe('Handed to someone else')
    expect(outcomeText('LOST')).toBe('Reported lost')
  })
})

describe('dates and money', () => {
  it('reads a calendar day as local, not as midnight UTC', () => {
    expect(formatDay('2026-12-31')).toBe('31 Dec 2026')
    expect(formatDay(null)).toBe('—')
  })
  it('limits a loan to tomorrow through a year ahead', () => {
    expect(dueBounds(new Date(2026, 11, 31))).toEqual({ min: '2027-01-01', max: '2028-01-01' })
  })
  it('says when no price was recorded', () => {
    expect(formatMoney(null)).toBe('Not recorded')
    expect(formatMoney(150000)).toContain('1,50,000')
  })
})

describe('the register', () => {
  it('drops empty filter parts', () => {
    expect(cleanFilter({ status: '', category: 'LAPTOP', search: '   ', page: 0, overdue: false })).toEqual({ category: 'LAPTOP', page: 0 })
  })
  it('knows whether anything is filtering', () => {
    expect(isFiltered({ search: '  ' })).toBe(false)
    expect(isFiltered({ category: 'PHONE' })).toBe(true)
  })
  it('offers one action per status', () => {
    expect(rowAction({ status: 'AVAILABLE' })).toBe('assign')
    expect(rowAction({ status: 'RETURN_REQUESTED' })).toBe('checkin')
    expect(rowAction({ status: 'LOST' })).toBe('found')
    expect(rowAction({ status: 'RETIRED' })).toBeNull()
  })
})
