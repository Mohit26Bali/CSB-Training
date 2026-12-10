import { describe, expect, it } from 'vitest'
import type { Purchase } from './api/types'
import { amountOf, cleanFilter, copyOf, countOf, estimate, eventTitle, formatMoney, toInput } from './format'

describe('money', () => {
  it('prefers the price paid and writes it the Indian way', () => {
    expect(amountOf({ actualTotal: null, estimatedTotal: 100 })).toBe(100)
    expect(amountOf({ actualTotal: 90, estimatedTotal: 100 })).toBe(90)
    expect(formatMoney(500000)).toContain('5,00,000')
  })
  it('estimates only whole quantities and positive prices', () => {
    expect(estimate({ quantity: '3', estimatedUnitCost: '10.5' })).toBe(31.5)
    expect(estimate({ quantity: '1.5', estimatedUnitCost: '10' })).toBeNull()
    expect(estimate({ quantity: '1', estimatedUnitCost: '' })).toBeNull()
  })
})

describe('lists and forms', () => {
  it('counts one status or all of them', () => {
    const totals = [
      { status: 'PENDING' as const, count: 2, amount: 1 },
      { status: 'REJECTED' as const, count: 3, amount: 1 },
    ]
    expect(countOf(totals, 'PENDING')).toBe(2)
    expect(countOf(totals, '')).toBe(5)
    expect(countOf(undefined, '')).toBeUndefined()
  })
  it('drops empty filters, keeps page zero', () => {
    expect(cleanFilter({ search: ' ', status: undefined, page: 0 })).toEqual({ page: 0 })
  })
  it('copies a request into a form and back', () => {
    const r = { itemName: 'Chair', category: 'FURNITURE', quantity: 2, estimatedUnitCost: 150.5, justification: 'Back pain' } as Purchase
    expect(toInput(copyOf(r))).toEqual({ itemName: 'Chair', category: 'FURNITURE', quantity: 2, estimatedUnitCost: 150.5, justification: 'Back pain' })
    expect(eventTitle('SUBMITTED')).toBe('Asked for')
  })
})
