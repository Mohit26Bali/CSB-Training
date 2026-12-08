import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8116/api'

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

export async function librarianToken(): Promise<string> {
  return (await api('POST', '/auth/login', null, { username: 'librarian', password: 'librarian123' })).token
}

let counter = 0

/** A brand-new member, so a test never depends on what an earlier test left behind. */
export async function newMember() {
  const tag = `${Date.now().toString(36)}${++counter}`
  const username = `e2e.${tag}`
  const password = 'password123'
  const fullname = `Tester ${tag}`
  const token: string = (await api('POST', '/auth/register', null, { username, password, fullname })).token
  return { username, password, fullname, token }
}

/** An ISBN-13 with a correct check digit that nobody else has. */
export function newIsbn(): string {
  const body = `978${String(Date.now() % 1_000_000).padStart(6, '0')}${String(++counter).padStart(3, '0')}`.slice(0, 12)
  const sum = [...body].reduce((s, c, i) => s + Number(c) * (i % 2 === 0 ? 1 : 3), 0)
  return body + String((10 - (sum % 10)) % 10)
}

/** A book of its own, so a test can search for it by title and count its copies. */
export async function newBook(copies = 2, category = 'Fiction') {
  const token = await librarianToken()
  const title = `E2E Book ${Date.now().toString(36)}${++counter}`
  const book = await api<{ id: number; title: string; isbn: string }>('POST', '/librarian/books', token, { title, author: 'Test Author', isbn: newIsbn(), category, totalCopies: copies })
  return { ...book, title }
}

export async function reserveByApi(memberToken: string, bookId: number) {
  return api<{ id: number }>('POST', '/loans', memberToken, { bookId })
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export const signInLibrarian = (page: Page) => signIn(page, 'librarian', 'librarian123', /\/desk$/)
