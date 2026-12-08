import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8118/api'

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

export async function adminToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'eventadmin', password: 'admin123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)

/** A brand-new employee, so a test never depends on what an earlier test left behind. `label` becomes part of the name, to search for it. */
export async function newEmployee(label = 'Tester') {
  const tag = `${run}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

/** "2027-03-10T10:00:00" for `days` from today at `hour`. */
export function at(days: number, hour: number, minute = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(hour)}:${p(minute)}:00`
}

export interface EventInfo {
  id: number
  title: string
  startsAt: string
  endsAt: string
}

/** A new event with a title of its own, published unless said otherwise. Dates are far enough ahead that no other test's event overlaps. */
export async function newEvent(options: { title?: string; days?: number; hour?: number; hours?: number; capacity?: number; publish?: boolean; category?: string } = {}): Promise<EventInfo> {
  const { days = 200 + Math.floor(Math.random() * 400), hour = 10, hours = 2, capacity = 5, publish = true, category = 'Workshop' } = options
  const title = options.title ?? `E2E ${run}${++counter}`
  const token = await adminToken()
  const created = await api<EventInfo>('POST', '/admin/events', token, {
    title, category, venue: 'Hall 1', description: `About ${title}`, startsAt: at(days, hour), endsAt: at(days, hour + hours), capacity,
  })
  if (publish) await api('PUT', `/admin/events/${created.id}/publish`, token)
  return created
}

export async function register(token: string, eventId: number, extra: { joinWaitlist?: boolean; allowOverlap?: boolean } = {}) {
  return api<{ id: number; status: string }>('POST', '/registrations', token, { eventId, ...extra })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAdmin = (page: Page) => signIn(page, 'eventadmin', 'admin123', /\/admin$/)
