import { expect, test } from '@playwright/test'
import { api, bookByApi, dayFromToday, newCustomer, openTimes, signInProvider, tokenFor } from './helpers'

test('the provider confirms several requests at once', async ({ page }) => {
  const { slots, date } = await openTimes(45)
  const a = await newCustomer()
  const b = await newCustomer()
  await bookByApi(a.token, slots[0].id)
  await bookByApi(b.token, slots[1].id)

  await signInProvider(page)
  await page.goto('/provider/appointments')
  await page.getByLabel('On day').fill(date)
  await expect(page.getByRole('heading', { name: new RegExp(a.fullname) })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(2)

  await page.getByRole('button', { name: 'Select all 2 to confirm' }).click()
  await page.getByRole('button', { name: 'Confirm selected (2)' }).click()
  await expect(page.getByText('2 appointments confirmed')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)

  const mine = await api<{ status: string }[]>('GET', '/appointments/my', a.token)
  expect(mine[0].status).toBe('CONFIRMED')
})

test('the provider cancels with a reason the customer then reads', async ({ page }) => {
  const { slots, date } = await openTimes(46)
  const c = await newCustomer()
  const booked = await bookByApi(c.token, slots[0].id)

  await signInProvider(page)
  await page.goto('/provider/appointments')
  await page.getByLabel('On day').fill(date)
  await page.getByRole('button', { name: `Cancel ${booked.number}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Cancel appointment' }).click()
  await expect(dialog.getByLabel('Reason for the customer')).toHaveAttribute('aria-invalid', 'true')   // a reason is required
  await expect(dialog.getByText('Give the customer a reason for the cancellation')).toBeVisible()
  await dialog.getByLabel('Reason for the customer').fill('Called away to the hospital')
  await dialog.getByRole('button', { name: 'Cancel appointment' }).click()
  await expect(dialog).toHaveCount(0)

  const mine = await api<{ status: string; cancelReason: string }[]>('GET', '/appointments/my', c.token)
  expect(mine[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'Called away to the hospital' })
})

test('the provider adds a stretch of times on the calendar and withdraws one', async ({ page }) => {
  const date = dayFromToday(50)
  await signInProvider(page, 'ritu.bansal')
  await page.goto('/provider/calendar')
  await page.getByRole('button', { name: 'Add times' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add times' })
  await dialog.getByLabel('Date').fill(date)
  await dialog.getByLabel('From').fill('17:00')
  await dialog.getByLabel('To', { exact: true }).fill('18:00')
  await dialog.getByRole('button', { name: 'Add times' }).click()
  await expect(page.getByText('2 times added')).toBeVisible()

  for (let week = 0; week < 7; week++) await page.getByRole('button', { name: 'Next week' }).click()    // day 50 is in the eighth week
  const open = page.getByRole('button', { name: /\sOpen$/ })
  await expect(open).toHaveCount(2)
  await open.first().click()
  await page.getByRole('button', { name: 'Withdraw this time' }).click()
  await expect(page.getByText('Time withdrawn')).toBeVisible()
  await expect(open).toHaveCount(1)

  const token = await tokenFor('ritu.bansal', 'provider123')
  expect(await api<unknown[]>('GET', `/provider/slots?from=${date}&days=1`, token)).toHaveLength(1)
})

test('the list loads more on request instead of all at once', async ({ page }) => {
  await signInProvider(page)
  await page.goto('/provider/appointments')
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2 }) })).toHaveCount(20)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2 }) })).toHaveCount(40)
})

test('the waiting count in the menu matches the dashboard', async ({ page }) => {
  await signInProvider(page)
  const token = await tokenFor('dr.mehta', 'provider123')
  const { pending } = await api<{ pending: number }>('GET', '/provider/dashboard', token)
  test.skip(pending === 0, 'nothing waiting in the seed data')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: new RegExp(`^Appointments ?, ${pending} waiting$`) })).toBeVisible()
})
