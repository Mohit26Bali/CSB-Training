import { expect, test } from '@playwright/test'
import { api, dayFromToday, newGuest, openRooms, requestByApi, signIn } from './helpers'

test('a new guest finds a room, sends a request and cancels it', async ({ page }) => {
  const username = `ui.${Date.now().toString(36)}`
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Fresh Guest')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/rooms$/)

  await page.getByLabel('Check-in').fill(dayFromToday(240))
  await page.getByLabel('Check-out').fill(dayFromToday(243))
  await page.getByRole('button', { name: /^Book this room/ }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/You can cancel free of charge until/)).toBeVisible()
  await dialog.getByLabel('Special requests (optional)').fill('A quiet floor please')
  await dialog.getByRole('button', { name: 'Send booking request' }).click()

  await expect(page).toHaveURL(/\/bookings$/)
  await expect(page.getByText('Waiting for the hotel to confirm.')).toBeVisible()
  await page.getByRole('button', { name: /^Cancel booking HB-/ }).click()
  await page.getByRole('dialog').getByLabel('Reason (optional)').fill('Plans changed')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByText('No upcoming stays')).toBeVisible()
  await page.getByRole('button', { name: 'Past and cancelled' }).click()
  await expect(page.getByText('Cancelled by you: Plans changed')).toBeVisible()
})

test('a guest cannot hold a second room for the same nights, and is told which booking is in the way', async ({ page }) => {
  const g = await newGuest()
  const rooms = await openRooms()
  const first = await requestByApi(g.token, rooms[0].id, 260, 263)
  await signIn(page, g.username, g.password, /\/rooms$/)
  await page.getByLabel('Check-in').fill(dayFromToday(261))
  await page.getByLabel('Check-out').fill(dayFromToday(264))
  await page.getByRole('button', { name: /^Book this room/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send booking request' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(`You already have booking ${first.number}`)
  expect(await api<unknown[]>('GET', '/bookings/my?scope=upcoming', g.token)).toHaveLength(1)
})

test('a room that is not free for the dates is not offered', async ({ page }) => {
  const admin = (await api('POST', '/auth/login', null, { username: 'hoteladmin', password: 'admin123' })).token
  const g = await newGuest()
  const rooms = await openRooms()
  const stay = await requestByApi(g.token, rooms[0].id, 280, 283)
  await api('PUT', `/admin/bookings/${stay.id}/confirm`, admin)
  const other = await newGuest()
  await signIn(page, other.username, other.password, /\/rooms$/)
  await page.getByLabel('Check-in').fill(dayFromToday(280))
  await page.getByLabel('Check-out').fill(dayFromToday(283))
  await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^Room ${rooms[0].number},`) })).toHaveCount(0)
})

test('the sign-in page returns a guest to the page they asked for', async ({ page }) => {
  const g = await newGuest()
  await page.goto('/bookings')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Username').fill(g.username)
  await page.getByLabel('Password').fill(g.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/bookings$/)
})
