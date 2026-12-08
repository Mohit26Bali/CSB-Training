import { describe, expect, it } from 'vitest'
import { bedsText, clampPercent, nameList, plural, roomLine, skipNotice, statusLabel, typeNotice, waited } from './format'

const NOW = new Date('2026-12-08T12:00:00').getTime()

describe('statusLabel', () => {
  it('capitalises and spaces', () => {
    expect(statusLabel('DORMITORY')).toBe('Dormitory')
    expect(statusLabel('IN_STAY')).toBe('In stay')
  })
})

describe('plural', () => {
  it('uses the singular for one only', () => {
    expect(plural(1, 'bed')).toBe('1 bed')
    expect(plural(0, 'bed')).toBe('0 beds')
    expect(plural(2, 'day')).toBe('2 days')
  })
})

describe('waited', () => {
  it('says today, days, then weeks', () => {
    expect(waited('2026-12-08T08:00:00', NOW)).toBe('today')
    expect(waited('2026-12-07T08:00:00', NOW)).toBe('1 day')
    expect(waited('2026-12-02T08:00:00', NOW)).toBe('6 days')
    expect(waited('2026-11-17T08:00:00', NOW)).toBe('3 weeks')
  })
  it('never goes negative when the clocks differ a little', () => {
    expect(waited('2026-12-08T13:00:00', NOW)).toBe('today')
  })
  it('is empty without a date', () => {
    expect(waited(null, NOW)).toBe('')
  })
})

describe('nameList', () => {
  it('keeps short lists whole and counts the rest', () => {
    expect(nameList(['Aarav'])).toBe('Aarav')
    expect(nameList(['Aarav', 'Diya'])).toBe('Aarav and Diya')
    expect(nameList(['Aarav', 'Diya', 'Rohan'])).toBe('Aarav, Diya and 1 other')
    expect(nameList(['A', 'B', 'C', 'D', 'E'])).toBe('A, B and 3 others')
  })
})

describe('skipNotice', () => {
  it('is silent at the head of the line', () => {
    expect(skipNotice(1)).toBeNull()
    expect(skipNotice(null)).toBeNull()
  })
  it('counts the requests that would be passed over', () => {
    expect(skipNotice(2)).toBe('1 earlier request is still waiting. Approving this one first passes it over.')
    expect(skipNotice(4)).toBe('3 earlier requests are still waiting. Approving this one first passes them over.')
  })
})

describe('typeNotice', () => {
  it('only speaks when the student asked for another type', () => {
    expect(typeNotice(null, 'DOUBLE')).toBeNull()
    expect(typeNotice('DOUBLE', 'DOUBLE')).toBeNull()
    expect(typeNotice('SINGLE', 'DOUBLE')).toBe('They asked for a single room; this one is double.')
  })
})

describe('bedsText and clampPercent', () => {
  it('reads naturally', () => {
    expect(bedsText(1, 2)).toBe('1 of 2 beds taken')
    expect(bedsText(0, 1)).toBe('0 of 1 bed taken')
  })
  it('keeps a bar inside its track', () => {
    expect(clampPercent(115)).toBe(100)
    expect(clampPercent(-3)).toBe(0)
    expect(clampPercent(37.6)).toBe(38)
  })
})

describe('roomLine', () => {
  it('names the room, its type, floor and free beds', () => {
    expect(roomLine({ number: 'A-103', type: 'DOUBLE', floor: 1, bedsLeft: 2 })).toBe('A-103 · Double · floor 1 · 2 beds free')
    expect(roomLine({ number: 'A-101', type: 'SINGLE', floor: 1, bedsLeft: 1 })).toBe('A-101 · Single · floor 1 · 1 bed free')
  })
})
