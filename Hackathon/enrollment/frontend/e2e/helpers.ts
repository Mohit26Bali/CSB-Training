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

export async function adminToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'admin', password: 'admin123' })).token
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

export async function newCourse(options: { seats?: number; startDate?: string | null } = {}) {
  const title = `E2E course ${run}${++counter}`
  const c = await api<{ id: number }>('POST', '/admin/courses', await adminToken(), {
    title,
    category: 'Testing',
    capacity: options.seats ?? 3,
    startDate: options.startDate ?? null,
  })
  return { ...c, title }
}

export async function enrol(courseId: number, username: string) {
  return api<{ id: number }>('POST', '/admin/enrollments', await adminToken(), { courseId, username })
}

export async function ask(token: string, courseId: number) {
  return api<{ id: number; status: string }>('POST', '/enrollments', token, { courseId })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAdmin = (page: Page) => signIn(page, 'admin', 'admin123', /\/admin$/)
