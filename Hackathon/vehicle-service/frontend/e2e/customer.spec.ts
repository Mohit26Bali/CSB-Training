import { expect, test } from '@playwright/test'
import { addVehicle, api, bookByApi, dayFromToday, newCustomer, newPlate, signIn } from './helpers'

test('a customer adds a Bharat-series vehicle, books a service on a free day and cancels it', async ({ page }) => {
  const username = `ui.${Date.now().toString(36)}`
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Fresh Owner')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/services$/)

  await page.goto('/vehicles')
  await page.getByRole('button', { name: 'Add a vehicle' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add a vehicle' })
  await dialog.getByLabel('Registration number').fill('22 BH 1234 AA')
  await dialog.getByLabel('Kind of vehicle').selectOption('CAR')
  await dialog.getByLabel('Make').fill('Maruti Suzuki')
  await dialog.getByLabel('Model').fill('Baleno')
  await dialog.getByLabel('Year').fill('2022')
  await dialog.getByRole('button', { name: 'Save vehicle' }).click()
  await expect(page.getByRole('heading', { name: 'Maruti Suzuki Baleno' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Book a service for 22BH1234AA' })).toBeVisible()

  await page.getByRole('link', { name: 'Book a service for 22BH1234AA' }).click()
  await expect(page.getByLabel('Which vehicle?')).toHaveValue(/\d+/)
  await page.getByRole('button', { name: /^AC service/ }).click()
  await page.getByRole('button', { name: 'Later days' }).click()
  await page.getByRole('list', { name: 'Service day' }).getByRole('button').and(page.locator(':enabled')).first().click()
  await expect(page.getByRole('complementary', { name: 'Your booking' }).getByText(/₹/)).toBeVisible()
  await page.getByRole('button', { name: 'Book this service' }).click()

  await expect(page).toHaveURL(/\/services$/)
  await expect(page.getByRole('heading', { name: /AC service/ })).toBeVisible()
  await page.getByRole('button', { name: /^Cancel booking VS-/ }).click()
  await page.getByRole('dialog').getByLabel('Reason (optional)').fill('Plans changed')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByText('Nothing booked')).toBeVisible()
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.getByText('Cancelled by you: Plans changed')).toBeVisible()
})

test('a click outside the vehicle form keeps what was typed, and a model year too far ahead is refused', async ({ page }) => {
  const c = await newCustomer()
  await signIn(page, c.username, c.password, /\/services$/)
  await page.goto('/vehicles')
  await page.getByRole('button', { name: 'Add a vehicle' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Registration number').fill(newPlate())
  await page.mouse.click(4, 4)
  await expect(dialog.getByLabel('Registration number')).not.toHaveValue('')

  await dialog.getByLabel('Kind of vehicle').selectOption('CAR')
  await dialog.getByLabel('Make').fill('Tata')
  await dialog.getByLabel('Model').fill('Nexon')
  await dialog.getByLabel('Year').fill(String(new Date().getFullYear() + 3))
  await dialog.getByRole('button', { name: 'Save vehicle' }).click()
  await expect(dialog.getByText(/Year cannot be later than \d{4}/)).toBeVisible()
  expect(await api<unknown[]>('GET', '/vehicles', c.token)).toHaveLength(0)
})

test('a second booking of the same vehicle on the same day is refused with a clear message', async ({ page }) => {
  const c = await newCustomer()
  const v = await addVehicle(c.token)
  await bookByApi(c.token, v.id, 'Basic service', dayFromToday(14))   // the first day of the second fortnight on the booking page
  await signIn(page, c.username, c.password, /\/services$/)
  await page.goto(`/book?vehicle=${v.id}`)
  await page.getByRole('button', { name: /^Basic service/ }).click()
  await page.getByRole('button', { name: 'Later days' }).click()
  await page.getByRole('list', { name: 'Service day' }).getByRole('button').first().click()
  await page.getByRole('button', { name: 'Book this service' }).click()
  await expect(page.getByRole('alert')).toContainText('already has a service booked')
  expect(await api<unknown[]>('GET', '/bookings/my?scope=upcoming', c.token)).toHaveLength(1)
})

test('the sign-in page returns a customer to the page they asked for', async ({ page }) => {
  const c = await newCustomer()
  await page.goto('/vehicles')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Username').fill(c.username)
  await page.getByLabel('Password').fill(c.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/vehicles$/)
})
