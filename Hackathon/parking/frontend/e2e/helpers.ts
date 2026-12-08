import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8106/api'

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
  return (await api('POST', '/auth/login', null, { username: 'parkadmin', password: 'admin123' })).token
}

let counter = 0
const run = Math.random().toString(36).slice(2, 6)

/** A brand-new employee, so a test never depends on what an earlier test left behind. `label` becomes part of the name, to search for it. */
export async function newEmployee(label = 'Tester') {
  const tag = `${run}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `${label} ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

/** A vehicle number no other test uses (letters and digits, 7 to 10 characters). */
export function newVehicle(): string {
  return `E2${run}${++counter}`.toUpperCase()
}

export interface SlotInfo {
  id: number
  code: string
  floor: number
  status: string
}

/** A new slot of its own, on floor 9, so a test can fill it without touching the demo slots. */
export async function newSlot(status = 'AVAILABLE', floor = 9): Promise<SlotInfo> {
  const code = `E2E-${run}${++counter}`
  return api('POST', '/admin/slots', await adminToken(), { code, floor, status })
}

export async function ask(token: string, vehicle = newVehicle(), preferredFloor: number | null = null, note = 'please') {
  return api<{ id: number }>('POST', '/parking/requests', token, { vehicleNumber: vehicle, preferredFloor, note })
}

/** Ask for a slot and have the admin approve it, so the employee is parked in `slot`. Returns the allocation. */
export async function place(employee: { token: string }, slot: SlotInfo, allowReserved = false) {
  const admin = await adminToken()
  const request = await ask(employee.token)
  await api('PUT', `/admin/requests/${request.id}/approve`, admin, { slotId: slot.id, allowReserved })
  return api<{ id: number; slotCode: string; vehicleNumber: string }>('GET', '/parking/allocation/my', employee.token)
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAdmin = (page: Page) => signIn(page, 'parkadmin', 'admin123', /\/admin$/)
