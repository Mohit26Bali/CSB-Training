import { expect, test } from '@playwright/test'
import { api, bookByApi, newCustomer, openTimes, signIn } from './helpers'

test('a visitor registers, finds a provider, requests a time and cancels it', async ({ page }) => {
  const username = `ui.${Date.now().toString(36)}`
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Fresh Visitor')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/providers$/)

  await page.getByLabel('Search').fill('dentist')
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(1)
  await page.getByRole('link', { name: /Dr\. Arvind Rao/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dr. Arvind Rao' })).toBeVisible()

  await page.getByRole('button', { name: 'Later week' }).click()        // a week ahead, so the booking can still be cancelled
  await page.getByRole('button', { name: /^Book / }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Request this appointment' })
  await expect(dialog.getByText('You can cancel until')).toBeVisible()
  await dialog.getByLabel('What is it about? (optional)').fill('Chipped tooth')
  await dialog.getByRole('button', { name: 'Request this time' }).click()

  await expect(page).toHaveURL(/\/appointments$/)
  await expect(page.getByRole('heading', { name: /Dr\. Arvind Rao/ })).toBeVisible()
  await expect(page.getByText('Waiting for the provider to confirm.')).toBeVisible()

  await page.getByRole('button', { name: /^Cancel appointment AP-/ }).click()
  const cancel = page.getByRole('dialog')
  await cancel.getByLabel('Reason (optional)').fill('Travelling that day')
  await cancel.getByRole('button', { name: 'Cancel appointment' }).click()
  await expect(page.getByText('No upcoming appointments')).toBeVisible()
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.getByText('Cancelled by you: Travelling that day')).toBeVisible()
})

test('if someone else takes the time first, the dialog says so', async ({ page }) => {
  const { slots } = await openTimes(40)
  const first = await newCustomer()
  const second = await newCustomer()
  await signIn(page, second.username, second.password, /\/providers$/)
  await page.goto(`/providers/${slots[0].providerId}`)
  for (let week = 0; week < 5; week++) await page.getByRole('button', { name: 'Later week' }).click()   // day 40 is in the sixth week
  await page.getByRole('list', { name: 'Days' }).getByRole('button').nth(5).click()
  await page.getByRole('button', { name: /^Book 9:00/ }).click()

  await bookByApi(first.token, slots[0].id)
  await page.getByRole('button', { name: 'Request this time' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(/taken|booked|available/i)
  const mine = await api<unknown[]>('GET', '/appointments/my', second.token)
  expect(mine).toHaveLength(0)
})

test('the sign-in page returns a customer to the page they asked for', async ({ page }) => {
  const c = await newCustomer()
  await page.goto('/appointments')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Username').fill(c.username)
  await page.getByLabel('Password').fill(c.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/appointments$/)
})
