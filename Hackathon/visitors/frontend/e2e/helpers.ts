import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8104/api'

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

export async function guardToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'security', password: 'guard123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)
export const unique = () => `${run}${++counter}`
export const phone = () => `9${Math.floor(100000000 + Math.random() * 899999999)}`

export function localDate(addDays = 0): string {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A brand-new employee, so a test never depends on what an earlier test left behind. */
export async function newEmployee(label = 'Tester') {
  const tag = unique()
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export async function newVisit(token: string, addDays = 0) {
  const name = `Visitor ${unique()}`
  const v = await api<{ id: number; passCode: string }>('POST', '/visitors', token, {
    visitorName: name,
    phone: phone(),
    purpose: 'A meeting about the tests',
    expectedDate: localDate(addDays),
  })
  return { ...v, name }
}

export async function gate(id: number, action: string, body?: unknown) {
  return api('PUT', `/security/visitors/${id}/${action}`, await guardToken(), body)
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInGuard = (page: Page) => signIn(page, 'security', 'guard123', /\/gate$/)
