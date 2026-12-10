import { describe, expect, it } from 'vitest'
import { cleanFilter, duration, eventTitle, idText, localDate, passPattern } from './format'

describe('dates and times', () => {
  it('uses the local calendar date, also just after midnight', () => {
    expect(localDate(new Date(2026, 11, 10, 0, 30))).toBe('2026-12-10')
    expect(localDate(new Date(2026, 11, 31, 12), 1)).toBe('2027-01-01')
  })
  it('writes long stays in hours and days', () => {
    expect(duration(45)).toBe('45 min')
    expect(duration(130)).toBe('2 h 10 min')
    expect(duration(3 * 24 * 60)).toBe('3 days')
  })
})

describe('words and passes', () => {
  it('names identification and events', () => {
    expect(idText({ idType: null, idLast4: null })).toBe('Not recorded')
    expect(idText({ idType: 'PAN', idLast4: '12AB' })).toBe('PAN card ending 12AB')
    expect(eventTitle('WALK_IN')).toBe('Walk-in, let in')
  })
  it('draws the same pattern for the same pass', () => {
    expect(passPattern('VP-100001')).toEqual(passPattern('VP-100001'))
    expect(passPattern('VP-100001')).not.toEqual(passPattern('VP-100002'))
  })
  it('drops empty filters, keeps page zero', () => {
    expect(cleanFilter({ search: ' ', date: '', page: 0 })).toEqual({ page: 0 })
  })
})
