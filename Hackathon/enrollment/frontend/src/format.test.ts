import { describe, expect, it } from 'vitest'
import { adminActions, cleanFilter, datesText, formatDay, seatAction, seatsText, statusLabel, todayIso } from './format'

const open = { open: true, capacity: 2, approvedCount: 0, waitlistCount: 0 }

describe('words', () => {
  it('labels statuses and dates', () => {
    expect(statusLabel('WAITLISTED')).toBe('On the waiting list')
    expect(statusLabel('APPROVED')).toBe('Approved')
    expect(formatDay('2026-12-31')).toBe('31 Dec 2026')
    expect(datesText({ startDate: null, enrollmentDeadline: null })).toBe('No date set')
    expect(datesText({ startDate: null, enrollmentDeadline: '2027-01-05' })).toBe('Ask by 5 Jan 2027')
  })
  it('counts seats and the queue', () => {
    expect(seatsText(open)).toBe('2 of 2 seats left')
    expect(seatsText({ ...open, approvedCount: 2 })).toBe('Full')
    expect(seatsText({ ...open, approvedCount: 2, waitlistCount: 1 })).toBe('Full, 1 person waiting')
  })
})

describe('what an employee can do', () => {
  it('asks, joins the queue, asks again, or cannot', () => {
    expect(seatAction(open)).toBe('request')
    expect(seatAction({ ...open, approvedCount: 2 })).toBe('join')
    expect(seatAction(open, { status: 'REJECTED' })).toBe('again')
    expect(seatAction(open, { status: 'PENDING' })).toBe('held')
    expect(seatAction({ ...open, open: false })).toBe('closed')
  })
})

describe('what an administrator can do', () => {
  it('depends on the status and whether the course has started', () => {
    expect(adminActions('PENDING', null, '2026-12-10')).toEqual(['approve', 'reject'])
    expect(adminActions('APPROVED', '2027-01-01', '2026-12-10')).toEqual(['remove'])
    expect(adminActions('APPROVED', '2026-12-01', '2026-12-10')).toContain('completed')
    expect(adminActions('CANCELLED', null, '2026-12-10')).toEqual([])
  })
  it('formats today and drops empty filters', () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(cleanFilter({ search: ' ', page: 0 })).toEqual({ page: 0 })
  })
})
