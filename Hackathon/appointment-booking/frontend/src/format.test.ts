import { describe, expect, it } from 'vitest'
import { addDays, formatTime, isoDay, longDay, parseDay } from './dates'
import { cancelDeadline, formatDate, plural, statusLabel, timeRange } from './format'

describe('dates', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('reads a day as the local calendar day, whatever the time zone', () => {
    expect(isoDay(parseDay('2026-03-01'))).toBe('2026-03-01')
    expect(isoDay(parseDay('2026-03-01T23:30:00'))).toBe('2026-03-01')
  })
})

describe('format', () => {
  it('writes a status as words', () => {
    expect(statusLabel('PENDING')).toBe('Pending')
    expect(statusLabel('NO_SHOW')).toBe('No show')
  })

  it('counts in singular and plural', () => {
    expect(plural(1, 'appointment')).toBe('1 appointment')
    expect(plural(0, 'appointment')).toBe('0 appointments')
  })

  it('shows a slot as a range', () => {
    expect(timeRange('2026-12-03T09:00:00', '2026-12-03T09:30:00')).toBe(`${formatTime('2026-12-03T09:00:00')} to ${formatTime('2026-12-03T09:30:00')}`)
  })

  it('shows a dash when there is no date', () => {
    expect(formatDate(null)).toBe('—')
  })

  it('puts the cancellation deadline the notice period before the slot', () => {
    expect(cancelDeadline('2026-12-03T11:00:00', 2)).toBe(`${longDay('2026-12-03')} at ${formatTime('2026-12-03T09:00:00')}`)
  })

  it('moves the deadline to the day before for an early slot', () => {
    expect(cancelDeadline('2026-12-01T01:00:00', 2)).toBe(`${longDay('2026-11-30')} at ${formatTime('2026-11-30T23:00:00')}`)
  })
})
