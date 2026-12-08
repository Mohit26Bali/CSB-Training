import { describe, expect, it } from 'vitest'
import { copiesText, formatDate, formatDay, formatMoney, latestYear, plural, statusLabel, waitingText } from './format'

describe('words', () => {
  it('writes statuses, counts and missing dates', () => {
    expect(statusLabel('RESERVED')).toBe('Reserved')
    expect(plural(1, 'day')).toBe('1 day')
    expect(plural(3, 'day')).toBe('3 days')
    expect(formatDate(null)).toBe('—')
  })

  it('says how long a reservation has waited', () => {
    expect(waitingText(0)).toBe('since today')
    expect(waitingText(1)).toBe('for 1 day')
    expect(waitingText(6)).toBe('for 6 days')
  })

  it('shows copies on the shelf', () => {
    expect(copiesText(3, 4)).toBe('3 of 4 in')
  })
})

describe('dates and money', () => {
  it('reads a day as the local calendar day, so it never shifts', () => {
    expect(formatDay('2026-03-01')).toBe(new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(2026, 2, 1)))
  })

  it('writes rupees without paise', () => {
    expect(formatMoney(1250)).toContain('1,250')
    expect(formatMoney(1250)).not.toContain('.')
  })

  it('allows a publication year up to next year', () => {
    expect(latestYear(new Date(2026, 11, 7))).toBe(2027)
  })
})
