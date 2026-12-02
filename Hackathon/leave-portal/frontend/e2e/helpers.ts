import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8112/api'

export async function api<T = any>(method: string, path: string, token: string | null, body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(data)}`)
  return data as T
}

export async function tokenFor(username: string, password: string): Promise<string> {
  return (await api('POST', '/auth/login', null, { username, password })).token
}

let counter = 0

/** A brand-new employee, so a test never depends on what an earlier test left behind. */
export async function newEmployee() {
  const tag = `${Date.now().toString(36)}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `Tester ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export const nextYear = new Date().getFullYear() + 1

/** A weekday (0 = Monday) in the n-th week after the first Monday of March next year: never started, never a weekend. */
export function marchDay(week: number, weekday = 0): string {
  const d = new Date(nextYear, 2, 1)
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1)
  d.setDate(d.getDate() + week * 7 + weekday)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function requestByApi(token: string, startDate: string, endDate = startDate, reason = 'Booked by a test') {
  return api<{ id: number }>('POST', '/leave', token, { leaveType: 'ANNUAL', startDate, endDate, reason })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInManager = (page: Page, username = 'manager') => signIn(page, username, 'manager123', /\/manager\/review$/)
