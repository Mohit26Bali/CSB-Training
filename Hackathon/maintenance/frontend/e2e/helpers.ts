import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8110/api'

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

export async function managerToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'facility', password: 'manager123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)

/** A brand-new resident, so a test never depends on what an earlier test left behind. */
export async function newResident(label = 'Tester') {
  const tag = `${run}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

/** A request of its own with a place no other test uses, so a search finds exactly it. */
export async function newRequest(token: string, options: { category?: string; priority?: string; place?: string; description?: string } = {}) {
  const place = options.place ?? `E2E place ${run}${++counter}`
  const r = await api<{ id: number; number: string; location: string }>('POST', '/requests', token, {
    category: options.category ?? 'PLUMBING',
    priority: options.priority ?? 'MEDIUM',
    location: place,
    description: options.description ?? `Something is wrong at ${place}`,
  })
  return { ...r, place }
}

export async function technicianFor(category: string): Promise<{ id: number; name: string }> {
  const list = await api<{ id: number; name: string; trade: string; active: boolean }[]>('GET', '/manager/technicians', await managerToken())
  const t = list.find((x) => x.trade === category && x.active)
  if (!t) throw new Error(`no ${category} technician`)
  return t
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInManager = (page: Page) => signIn(page, 'facility', 'manager123', /\/manager$/)
