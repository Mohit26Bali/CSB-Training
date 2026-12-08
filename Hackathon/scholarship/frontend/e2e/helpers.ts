import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8105/api'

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
  return (await api('POST', '/auth/login', null, { username: 'scholarship', password: 'admin123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)

/** A brand-new student, so a test never depends on what an earlier test left behind. `label` becomes part of the name, to search for it. */
export async function newStudent(label = 'Tester') {
  const tag = `${run}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export function inDays(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface ProgramInfo {
  id: number
  name: string
}

/** A new scholarship of its own, open for 30 days, with a name no other test uses. */
export async function newProgram(options: { name?: string; awards?: number; amount?: number; minGpa?: number; ceiling?: number; days?: number } = {}): Promise<ProgramInfo> {
  const { awards, amount = 40000, minGpa = 7, ceiling = 600000, days = 30 } = options
  const name = options.name ?? `E2E Grant ${run}${++counter}`
  return api('POST', '/admin/programs', await adminToken(), {
    name, description: `About ${name}`, amount, deadline: inDays(days), minGpa, maxFamilyIncome: ceiling, active: true, awards: awards ?? null,
  })
}

export async function apply(token: string, programId: number, gpa = 8.5, income = 300000) {
  return api<{ id: number; status: string }>('POST', '/applications', token, {
    programId, gpa, annualFamilyIncome: income, course: 'B.Tech CS', yearOfStudy: 2, statement: 'I would like to apply.',
  })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAdmin = (page: Page) => signIn(page, 'scholarship', 'admin123', /\/admin$/)
