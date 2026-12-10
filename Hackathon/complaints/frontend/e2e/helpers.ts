import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8117/api'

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

export async function agentToken(username = 'agent'): Promise<string> {
  return (await api('POST', '/auth/login', null, { username, password: 'agent123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)

/** A brand-new customer, so a test never depends on what an earlier test left behind. */
export async function newCustomer(label = 'Tester') {
  const tag = `${run}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export async function newComplaint(token: string, options: { priority?: string; category?: string } = {}) {
  const subject = `E2E case ${run}${++counter}`
  const c = await api<{ id: number; number: string }>('POST', '/complaints', token, {
    subject,
    description: `Details of ${subject}`,
    category: options.category ?? 'DELIVERY',
    priority: options.priority ?? 'MEDIUM',
  })
  return { ...c, subject }
}

export async function move(id: number, status: string, note = '', username = 'agent') {
  return api('PUT', `/agent/complaints/${id}/status`, await agentToken(username), { status, note: note || null, confirmNotMine: true })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAgent = (page: Page) => signIn(page, 'agent', 'agent123', /\/agent$/)
