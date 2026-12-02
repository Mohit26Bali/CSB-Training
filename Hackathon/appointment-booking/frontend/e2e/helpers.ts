import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8120/api'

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

/** A brand-new customer account, so a test never depends on what an earlier test left behind. */
export async function newCustomer(): Promise<{ username: string; password: string; fullname: string; token: string }> {
  const tag = `${Date.now().toString(36)}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `Tester ${tag}`
  const token = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export function dayFromToday(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A provider opens back-to-back times on a day, far enough ahead that nothing seeded is there. */
export async function openTimes(daysAhead: number, fromTime = '09:00', toTime = '11:00', provider = 'dr.mehta') {
  const token = await tokenFor(provider, 'provider123')
  const date = dayFromToday(daysAhead)
  const slots: { id: number; providerId: number; start: string }[] = await api('POST', '/provider/slots/bulk', token, { date, fromTime, toTime, minutes: 30 })
  return { token, date, slots }
}

export async function bookByApi(customerToken: string, slotId: number, reason = 'Booked by a test') {
  return api<{ id: number; number: string }>('POST', '/appointments', customerToken, { slotId, reason })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInProvider = (page: Page, username = 'dr.mehta') => signIn(page, username, 'provider123', /\/provider$/)
