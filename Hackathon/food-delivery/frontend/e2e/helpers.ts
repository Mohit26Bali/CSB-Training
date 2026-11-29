import { expect, type Page } from '@playwright/test'

export const API = 'http://localhost:8101/api'

export async function adminToken(): Promise<string> {
  const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'restaurant', password: 'admin123' }) })
  return (await res.json()).token
}

export async function api<T = any>(method: string, path: string, token: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined })
  return (await res.json().catch(() => null)) as T
}

/** A brand-new customer account, so a test never depends on what an earlier test left behind. */
export async function newCustomer(): Promise<{ username: string; password: string; token: string }> {
  const username = `e2e.${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
  const password = 'password123'
  const res = await fetch(`${API}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, fullname: 'E2E Customer' }) })
  return { username, password, token: (await res.json()).token }
}

export async function signIn(page: Page, username: string, password: string, expectUrl: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(expectUrl)
}

export async function dish(name: string) {
  const token = await adminToken()
  const menu: any[] = await api('GET', '/admin/menu', token)
  const found = menu.find((m) => m.name === name)
  if (!found) throw new Error(`no dish called ${name}`)
  return { token, dish: found }
}

export async function setDish(token: string, d: any, changes: Partial<{ price: number; active: boolean }>) {
  await api('PUT', `/admin/menu/${d.id}`, token, { name: d.name, description: d.description, category: d.category, price: d.price, vegetarian: d.vegetarian, active: d.active, ...changes })
}

export async function addToCart(page: Page, name: string) {
  await page.getByRole('button', { name: `Add to cart: ${name}` }).click()
}

/** Wide screens show the cart beside the menu and phones show it as a page; either way this ends on the checkout page. */
export async function goToCheckout(page: Page) {
  await page.goto('/checkout')
  await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()
}

export async function fillDelivery(page: Page) {
  await page.getByLabel('Delivery address').fill('Flat 12, Lotus Society, Kothrud, Pune')
  await page.getByLabel('Mobile number').fill('9811122233')
}
