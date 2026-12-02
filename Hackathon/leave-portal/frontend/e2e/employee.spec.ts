import { expect, test, type Page } from '@playwright/test'
import { api, marchDay, newEmployee, nextYear, signIn } from './helpers'

const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })

test('a new employee requests leave for next year against next year’s balance, then cancels it', async ({ page }) => {
  const username = `ui.${Date.now().toString(36)}`
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Fresh Starter')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/leave$/)

  await page.getByRole('button', { name: 'Request leave' }).click()
  const dialog = page.getByRole('dialog', { name: 'Request leave' })
  await field(page, 'From').fill(marchDay(0))
  await field(page, 'To').fill(marchDay(0, 4))
  await expect(dialog.getByText(`18 days of ${nextYear} annual leave available; 13 left after this.`)).toBeVisible()
  await dialog.getByLabel('Reason').fill('Spring trip')
  await dialog.getByRole('button', { name: 'Submit request' }).click()

  const upcoming = page.getByRole('region', { name: 'Upcoming' })
  await expect(upcoming.getByText('Spring trip')).toBeVisible()
  const balance = page.getByRole('region', { name: 'Balance' })
  await expect(balance.getByText('5 requested')).toHaveCount(0) // this year is not touched
  await page.getByRole('group', { name: 'Balance year' }).getByRole('button', { name: String(nextYear) }).click()
  await expect(balance.getByText('0 used, 5 requested')).toBeVisible()

  await upcoming.getByRole('button', { name: /^Cancel leave for/ }).click()
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByRole('region', { name: 'History' }).getByText(/^Cancelled on/)).toBeVisible()
  await expect(balance.getByText('0 used', { exact: true }).first()).toBeVisible()
})

test('a click outside the request dialog keeps what was typed, and a year too far ahead is refused', async ({ page }) => {
  const e = await newEmployee()
  await signIn(page, e.username, e.password, /\/leave$/)
  await page.getByRole('button', { name: 'Request leave' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Reason').fill('A note that took a while to write')
  await page.mouse.click(4, 4)
  await expect(dialog.getByLabel('Reason')).toHaveValue('A note that took a while to write')

  await field(page, 'From').fill(`${nextYear + 2}-03-06`)
  await field(page, 'To').fill(`${nextYear + 2}-03-06`)
  await dialog.getByRole('button', { name: 'Submit request' }).click()
  await expect(dialog.getByText(/Leave can be requested for \d{4} to \d{4} only/)).toBeVisible()
  expect(await api<unknown[]>('GET', '/leave/my', e.token)).toHaveLength(0)
})

test('the sign-in page returns someone to the page they asked for', async ({ page }) => {
  await page.goto('/manager/calendar')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Username').fill('manager')
  await page.getByLabel('Password').fill('manager123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/manager\/calendar$/)
})
