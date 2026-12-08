import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8108/api'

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
  return (await api('POST', '/auth/login', null, { username: 'hoteladmin', password: 'admin123' })).token
}

let counter = 0

/** A brand-new guest, so a test never depends on what an earlier test left behind. */
export async function newGuest() {
  const tag = `${Date.now().toString(36)}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `Tester ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

export function dayFromToday(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface RoomInfo {
  id: number
  number: string
  capacity: number
  type: string
  active: boolean
}

/** Open rooms, biggest first, so a test can pick one that sleeps enough. */
export async function openRooms(): Promise<RoomInfo[]> {
  const all: RoomInfo[] = await api('GET', '/admin/rooms', await adminToken())
  return all.filter((r) => r.active).sort((a, b) => b.capacity - a.capacity || a.number.localeCompare(b.number))
}

export async function requestByApi(token: string, roomId: number, inDays: number, outDays: number, guests = 1) {
  return api<{ id: number; number: string }>('POST', '/bookings', token, { roomId, checkIn: dayFromToday(inDays), checkOut: dayFromToday(outDays), guests })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInAdmin = (page: Page) => signIn(page, 'hoteladmin', 'admin123', /\/admin$/)
