import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8109/api'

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

export async function recruiterToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'recruiter', password: 'recruiter123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)
export const unique = () => `${run}${++counter}`

/** A brand-new employee, so a test never depends on what an earlier test left behind. */
export async function newEmployee(label = 'Tester') {
  const tag = unique()
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export async function newJob(openings = 5) {
  const title = `E2E role ${unique()}`
  const token = await recruiterToken()
  const job = await api<{ id: number }>('POST', '/recruiter/jobs', token, { title, department: 'Quality', location: 'Pune', description: 'For the tests', skills: ['Testing'], openings })
  await api('PUT', `/recruiter/jobs/${job.id}/publish`, token)
  return { ...job, title }
}

export async function newReferral(token: string, jobId?: number) {
  const name = `Candidate ${unique()}`
  const id = jobId ?? (await newJob()).id
  const r = await api<{ id: number; number: string }>('POST', '/referrals', token, {
    jobId: id,
    candidateName: name,
    candidateEmail: `${name.replace(' ', '.')}@example.com`,
    notes: 'Worked together before',
    candidateConsent: true,
  })
  return { ...r, name, jobId: id }
}

export async function move(id: number, status: string, note = '', privateNote = '') {
  return api('PUT', `/recruiter/referrals/${id}/status`, await recruiterToken(), { status, note: note || null, privateNote: privateNote || null })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInRecruiter = (page: Page) => signIn(page, 'recruiter', 'recruiter123', /\/recruiter$/)
