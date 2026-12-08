/** Display helpers with no React in them, so they are easy to test. */

import type { Program } from './api/types'

/** "SUBMITTED" -> "Waiting for a decision", etc. */
export function statusLabel(status: string): string {
  switch (status) {
    case 'SUBMITTED':
      return 'Waiting for a decision'
    case 'APPROVED':
      return 'Approved'
    case 'REJECTED':
      return 'Rejected'
    case 'WITHDRAWN':
      return 'Withdrawn'
    default:
      return status.charAt(0) + status.slice(1).toLowerCase()
  }
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

/** "₹50,000" */
export function formatMoney(amount: number): string {
  return money.format(amount)
}

/** "7 Dec 2026, 4:49 pm" */
export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** A "yyyy-MM-dd" deadline as a local date, so it never shifts by a day. */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "10 Dec 2026" */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parseDay(iso))
}

/** "1 award", "3 awards" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** Whole days from `today` to the deadline (negative once it has passed). The deadline day itself is 0 and still open. */
export function daysLeft(deadline: string, today: Date): number {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((parseDay(deadline).getTime() - start.getTime()) / 86_400_000)
}

/** "Closes today", "Closes tomorrow", "5 days left", "Closed 3 days ago", "Closed yesterday". */
export function deadlineText(deadline: string, today: Date): string {
  const days = daysLeft(deadline, today)
  if (days === 0) return 'Closes today'
  if (days === 1) return 'Closes tomorrow'
  if (days > 1) return `${days} days left`
  if (days === -1) return 'Closed yesterday'
  return `Closed ${-days} days ago`
}

/** The criteria in plain words. */
export function criteriaText(p: Pick<Program, 'minGpa' | 'maxFamilyIncome'>): string {
  return `CGPA of at least ${p.minGpa.toFixed(2)} and family income up to ${formatMoney(p.maxFamilyIncome)} a year`
}

/** The awards in words: "3 awards", "2 of 3 awards left", "No limit on awards". */
export function awardsText(p: Pick<Program, 'awards' | 'awardsLeft'>): string {
  if (p.awards === null) return 'No limit on awards'
  return p.awardsLeft === p.awards ? plural(p.awards, 'award') : `${p.awardsLeft ?? 0} of ${plural(p.awards, 'award')} left`
}

/** The score preview, mirroring the server's formula: up to 60 points for CGPA, up to 40 for need. The server saves the real one. */
export function previewScore(gpa: number, income: number, maxFamilyIncome: number): number {
  const academics = (gpa / 10) * 60
  const need = income >= maxFamilyIncome ? 0 : (1 - income / maxFamilyIncome) * 40
  return Math.round(Math.min(100, academics + need))
}

export function previewMeetsCriteria(gpa: number, income: number, p: Pick<Program, 'minGpa' | 'maxFamilyIncome'>): boolean {
  return gpa >= p.minGpa && income <= p.maxFamilyIncome
}

/** Where an application stands against the criteria, in words, for the reviewer. */
export function comparison(gpa: number, income: number, p: { minGpa: number; maxFamilyIncome: number }): { gpa: string; income: string; meets: boolean } {
  const gpaOk = gpa >= p.minGpa
  const incomeOk = income <= p.maxFamilyIncome
  return {
    gpa: `CGPA ${gpa.toFixed(2)} (minimum ${p.minGpa.toFixed(2)}): ${gpaOk ? 'meets it' : 'below it'}`,
    income: `Income ${formatMoney(income)} (ceiling ${formatMoney(p.maxFamilyIncome)}): ${incomeOk ? 'within it' : 'above it'}`,
    meets: gpaOk && incomeOk,
  }
}

/** Shortens a statement for a list row without cutting a word in half. */
export function excerpt(text: string, limit = 160): string {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), limit - 20))}…`
}

/** Whole-number percent, kept between 0 and 100. */
export function percent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value * 100)))
}

/** How long ago, for the oldest waiting application. */
export function waited(iso: string | null, now: number): string {
  if (!iso) return ''
  const days = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000))
  if (days === 0) return 'today'
  if (days < 14) return plural(days, 'day')
  return plural(Math.floor(days / 7), 'week')
}
