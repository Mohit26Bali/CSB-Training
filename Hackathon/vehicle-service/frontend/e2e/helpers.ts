import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8102/api'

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
  const token: string = (await api('POST', '/auth/login', null, { username: 'serviceadmin', password: 'admin123' })).token
  // plenty of bays, so a test never fails because the seeded days happen to be full
  await api('PUT', '/admin/bays', token, { bays: 30 })
  return token
}

let counter = 0

/** A brand-new customer, so a test never depends on what an earlier test left behind. */
export async function newCustomer() {
  const tag = `${Date.now().toString(36)}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `Tester ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ'

/** A registration number nobody else has: two letters, two digits, three letters, four digits. */
export function newPlate(): string {
  const n = Date.now() + ++counter * 7919
  const l = (i: number) => letters[Math.floor(n / 23 ** i) % 23]
  return `MH14${l(0)}${l(1)}${l(2)}${String(n % 10000).padStart(4, '0')}`
}

export async function addVehicle(token: string, plate = newPlate()) {
  const v = await api<{ id: number; number: string }>('POST', '/vehicles', token, { number: plate, type: 'CAR', make: 'Tata', model: 'Nexon', year: 2021 })
  return v
}

export function dayFromToday(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function serviceId(name: string): Promise<number> {
  const token = await adminToken()
  const all: { id: number; name: string }[] = await api('GET', '/admin/services', token)
  const found = all.find((s) => s.name === name)
  if (!found) throw new Error(`no service called ${name}`)
  return found.id
}

export async function bookByApi(token: string, vehicleId: number, serviceName: string, day: string) {
  return api<{ id: number; number: string }>('POST', '/bookings', token, { vehicleId, serviceTypeId: await serviceId(serviceName), serviceDate: day })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAdmin = (page: Page) => signIn(page, 'serviceadmin', 'admin123', /\/admin$/)
