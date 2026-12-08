import { describe, expect, it } from 'vitest'
import { bayState, bayWord, clampPercent, floorName, floorNotice, plural, skipNotice, slotLine, statusLabel, waited } from './format'

const NOW = new Date('2026-12-08T12:00:00').getTime()

describe('statusLabel and plural', () => {
  it('capitalise and count', () => {
    expect(statusLabel('MAINTENANCE')).toBe('Maintenance')
    expect(statusLabel('IN_USE')).toBe('In use')
    expect(plural(1, 'slot')).toBe('1 slot')
    expect(plural(0, 'slot')).toBe('0 slots')
  })
})

describe('floorName', () => {
  it('names the ground floor', () => {
    expect(floorName(0)).toBe('Ground floor')
    expect(floorName(3)).toBe('Floor 3')
  })
})

describe('waited', () => {
  it('says today, days, then weeks', () => {
    expect(waited('2026-12-08T08:00:00', NOW)).toBe('today')
    expect(waited('2026-12-07T08:00:00', NOW)).toBe('1 day')
    expect(waited('2026-12-02T08:00:00', NOW)).toBe('6 days')
    expect(waited('2026-11-17T08:00:00', NOW)).toBe('3 weeks')
  })
  it('never goes negative and is empty without a date', () => {
    expect(waited('2026-12-08T13:00:00', NOW)).toBe('today')
    expect(waited(null, NOW)).toBe('')
  })
})

describe('skipNotice', () => {
  it('is silent at the head of the queue', () => {
    expect(skipNotice(1)).toBeNull()
    expect(skipNotice(null)).toBeNull()
  })
  it('counts the requests that would be passed over', () => {
    expect(skipNotice(2)).toBe('1 earlier request is still waiting. Approving this one first passes it over.')
    expect(skipNotice(4)).toBe('3 earlier requests are still waiting. Approving this one first passes them over.')
  })
})

describe('floorNotice', () => {
  it('only speaks when the floor differs from a stated preference', () => {
    expect(floorNotice(null, 2)).toBeNull()
    expect(floorNotice(2, 2)).toBeNull()
    expect(floorNotice(0, 2)).toBe('They asked for ground floor; this slot is on floor 2.')
  })
})

describe('bayState', () => {
  it('puts a held bay first, whatever its own status', () => {
    expect(bayState({ status: 'AVAILABLE', occupied: true })).toBe('used')
    expect(bayState({ status: 'RESERVED', occupied: true })).toBe('used')
    expect(bayState({ status: 'RESERVED', occupied: false })).toBe('reserved')
    expect(bayState({ status: 'MAINTENANCE', occupied: false })).toBe('closed')
    expect(bayState({ status: 'AVAILABLE', occupied: false })).toBe('free')
    expect(bayWord.used).toBe('In use')
  })
})

describe('slotLine and clampPercent', () => {
  it('reads naturally and stays in range', () => {
    expect(slotLine({ code: 'F1-02', floor: 1 })).toBe('F1-02 · Floor 1')
    expect(clampPercent(115)).toBe(100)
    expect(clampPercent(-3)).toBe(0)
    expect(clampPercent(37.6)).toBe(38)
  })
})
