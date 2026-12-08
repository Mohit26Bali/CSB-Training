import { describe, expect, it } from 'vitest'
import { changeNotice, clampPercent, csvField, fillPercent, groupByDay, plural, seatsText, statusLabel, toCsv, toLocalInput } from './format'

describe('statusLabel and plural', () => {
  it('capitalise and count', () => {
    expect(statusLabel('TECH_TALK')).toBe('Tech talk')
    expect(plural(1, 'seat')).toBe('1 seat')
    expect(plural(0, 'seat')).toBe('0 seats')
  })
})

describe('seatsText', () => {
  it('says how many seats are left, or that it is full', () => {
    expect(seatsText({ capacity: 20, spotsLeft: 12, waitlisted: 0 })).toBe('12 of 20 seats left')
    expect(seatsText({ capacity: 1, spotsLeft: 1, waitlisted: 0 })).toBe('1 of 1 seat left')
    expect(seatsText({ capacity: 5, spotsLeft: 0, waitlisted: 0 })).toBe('Full')
    expect(seatsText({ capacity: 5, spotsLeft: 0, waitlisted: 3 })).toBe('Full, 3 on the waitlist')
  })
})

describe('fillPercent and clampPercent', () => {
  it('stay inside the bar', () => {
    expect(fillPercent(5, 20)).toBe(25)
    expect(fillPercent(30, 20)).toBe(100)
    expect(fillPercent(0, 0)).toBe(0)
    expect(clampPercent(-4)).toBe(0)
  })
})

describe('toLocalInput', () => {
  it('trims seconds for a datetime-local field', () => {
    expect(toLocalInput('2026-12-10T07:00:00')).toBe('2026-12-10T07:00')
  })
})

describe('groupByDay', () => {
  it('keeps the order and groups by the day', () => {
    const groups = groupByDay([{ startsAt: '2026-12-10T07:00:00', n: 1 }, { startsAt: '2026-12-10T15:00:00', n: 2 }, { startsAt: '2026-12-11T09:00:00', n: 3 }])
    expect(groups.map(([, items]) => items.map((i) => i.n))).toEqual([[1, 2], [3]])
  })
})

const base = { status: 'CONFIRMED' as const, cancelledByOrganiser: false, eventStatus: 'PUBLISHED' as const, eventCancelReason: null, cancelReason: null, promotedAt: null, previousStartsAt: null, previousVenue: null, startsAt: '2026-12-10T07:00:00', venue: 'Hall' }

describe('changeNotice', () => {
  it('is silent when nothing changed', () => {
    expect(changeNotice(base)).toBeNull()
  })
  it('explains a cancelled event with its reason, or without one', () => {
    expect(changeNotice({ ...base, status: 'CANCELLED', cancelledByOrganiser: true, eventStatus: 'CANCELLED', eventCancelReason: 'Venue flooded' })).toBe('The event was cancelled: Venue flooded')
    expect(changeNotice({ ...base, status: 'CANCELLED', cancelledByOrganiser: true, eventStatus: 'CANCELLED' })).toBe('The event was cancelled.')
  })
  it('explains a removal with its reason', () => {
    expect(changeNotice({ ...base, status: 'CANCELLED', cancelledByOrganiser: true, cancelReason: 'Left the company' })).toBe('You were removed: Left the company')
  })
  it('says when a seat came from the waitlist', () => {
    expect(changeNotice({ ...base, promotedAt: '2026-12-08T10:00:00' })).toContain('You moved up from the waitlist and got a seat on')
  })
  it('says an event was moved, naming the old venue only when it changed', () => {
    expect(changeNotice({ ...base, previousStartsAt: '2026-12-09T07:00:00', previousVenue: 'Hall' })).not.toContain(' at Hall')
    expect(changeNotice({ ...base, previousStartsAt: '2026-12-09T07:00:00', previousVenue: 'Room 1' })).toContain(' at Room 1')
  })
})

describe('csv', () => {
  it('quotes fields that need it', () => {
    expect(csvField('plain')).toBe('plain')
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField(null)).toBe('')
    expect(csvField(7)).toBe('7')
  })
  it('neutralises spreadsheet formulas', () => {
    expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(csvField('+1')).toBe("'+1")
    expect(csvField('@cmd')).toBe("'@cmd")
  })
  it('writes a header and rows', () => {
    expect(toCsv(['Name', 'Status'], [['Aarav', 'CONFIRMED'], ['D, P', 'WAITLISTED']])).toBe('Name,Status\r\nAarav,CONFIRMED\r\n"D, P",WAITLISTED\r\n')
  })
})
