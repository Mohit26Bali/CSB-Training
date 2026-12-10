import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8119/api'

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
  return (await api('POST', '/auth/login', null, { username: 'procurement', password: 'manager123' })).token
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

export async function newRequest(token: string, options: { cost?: number; category?: string } = {}) {
  const itemName = `E2E item ${run}${++counter}`
  const r = await api<{ id: number; number: string }>('POST', '/requests', token, {
    itemName,
    category: options.category ?? 'HARDWARE',
    quantity: 1,
    estimatedUnitCost: options.cost ?? 100,
    justification: `Why we need ${itemName}`,
  })
  return { ...r, itemName }
}

export async function act(id: number, action: string, body?: unknown) {
  return api('PUT', `/manager/requests/${id}/${action}`, await managerToken(), body)
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInManager = (page: Page) => signIn(page, 'procurement', 'manager123', /\/manager$/)
