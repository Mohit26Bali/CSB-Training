import { describe, expect, it } from 'vitest'
import { ageLabel, ageTone, formatMoney, minutesSince, statusLabel } from './format'

describe('money', () => {
  it('drops the ".00" from whole amounts and keeps two decimals otherwise', () => {
    expect(formatMoney(280)).toBe('₹280')
    expect(formatMoney(281.5)).toBe('₹281.50')
    expect(formatMoney(1795.5)).toBe('₹1,795.50')
    expect(formatMoney(0)).toBe('₹0')
  })
})

describe('labels', () => {
  it('turns constants into words', () => {
    expect(statusLabel('PREPARING')).toBe('Preparing')
    expect(statusLabel('BREADS_AND_RICE')).toBe('Breads & rice')
    expect(statusLabel('IN_PROGRESS')).toBe('In progress')
  })
})

describe('order age on the kitchen board', () => {
  const now = Date.parse('2026-11-28T12:00:00+05:30')

  it('counts whole minutes since the order was placed, never negative', () => {
    expect(minutesSince('2026-11-28T11:54:30+05:30', now)).toBe(5)
    expect(minutesSince('2026-11-28T12:00:00+05:30', now)).toBe(0)
    expect(minutesSince('2026-11-28T12:30:00+05:30', now)).toBe(0)     // a clock a little ahead is not "-30 min"
  })

  it('reads the same moment whatever zone the timestamp was written in', () => {
    expect(minutesSince('2026-11-28T06:25:00Z', now)).toBe(5)
    expect(minutesSince('2026-11-28T11:55:00+05:30', now)).toBe(5)
  })

  it('says minutes, then hours and minutes', () => {
    expect(ageLabel(6)).toBe('6 min')
    expect(ageLabel(59)).toBe('59 min')
    expect(ageLabel(60)).toBe('1 h 0 min')
    expect(ageLabel(92)).toBe('1 h 32 min')
  })

  it('turns warning and late at the limits it is given', () => {
    expect(ageTone(14, 15, 30)).toBe('ok')
    expect(ageTone(15, 15, 30)).toBe('warn')
    expect(ageTone(29, 15, 30)).toBe('warn')
    expect(ageTone(30, 15, 30)).toBe('late')
  })
})
