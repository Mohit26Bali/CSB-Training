import { describe, expect, it } from 'vitest'
import { canDecide, claimDates, cleanFilter, formatDay, formatMoney, needsReceipt, statusLabel } from './format'

describe('words and numbers', () => {
  it('labels statuses, money and days', () => {
    expect(statusLabel('AWAITING_SECOND')).toBe('Needs second approval')
    expect(statusLabel('RETURNED')).toBe('Needs changes')
    expect(statusLabel('PAID')).toBe('Paid')
    expect(formatMoney(150000)).toContain('1,50,000')
    expect(formatDay('2026-12-31')).toBe('31 Dec 2026')
  })
})

describe('claim rules', () => {
  it('limits the date to the last ninety days', () => {
    expect(claimDates(new Date(2026, 11, 31))).toEqual({ min: '2026-10-02', max: '2026-12-31' })
  })
  it('asks for a receipt from 500', () => {
    expect(needsReceipt(499.99)).toBe(false)
    expect(needsReceipt(500)).toBe(true)
  })
  it('knows who may decide', () => {
    const claim = { status: 'PENDING' as const, employeeUsername: 'emp', firstApprovedBy: null }
    expect(canDecide(claim, 'manager')).toBe(true)
    expect(canDecide(claim, 'emp')).toBe(false)
    expect(canDecide({ ...claim, status: 'AWAITING_SECOND', firstApprovedBy: 'manager' }, 'manager')).toBe(false)
    expect(canDecide({ ...claim, status: 'AWAITING_SECOND', firstApprovedBy: 'manager' }, 'other')).toBe(true)
    expect(canDecide({ ...claim, status: 'APPROVED' }, 'manager')).toBe(false)
  })
  it('drops empty filters', () => {
    expect(cleanFilter({ search: ' ', page: 0 })).toEqual({ page: 0 })
  })
})
