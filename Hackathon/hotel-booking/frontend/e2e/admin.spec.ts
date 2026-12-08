import { expect, test } from '@playwright/test'
import { adminToken, api, newGuest, openRooms, requestByApi, signInAdmin } from './helpers'

test('a pending request shows who else asked, and confirming releases them', async ({ page }) => {
  const admin = await adminToken()
  const rooms = await openRooms()
  const first = await newGuest()
  const second = await newGuest()
  const a = await requestByApi(first.token, rooms[1].id, 300, 304)
  const b = await requestByApi(second.token, rooms[1].id, 302, 306)

  await signInAdmin(page)
  await page.goto('/admin/bookings')
  await page.getByLabel('Search').fill(first.fullname)
  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: new RegExp(first.fullname) }) })
  await expect(row.getByText('1 other request for this room on these nights:')).toBeVisible()
  await expect(row.getByText(new RegExp(second.fullname))).toBeVisible()
  await row.getByRole('button', { name: `Confirm ${a.number}` }).click()
  await expect(page.getByText(`${a.number} confirmed. 1 other request for those nights released`)).toBeVisible()

  const released = (await api<{ id: number; status: string; cancelReason: string }[]>('GET', '/bookings/my', second.token)).find((x) => x.id === b.id)!
  expect(released.status).toBe('CANCELLED')
  expect(released.cancelReason).toContain('search again')
})

test('cancelling needs a reason, which the guest then reads', async ({ page }) => {
  const rooms = await openRooms()
  const g = await newGuest()
  const booked = await requestByApi(g.token, rooms[2].id, 320, 323)
  await signInAdmin(page)
  await page.goto('/admin/bookings')
  await page.getByLabel('Search').fill(g.fullname)
  await page.getByRole('button', { name: `Cancel ${booked.number}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(dialog.getByText('A reason is required when the hotel cancels a booking')).toBeVisible()
  await dialog.getByLabel('Reason').fill('The room needs repairs')
  await dialog.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(dialog).toHaveCount(0)
  const mine = await api<{ status: string; cancelReason: string }[]>('GET', '/bookings/my', g.token)
  expect(mine[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'The room needs repairs' })
})

test('a room cannot be made too small for a stay that is coming', async ({ page }) => {
  const admin = await adminToken()
  const room = (await openRooms()).find((r) => r.capacity >= 3)!
  const g = await newGuest()
  const stay = await requestByApi(g.token, room.id, 340, 343, 3)
  await api('PUT', `/admin/bookings/${stay.id}/confirm`, admin)
  await signInAdmin(page)
  await page.goto('/admin/rooms')
  await page.getByRole('button', { name: `Edit room ${room.number}` }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Sleeps up to').fill('1')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.getByText(/Booking HB-\d+ has \d+ guests in this room/)).toBeVisible()
  await api('PUT', `/admin/bookings/${stay.id}/cancel`, admin, { reason: 'Test finished' })
})

test('long lists load more on request, and the menu counts what is waiting', async ({ page }) => {
  const admin = await adminToken()
  await signInAdmin(page)
  await page.goto('/admin/bookings')
  await page.getByRole('group', { name: 'Filter by status' }).getByRole('button', { name: 'All' }).click()
  const rows = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2 }) })
  await expect(rows).toHaveCount(20)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(rows).toHaveCount(40)
  const { pendingBookings } = await api<{ pendingBookings: number }>('GET', '/admin/dashboard', admin)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: new RegExp(`^Bookings ?, ${pendingBookings} waiting$`) })).toBeVisible()
})

test('the dashboard separates what is booked from what is completed, and the calendar lists the stays', async ({ page }) => {
  await signInAdmin(page)
  await expect(page.getByText('Booked this month')).toBeVisible()
  await expect(page.getByText('Completed this month')).toBeVisible()
  await page.goto('/admin/calendar')
  await expect(page.getByRole('heading', { level: 2, name: /^Stays in / })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Month grid' })).toBeAttached()
})
