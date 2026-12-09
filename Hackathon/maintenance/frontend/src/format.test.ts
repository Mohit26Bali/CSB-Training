import { describe, expect, it } from 'vitest'
import type { Technician } from './api/types'
import {
  ageChip,
  cleanFilter,
  dueChip,
  eventSentence,
  hoursText,
  plural,
  rowAction,
  statusLabel,
  tabFilter,
  technicianOptions,
  titleCase,
  tradeMismatch,
} from './format'

const tech = (over: Partial<Technician>): Technician => ({ id: 1, name: 'A', trade: 'PLUMBING', phone: null, active: true, activeJobs: 0, ...over })

describe('words', () => {
  it('turns constants into labels', () => {
    expect(titleCase('IN_PROGRESS')).toBe('In progress')
    expect(statusLabel('CANCELLED')).toBe('Cancelled')
    expect(titleCase('EMERGENCY')).toBe('Emergency')
  })

  it('pluralises', () => {
    expect(plural(1, 'hour')).toBe('1 hour')
    expect(plural(0, 'day')).toBe('0 days')
    expect(plural(3, 'job')).toBe('3 jobs')
  })

  it('speaks of time in hours up to two days, then days', () => {
    expect(hoursText(0.2)).toBe('under an hour')
    expect(hoursText(1)).toBe('1 hour')
    expect(hoursText(4)).toBe('4 hours')
    expect(hoursText(47)).toBe('47 hours')
    expect(hoursText(48)).toBe('2 days')
    expect(hoursText(72)).toBe('3 days')
    expect(hoursText(168)).toBe('7 days')
    expect(hoursText(-5)).toBe('under an hour')
  })
})

describe('due and age chips', () => {
  const base = { status: 'OPEN' as const, dueAt: '2026-12-09T15:00:00', overdue: false, overdueHours: 0 }

  it('says how late an overdue request is', () => {
    expect(dueChip({ ...base, overdue: true, overdueHours: 3 })).toEqual({ text: 'Overdue by 3 hours', tone: 'bad' })
    expect(dueChip({ ...base, overdue: true, overdueHours: 0 })?.text).toBe('Overdue by 1 hour')
    expect(dueChip({ ...base, overdue: true, overdueHours: 50 })?.text).toBe('Overdue by 2 days')
  })

  it('shows the due time otherwise, and nothing once finished', () => {
    const chip = dueChip(base)
    expect(chip?.tone).toBe('none')
    expect(chip?.text).toMatch(/^Due 9 Dec, 3:00 pm$/)
    expect(dueChip({ ...base, status: 'RESOLVED' })).toBeNull()
    expect(dueChip({ ...base, status: 'CANCELLED', overdue: true })).toBeNull()
    expect(dueChip({ ...base, dueAt: null })).toBeNull()
  })

  it('describes how long an active request has waited', () => {
    expect(ageChip({ status: 'OPEN', ageDays: 0, aging: 'FRESH' })).toEqual({ text: 'Reported today', tone: 'none' })
    expect(ageChip({ status: 'ASSIGNED', ageDays: 3, aging: 'AGING' })).toEqual({ text: 'Waiting 3 days', tone: 'warn' })
    expect(ageChip({ status: 'IN_PROGRESS', ageDays: 1, aging: 'FRESH' })?.text).toBe('Waiting 1 day')
    expect(ageChip({ status: 'OPEN', ageDays: 8, aging: 'STALE' })?.tone).toBe('bad')
    expect(ageChip({ status: 'CLOSED', ageDays: 0, aging: null })).toBeNull()
  })
})

