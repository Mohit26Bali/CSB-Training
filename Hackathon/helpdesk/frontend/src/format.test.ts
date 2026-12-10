import { describe, expect, it } from 'vitest'
import { cleanFilter, conversation, employeePrompt, fileSize, moveLabel, slaText, statusLabel, tabFilter } from './format'

const open = { slaState: 'ON_TRACK' as const, dueAt: '2026-12-11T10:00:00', status: 'OPEN' as const }

describe('words', () => {
  it('labels statuses, moves and file sizes', () => {
    expect(statusLabel('WAITING_ON_EMPLOYEE')).toBe('Waiting on employee')
    expect(moveLabel('OPEN', 'IN_PROGRESS')).toBe('Start work')
    expect(moveLabel('RESOLVED', 'IN_PROGRESS')).toBe('Reopen')
    expect(fileSize(512)).toBe('512 B')
    expect(fileSize(2048)).toBe('2 KB')
    expect(fileSize(3 * 1024 * 1024)).toBe('3.0 MB')
  })
})

describe('deadlines and prompts', () => {
  it('says the state before the time', () => {
    expect(slaText(open)?.text).toMatch(/^Due /)
    expect(slaText({ ...open, slaState: 'BREACHED' })?.tone).toBe('bad')
    expect(slaText({ ...open, slaState: 'PAUSED', status: 'WAITING_ON_EMPLOYEE' }, true)?.text).toMatch(/your reply/)
    expect(slaText({ ...open, slaState: 'PAUSED', status: 'CANCELLED' })).toBeNull()
  })
  it('tells the employee what is needed', () => {
    expect(employeePrompt({ status: 'WAITING_ON_EMPLOYEE', employeeActions: [] })).toMatch(/need your answer/)
    expect(employeePrompt({ status: 'RESOLVED', employeeActions: ['CONFIRM'] })).not.toMatch(/still broken/)
    expect(employeePrompt({ status: 'OPEN', employeeActions: ['CANCEL'] })).toBeNull()
  })
})

describe('lists', () => {
  it('maps tabs and drops empty filters', () => {
    expect(tabFilter('active')).toEqual({ active: true })
    expect(tabFilter('CLOSED')).toEqual({ status: 'CLOSED' })
    expect(cleanFilter({ search: ' ', overdue: false, page: 0 })).toEqual({ page: 0 })
  })
  it('merges messages and events in time order', () => {
    const list = conversation(
      [{ id: 1, authorUsername: 'e', authorName: 'E', authorRole: 'EMPLOYEE', body: 'hi', internal: false, createdAt: '2026-12-10T11:00:00' }],
      [{ id: 1, type: 'RAISED', actorName: 'E', actorRole: 'EMPLOYEE', note: null, at: '2026-12-10T10:00:00' }],
    )
    expect(list.map((x) => x.title)).toEqual(['Ticket raised', 'Employee wrote'])
  })
})
