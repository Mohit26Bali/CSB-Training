import { expect, test } from '@playwright/test'
import { addVehicle, adminToken, api, bookByApi, dayFromToday, newCustomer, serviceId, signInAdmin } from './helpers'

test('a vehicle goes from arriving, to in service, to completed with the final bill', async ({ page }) => {
  const admin = await adminToken()
  const c = await newCustomer()
  const v = await addVehicle(c.token)
  const booked = await bookByApi(c.token, v.id, 'Basic service', dayFromToday(0))

  await signInAdmin(page)
  await page.goto('/admin/schedule')
  await page.getByLabel('Search').fill(v.number)
  const arriving = page.getByRole('region', { name: 'Arriving today' })
  await expect(arriving.getByText(v.number)).toBeVisible()
  await arriving.getByRole('button', { name: `Start service ${booked.number}` }).click()
  const inService = page.getByRole('region', { name: 'In service' })
  await expect(inService.getByText(v.number)).toBeVisible()

  await inService.getByRole('button', { name: `Mark completed ${booked.number}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Final cost (₹)').fill('2750')
  await dialog.getByLabel('Work notes (optional)').fill('Oil and filter changed')
  await dialog.getByRole('button', { name: 'Complete the job' }).click()
  await expect(dialog).toHaveCount(0)

  await page.getByRole('group', { name: 'Which bookings' }).getByRole('button', { name: 'History' }).click()
  await expect(page.getByText('final ₹2,750.00')).toBeVisible()
  const mine = await api<{ status: string; finalCost: number }[]>('GET', '/bookings/my?scope=previous', c.token)
  expect(mine[0]).toMatchObject({ status: 'COMPLETED', finalCost: 2750 })
  void admin
})

test('cancelling needs a reason, which the customer then reads', async ({ page }) => {
  await adminToken()
  const c = await newCustomer()
  const v = await addVehicle(c.token)
  const booked = await bookByApi(c.token, v.id, 'Basic service', dayFromToday(21))
  await signInAdmin(page)
  await page.goto('/admin/schedule')
  await page.getByRole('group', { name: 'Which bookings' }).getByRole('button', { name: 'Upcoming' }).click()
  await page.getByLabel('Search').fill(v.number)
  await page.getByRole('button', { name: `Cancel ${booked.number}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(dialog.getByText('Give the customer a reason for the cancellation')).toBeVisible()
  await dialog.getByLabel('Reason').fill('Parts are delayed')
  await dialog.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(dialog).toHaveCount(0)
  const mine = await api<{ status: string; cancelReason: string }[]>('GET', '/bookings/my?scope=previous', c.token)
  expect(mine[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'Parts are delayed' })
})

test('the number of bays cannot go below what is booked on a far-off day', async ({ page }) => {
  const admin = await adminToken()
  const c = await newCustomer()
  const far = dayFromToday(80)
  for (let i = 0; i < 3; i++) {
    const v = await addVehicle(c.token)
    await bookByApi(c.token, v.id, 'Basic service', far)
  }
  await signInAdmin(page)
  await page.goto('/admin/services')
  const form = page.getByRole('form', { name: 'Service bays' })
  await form.getByLabel('Service bays').fill('1')
  await form.getByRole('button', { name: 'Update bays' }).click()
  // the message names the first day that would be overbooked, which may be earlier than the day booked above
  await expect(form.getByText(/Already \d+ vehicles are booked on \d{4}-\d{2}-\d{2}, so there must be at least that many bays/)).toBeVisible()
  expect((await api<{ bays: number }>('GET', '/admin/bays', admin)).bays).toBe(30)
})

test('renaming a service leaves bookings already made as they were', async ({ page }) => {
  const admin = await adminToken()
  const c = await newCustomer()
  const v = await addVehicle(c.token)
  const id = await serviceId('Basic service')
  await bookByApi(c.token, v.id, 'Basic service', dayFromToday(25))
  await signInAdmin(page)
  await page.goto('/admin/services')
  await page.getByRole('button', { name: 'Edit Basic service' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Basic service plus')
  await dialog.getByLabel('Days in the workshop').fill('3')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog).toHaveCount(0)
  const mine = await api<{ serviceName: string; days: number }[]>('GET', '/bookings/my?scope=upcoming', c.token)
  expect(mine[0]).toMatchObject({ serviceName: 'Basic service', days: 1 })
  const service = (await api<{ id: number; description: string; basePrice: number }[]>('GET', '/admin/services', admin)).find((s) => s.id === id)!
  await api('PUT', `/admin/services/${id}`, admin, { name: 'Basic service', description: service.description, durationDays: 1, basePrice: service.basePrice, active: true })
})

test('long lists load more on request, and the menu counts vehicles due today', async ({ page }) => {
  const admin = await adminToken()
  await signInAdmin(page)
  await page.goto('/admin/schedule')
  await page.getByRole('group', { name: 'Which bookings' }).getByRole('button', { name: 'All' }).click()
  const rows = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3 }) })
  await expect(rows).toHaveCount(20)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(rows).toHaveCount(40)
  const { arrivalsToday } = await api<{ arrivalsToday: number }>('GET', '/admin/dashboard', admin)
  test.skip(arrivalsToday === 0, 'nobody due today in the demo data')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: new RegExp(`^Schedule ?, ${arrivalsToday} arriving today$`) })).toBeVisible()
})
