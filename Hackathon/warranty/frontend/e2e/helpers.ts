import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8107/api'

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

export async function agentToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'agent', password: 'agent123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)
export const unique = () => `${run}${++counter}`
export const pdf = { name: 'bill.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%test receipt\n') }

export function daysAgo(days: number): string {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A brand-new customer, so a test never depends on what an earlier test left behind. */
export async function newCustomer(label = 'Tester') {
  const tag = unique()
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export async function newProduct(token: string, receipt = true) {
  const tag = unique()
  const name = `E2E Kettle ${tag}`
  const p = await api<{ id: number }>('POST', '/products', token, {
    name,
    brand: 'Acme',
    category: 'APPLIANCE',
    serialNumber: `E2E-${tag}`,
    purchaseDate: daysAgo(40),
    warrantyMonths: 24,
  })
  if (receipt) {
    await fetch(`${API}/products/${p.id}/receipt?name=bill.pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token}` },
      body: pdf.buffer,
    })
  }
  return { ...p, name, serial: `E2E-${tag}`.toUpperCase() }
}

export async function newClaim(token: string, receipt = true) {
  const product = await newProduct(token, receipt)
  const c = await api<{ id: number; number: string }>('POST', '/claims', token, { productId: product.id, issueDescription: `${product.name} does not heat` })
  return { ...c, product }
}

export async function act(id: number, action: string, body?: unknown) {
  return api('PUT', `/agent/claims/${id}/${action}`, await agentToken(), body)
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAgent = (page: Page) => signIn(page, 'agent', 'agent123', /\/agent$/)