describe('history sentences', () => {
  const e = { type: 'REPORTED' as const, actorRole: 'RESIDENT', fromStatus: null, fromTechnician: null, toTechnician: null, internal: false }

  it('writes one line for each kind', () => {
    expect(eventSentence(e)).toBe('Reported')
    expect(eventSentence({ ...e, type: 'ASSIGNED', toTechnician: 'Ramesh' })).toBe('Assigned to Ramesh')
    expect(eventSentence({ ...e, type: 'REASSIGNED', fromTechnician: 'Ramesh', toTechnician: 'Vikas' })).toBe('Moved from Ramesh to Vikas')
    expect(eventSentence({ ...e, type: 'STARTED' })).toBe('Work started')
    expect(eventSentence({ ...e, type: 'RESOLVED' })).toBe('Marked resolved')
    expect(eventSentence({ ...e, type: 'CANCELLED' })).toBe('Cancelled by the resident')
    expect(eventSentence({ ...e, type: 'DUPLICATE_OF' })).toBe('Closed as a duplicate')
  })

  it('tells who reopened or closed it', () => {
    expect(eventSentence({ ...e, type: 'REOPENED', actorRole: 'RESIDENT' })).toBe('Reopened by the resident')
    expect(eventSentence({ ...e, type: 'REOPENED', actorRole: 'FACILITY_MANAGER' })).toBe('Sent back for more work')
    expect(eventSentence({ ...e, type: 'CLOSED', actorRole: 'RESIDENT' })).toBe('Confirmed fixed and closed')
    expect(eventSentence({ ...e, type: 'CLOSED', actorRole: 'FACILITY_MANAGER' })).toBe('Closed')
  })

  it('marks internal notes', () => {
    expect(eventSentence({ ...e, type: 'NOTE', internal: true })).toBe('Internal note')
    expect(eventSentence({ ...e, type: 'NOTE' })).toBe('Note')
  })
})

describe('the action a request is waiting for', () => {
  it('follows the flow', () => {
    expect(rowAction('OPEN')).toBe('assign')
    expect(rowAction('ASSIGNED')).toBe('start')
    expect(rowAction('IN_PROGRESS')).toBe('resolve')
    expect(rowAction('RESOLVED')).toBe('close')
    expect(rowAction('CLOSED')).toBeNull()
    expect(rowAction('CANCELLED')).toBeNull()
  })
})

describe('trades', () => {
  it('flags only a real mismatch, the same way the server does', () => {
    expect(tradeMismatch('PLUMBING', 'PLUMBING')).toBe(false)
    expect(tradeMismatch('ELECTRICAL', 'LIFT')).toBe(true)
    expect(tradeMismatch('OTHER', 'LIFT')).toBe(false) // a generalist can take anything
    expect(tradeMismatch('PLUMBING', 'OTHER')).toBe(false) // anyone can take an OTHER request
  })

  it('offers available technicians first, then the right trade, then generalists, then the lightest load', () => {
    const list = [
      tech({ id: 1, name: 'Gone', trade: 'LIFT', active: false }),
      tech({ id: 2, name: 'Electric', trade: 'ELECTRICAL' }),
      tech({ id: 3, name: 'Generalist', trade: 'OTHER', activeJobs: 1 }),
      tech({ id: 4, name: 'Busy lift', trade: 'LIFT', activeJobs: 3 }),
      tech({ id: 5, name: 'Free lift', trade: 'LIFT', activeJobs: 0 }),
    ]
    expect(technicianOptions(list, 'LIFT').map((t) => t.name)).toEqual(['Free lift', 'Busy lift', 'Generalist', 'Electric', 'Gone'])
    expect(list[0].name).toBe('Gone') // the input is not reordered
  })

  it('breaks ties by name', () => {
    const list = [tech({ id: 1, name: 'Zed' }), tech({ id: 2, name: 'Amar' })]
    expect(technicianOptions(list, 'PLUMBING').map((t) => t.name)).toEqual(['Amar', 'Zed'])
  })
})

describe('the queue filter', () => {
  it('turns each tab into what the API is asked for', () => {
    expect(tabFilter('attention')).toEqual({ active: true })
    expect(tabFilter('IN_PROGRESS')).toEqual({ status: 'IN_PROGRESS' })
    expect(tabFilter('CANCELLED')).toEqual({ status: 'CANCELLED' })
    expect(tabFilter('all')).toEqual({})
  })

  it('leaves out what is empty', () => {
    expect(cleanFilter({ search: '  ', category: '', priority: 'HIGH', overdue: false, page: 0, size: 20 })).toEqual({ priority: 'HIGH', page: 0, size: 20 })
    expect(cleanFilter({ search: ' lift ', overdue: true })).toEqual({ search: 'lift', overdue: true })
    expect(cleanFilter({})).toEqual({})
  })
})
