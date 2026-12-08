import { expect, test } from '@playwright/test'
import { api, librarianToken, newBook, newMember, reserveByApi, signIn } from './helpers'

test('a new member finds a book, reserves it and cancels the reservation', async ({ page }) => {
  const book = await newBook(2)
  const username = `ui.${Date.now().toString(36)}`
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Fresh Reader')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/catalogue$/)

  await page.getByLabel('Search').fill(book.title)
  await expect(page.getByRole('heading', { level: 2, name: book.title })).toBeVisible()
  const row = page.getByRole('listitem').filter({ hasText: book.title })
  await expect(row.getByText('2 of 2 in')).toBeVisible()
  await page.getByRole('button', { name: `Reserve ${book.title}` }).click()
  await expect(page.getByText('You reserved it')).toBeVisible()

  await page.getByRole('link', { name: 'My shelf' }).first().click()
  await expect(page.getByRole('region', { name: 'Reserved (1)' }).getByRole('heading', { name: book.title })).toBeVisible()
  await page.getByRole('button', { name: `Cancel reservation for ${book.title}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel reservation' }).click()
  await expect(page.getByText('No reservations waiting at the desk.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'History' }).getByText('Cancelled by you')).toBeVisible()
})

test('a book with no free copy cannot be reserved, and "only books I can reserve now" hides it', async ({ page }) => {
  const book = await newBook(1)
  const first = await newMember()
  const second = await newMember()
  await reserveByApi(first.token, book.id)
  await signIn(page, second.username, second.password, /\/catalogue$/)
  await page.getByLabel('Search').fill(book.title)
  await expect(page.getByRole('listitem').filter({ hasText: book.title }).getByText('All copies out')).toBeVisible()
  await expect(page.getByRole('button', { name: `Reserve ${book.title}` })).toBeDisabled()
  await page.getByRole('switch', { name: 'Only books I can reserve now' }).click()
  await expect(page.getByText('No books match your search')).toBeVisible()
})

test('a search for dashes finds nothing, and an ISBN can be typed with dashes', async ({ page }) => {
  const m = await newMember()
  await signIn(page, m.username, m.password, /\/catalogue$/)
  await page.getByLabel('Search').fill('--')
  await expect(page.getByText('No books match your search')).toBeVisible()
  await page.getByLabel('Search').fill('978-1')
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
})

test('a reservation released by the desk shows the reason on the member’s shelf', async ({ page }) => {
  const book = await newBook(1)
  const m = await newMember()
  const r = await reserveByApi(m.token, book.id)
  await api('PUT', `/librarian/loans/${r.id}/cancel`, await librarianToken(), { reason: 'Not collected in a week' })
  await signIn(page, m.username, m.password, /\/catalogue$/)
  await page.goto('/shelf')
  await expect(page.getByRole('region', { name: 'History' }).getByText('Cancelled by the library desk: Not collected in a week')).toBeVisible()
})

test('the sign-in page returns a member to the page they asked for', async ({ page }) => {
  const m = await newMember()
  await page.goto('/shelf')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Username').fill(m.username)
  await page.getByLabel('Password').fill(m.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/shelf$/)
})
