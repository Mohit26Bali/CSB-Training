import type { Job, JobInput, ReferralStatus, StatusCount } from './api/types'

export function statusLabel(value: string): string {
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`
}

const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDateTime(iso: string | null): string {
  return iso ? timeFormat.format(new Date(iso)) : '—'
}

export function formatDay(iso: string): string {
  return dayFormat.format(new Date(iso))
}

export const STATUSES: ReferralStatus[] = ['SUBMITTED', 'SCREENING', 'INTERVIEW', 'SELECTED', 'REJECTED', 'WITHDRAWN']

export function countOf(totals: StatusCount[] | undefined, status: ReferralStatus | ''): number | undefined {
  if (!totals) return undefined
  return totals.filter((t) => !status || t.status === status).reduce((sum, t) => sum + t.count, 0)
}

export function cleanFilter<T extends object>(filter: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '')),
  ) as Partial<T>
}

export function moveLabel(to: ReferralStatus): string {
  if (to === 'REJECTED') return 'Reject'
  if (to === 'SELECTED') return 'Select'
  return `Move to ${to.toLowerCase()}`
}

export function isFinished(status: ReferralStatus): boolean {
  return status === 'SELECTED' || status === 'REJECTED' || status === 'WITHDRAWN'
}

export interface JobForm {
  title: string
  department: string
  location: string
  description: string
  skills: string
  openings: string
}

export function jobForm(job: Job | null): JobForm {
  return job
    ? { title: job.title, department: job.department, location: job.location, description: job.description, skills: job.skills.join(', '), openings: String(job.openings) }
    : { title: '', department: '', location: '', description: '', skills: '', openings: '1' }
}

export function jobInput(form: JobForm): JobInput {
  return {
    ...form,
    skills: form.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    openings: Number(form.openings),
  }
}
