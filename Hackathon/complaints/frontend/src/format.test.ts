import { describe, expect, it } from 'vitest'
import { cleanFilter, customerPrompt, eventTitle, hoursText, moveLabel, plural, statusLabel, tabFilter, targetText } from './format'

const open = { status: 'OPEN' as const, firstRespondedAt: null, responseDueAt: '2026-12-10T10:00:00', resolutionDueAt: '2026-12-12T10:00:00', overdue: false }

describe('words', () => {
  it('reads enum values', () => {
    expect(statusLabel('WAITING_ON_CUSTOMER')).toBe('Waiting on customer')
    expect(plural(2, 'reply', 'replies')).toBe('2 replies')
    expect(hoursText(5)).toBe('5 hours')
    expect(hoursText(72)).toBe('3 days')
  })
  it('names an agent move by where it starts', () => {
    expect(moveLabel('OPEN', 'IN_PROGRESS')).toBe('Start work')
    expect(moveLabel('RESOLVED', 'IN_PROGRESS')).toBe('Reopen')
    expect(moveLabel('WAITING_ON_CUSTOMER', 'IN_PROGRESS')).toBe('Resume work')
  })
  it('titles the timeline by who wrote', () => {
    expect(eventTitle({ type: 'REPLY', status: null, note: 'x', actorRole: 'CUSTOMER' })).toBe('Customer wrote')
    expect(eventTitle({ type: 'NOTE', status: null, note: 'x', actorRole: 'SUPPORT_AGENT' })).toBe('Internal note')
  })
})

describe('targets and prompts', () => {
  it('shows the first reply, then the resolution, and says when it is overdue', () => {
    expect(targetText(open)?.text).toMatch(/^First reply due/)
    expect(targetText({ ...open, firstRespondedAt: '2026-12-09T10:00:00' })?.text).toMatch(/^Resolution due/)
    expect(targetText({ ...open, overdue: true })?.tone).toBe('bad')
  })
  it('says the clock is paused while waiting, and nothing once finished', () => {
    expect(targetText({ ...open, status: 'WAITING_ON_CUSTOMER' })?.text).toMatch(/for the customer/)
    expect(targetText({ ...open, status: 'WAITING_ON_CUSTOMER' }, true)?.text).toMatch(/for your reply/)
    expect(targetText({ ...open, status: 'CLOSED' })).toBeNull()
  })
  it('tells the customer what is needed', () => {
    expect(customerPrompt({ status: 'WAITING_ON_CUSTOMER', customerActions: ['REPLY'] })).toMatch(/need your answer/)
    expect(customerPrompt({ status: 'RESOLVED', customerActions: ['CONFIRM'] })).not.toMatch(/not\./)
    expect(customerPrompt({ status: 'OPEN', customerActions: [] })).toBeNull()
  })
})

describe('filters', () => {
  it('maps tabs and drops empty parts', () => {
    expect(tabFilter('active')).toEqual({ active: true })
    expect(tabFilter('CLOSED')).toEqual({ status: 'CLOSED' })
    expect(tabFilter('all')).toEqual({})
    expect(cleanFilter({ search: ' ', overdue: false, page: 0 })).toEqual({ page: 0 })
  })
})
