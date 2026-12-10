import { describe, expect, it } from 'vitest'
import { cleanFilter, countOf, isFinished, jobForm, jobInput, moveLabel, statusLabel } from './format'

describe('words', () => {
  it('names stages and moves', () => {
    expect(statusLabel('SCREENING')).toBe('Screening')
    expect(moveLabel('INTERVIEW')).toBe('Move to interview')
    expect(moveLabel('REJECTED')).toBe('Reject')
    expect(isFinished('WITHDRAWN')).toBe(true)
    expect(isFinished('INTERVIEW')).toBe(false)
  })
})

describe('lists and forms', () => {
  it('counts one stage or all of them', () => {
    const totals = [
      { status: 'SUBMITTED' as const, count: 2 },
      { status: 'REJECTED' as const, count: 3 },
    ]
    expect(countOf(totals, 'REJECTED')).toBe(3)
    expect(countOf(totals, '')).toBe(5)
    expect(countOf(undefined, '')).toBeUndefined()
  })
  it('drops empty filters, keeps page zero', () => {
    expect(cleanFilter({ search: ' ', skill: undefined, page: 0 })).toEqual({ page: 0 })
  })
  it('splits skills and reads openings', () => {
    expect(jobInput({ ...jobForm(null), skills: ' Java, , SQL ', openings: '3' })).toMatchObject({ skills: ['Java', 'SQL'], openings: 3 })
  })
})
