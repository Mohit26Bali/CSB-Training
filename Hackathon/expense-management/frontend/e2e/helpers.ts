import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8111/api'
export const PDF = { name: 'bill.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e receipt') }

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
  return (await api('POST', '/auth/login', null, { username: 'manager', password: 'manager123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)

/** A brand-new employee, so a test never depends on what an earlier test left behind. */
export async function newEmployee(label = 'Tester') {
  const tag = `${run}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function newClaim(token: string, amount: number, receipt = amount >= 500) {
  const description = `E2E claim ${run}${++counter}`
  const c = await api<{ id: number }>('POST', '/expenses', token, { expenseDate: today(), category: 'TRAVEL', amount, description })
  if (receipt) {
    const res = await fetch(`${API}/expenses/${c.id}/receipt?name=bill.pdf`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/pdf' },
      body: PDF.buffer,
    })
    if (!res.ok) throw new Error(`receipt -> ${res.status}`)
  }
  return { ...c, description }
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInManager = (page: Page) => signIn(page, 'manager', 'manager123', /\/manager$/)
