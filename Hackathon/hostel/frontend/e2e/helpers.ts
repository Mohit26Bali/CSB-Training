import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8103/api'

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

export async function wardenToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'warden', password: 'admin123' })).token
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

export interface RoomInfo {
  id: number
  number: string
  type: string
  capacity: number
}

/** A new room of its own, on floor 9, so a test can fill it without touching the demo rooms. */
export async function newRoom(type = 'DOUBLE', capacity = 2): Promise<RoomInfo> {
  const number = `E2E-${run}${++counter}`
  return api('POST', '/admin/rooms', await wardenToken(), { number, floor: 9, type, capacity, active: true })
}

export async function ask(token: string, preferredType: string | null = null, note = 'please') {
  return api<{ id: number }>('POST', '/requests', token, { preferredType, note })
}

/** Ask for a room and have the warden approve it, so the student lives in `room`. Returns the allocation. */
export async function place(student: { token: string }, room: RoomInfo) {
  const warden = await wardenToken()
  const request = await ask(student.token)
  await api('PUT', `/admin/requests/${request.id}/approve`, warden, { roomId: room.id })
  return api<{ id: number; roomNumber: string }>('GET', '/allocation/my', student.token)
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInWarden = (page: Page) => signIn(page, 'warden', 'admin123', /\/admin$/)
