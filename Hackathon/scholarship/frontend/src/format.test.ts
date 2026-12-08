import { describe, expect, it } from 'vitest'
import { awardsText, comparison, criteriaText, daysLeft, deadlineText, excerpt, formatMoney, percent, plural, previewMeetsCriteria, previewScore, statusLabel, waited } from './format'

const TODAY = new Date(2026, 11, 8, 15, 30)

describe('statusLabel', () => {
  it('says what each status means', () => {
    expect(statusLabel('SUBMITTED')).toBe('Waiting for a decision')
    expect(statusLabel('WITHDRAWN')).toBe('Withdrawn')
    expect(statusLabel('APPROVED')).toBe('Approved')
  })
})

describe('deadlines', () => {
  it('counts whole days and treats the deadline day as open', () => {
    expect(daysLeft('2026-12-08', TODAY)).toBe(0)
    expect(daysLeft('2026-12-13', TODAY)).toBe(5)
    expect(daysLeft('2026-12-05', TODAY)).toBe(-3)
  })
  it('writes them in words', () => {
    expect(deadlineText('2026-12-08', TODAY)).toBe('Closes today')
    expect(deadlineText('2026-12-09', TODAY)).toBe('Closes tomorrow')
    expect(deadlineText('2026-12-13', TODAY)).toBe('5 days left')
    expect(deadlineText('2026-12-07', TODAY)).toBe('Closed yesterday')
    expect(deadlineText('2026-12-05', TODAY)).toBe('Closed 3 days ago')
  })
})

describe('money, plural and criteria', () => {
  it('formats rupees and counts', () => {
    expect(formatMoney(50000)).toContain('50,000')
    expect(plural(1, 'award')).toBe('1 award')
    expect(plural(3, 'award')).toBe('3 awards')
  })
  it('describes the criteria in plain words', () => {
    const text = criteriaText({ minGpa: 7, maxFamilyIncome: 400000 })
    expect(text).toContain('CGPA of at least 7.00')
    expect(text).toContain('4,00,000')
  })
})

describe('awardsText', () => {
  it('handles no limit, all free, some left and none left', () => {
    expect(awardsText({ awards: null, awardsLeft: null })).toBe('No limit on awards')
    expect(awardsText({ awards: 3, awardsLeft: 3 })).toBe('3 awards')
    expect(awardsText({ awards: 3, awardsLeft: 1 })).toBe('1 of 3 awards left')
    expect(awardsText({ awards: 3, awardsLeft: 0 })).toBe('0 of 3 awards left')
  })
})

describe('the score preview', () => {
  it('matches the server formula: 60 for CGPA, 40 for need', () => {
    expect(previewScore(10, 0, 1_000_000)).toBe(100)
    expect(previewScore(9, 100_000, 1_000_000)).toBe(90)
    expect(previewScore(8, 1_000_000, 1_000_000)).toBe(48)
    expect(previewScore(10, 2_000_000, 1_000_000)).toBe(60)
  })
  it('meets the criteria on both counts, the boundary included', () => {
    const p = { minGpa: 8, maxFamilyIncome: 500_000 }
    expect(previewMeetsCriteria(8, 500_000, p)).toBe(true)
    expect(previewMeetsCriteria(7.99, 100, p)).toBe(false)
    expect(previewMeetsCriteria(9, 500_001, p)).toBe(false)
  })
})

describe('comparison', () => {
  it('spells out each criterion for the reviewer', () => {
    const c = comparison(9, 568_000, { minGpa: 8, maxFamilyIncome: 800_000 })
    expect(c.gpa).toBe('CGPA 9.00 (minimum 8.00): meets it')
    expect(c.income).toContain('within it')
    expect(c.meets).toBe(true)
    const bad = comparison(6.5, 900_000, { minGpa: 8, maxFamilyIncome: 800_000 })
    expect(bad.gpa).toContain('below it')
    expect(bad.income).toContain('above it')
    expect(bad.meets).toBe(false)
  })
})

describe('excerpt, percent and waited', () => {
  it('keeps short text and cuts long text at a word', () => {
    expect(excerpt('short')).toBe('short')
    const long = 'word '.repeat(60)
    const cut = excerpt(long, 50)
    expect(cut.endsWith('…')).toBe(true)
    expect(cut.length).toBeLessThanOrEqual(51)
  })
  it('keeps a percent in range', () => {
    expect(percent(0.294)).toBe(29)
    expect(percent(1.4)).toBe(100)
    expect(percent(-1)).toBe(0)
  })
  it('says how long an application has waited', () => {
    const now = new Date('2026-12-08T12:00:00').getTime()
    expect(waited('2026-12-08T08:00:00', now)).toBe('today')
    expect(waited('2026-12-02T08:00:00', now)).toBe('6 days')
    expect(waited('2026-11-17T08:00:00', now)).toBe('3 weeks')
    expect(waited(null, now)).toBe('')
  })
})
