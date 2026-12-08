import { expect, test } from '@playwright/test'
import { api, ask, newRoom, newStudent, place, signIn, wardenToken } from './helpers'

test.describe('signing in and registering', () => {
  test('a wrong password says so, in words, and keeps the user on the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Username').fill('aarav.sharma')
    await page.getByLabel('Password').fill('not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText(/invalid|incorrect|wrong/i)
    await expect(page).toHaveURL(/\/login$/)
  })

  test('registration shows each field error, then a new student lands on My room', async ({ page }) => {
    await page.goto('/register')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText('Full name is required')).toBeVisible()
    await expect(page.getByText(/Username (is required|must be)/)).toBeVisible()
    const tag = Date.now().toString(36)
    await page.getByLabel('Full name').fill(`New Student ${tag}`)
    await page.getByLabel('Username').fill(`new.${tag}`)
    await page.getByLabel('Password').fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/my-room$/)
    await expect(page.getByRole('heading', { name: 'You do not have a room yet' })).toBeVisible()
  })

  test('the demo sign-in buttons are for development only and fill the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Fill in the warden' }).click()
    await expect(page.getByLabel('Username')).toHaveValue('warden')
  })
})

test.describe('a student with no room', () => {
  test('sends a request, sees the place in line, and cancels with a reason', async ({ page }) => {
    const s = await newStudent()
    await signIn(page, s.username, s.password, /\/my-room$/)
    await page.getByRole('button', { name: 'Request a room' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Preferred room type (optional)').selectOption('DOUBLE')
    await dialog.getByLabel('Anything the warden should know? (optional)').fill('Quiet floor please')
    await dialog.getByRole('button', { name: 'Send request' }).click()
    await expect(page.getByRole('status').filter({ hasText: /Request sent. You are number \d+/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Your request is waiting' })).toBeVisible()
    await expect(page.getByText('Asked for a double room')).toBeVisible()
    await expect(page.getByText('“Quiet floor please”')).toBeVisible()

    await page.getByRole('button', { name: 'Cancel request' }).click()
    const cancel = page.getByRole('dialog')
    await cancel.getByLabel('Why? (optional)').fill('Found a flat')
    await cancel.getByRole('button', { name: 'Cancel request' }).click()
    await expect(page.getByText('Your reason: Found a flat')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'You do not have a room yet' })).toBeVisible()
  })

  test('a second request while one is waiting is refused with a clear message', async ({ page }) => {
    const s = await newStudent()
    await ask(s.token)
    await signIn(page, s.username, s.password, /\/my-room$/)
    await expect(page.getByRole('heading', { name: 'Your request is waiting' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Request a room' })).toHaveCount(0)
    await expect(api('POST', '/requests', s.token, {})).rejects.toThrow(/409/)
  })

  test('a rejection shows the warden’s reason', async ({ page }) => {
    const s = await newStudent()
    const request = await ask(s.token)
    await api('PUT', `/admin/requests/${request.id}/reject`, await wardenToken(), { reason: 'No beds until January' })
    await signIn(page, s.username, s.password, /\/my-room$/)
    await expect(page.getByText('Reason: No beds until January')).toBeVisible()
  })

  test('the available rooms can be filtered by type and show free beds as squares and words', async ({ page }) => {
    const s = await newStudent()
    const room = await newRoom('TRIPLE', 3)
    await signIn(page, s.username, s.password, /\/my-room$/)
    await page.getByRole('link', { name: 'Available rooms' }).click()
    await page.getByRole('button', { name: 'Triple' }).click()
    const card = page.getByRole('listitem').filter({ hasText: `Room ${room.number}` })
    await expect(card).toContainText('3 beds free of 3')
    await page.getByRole('button', { name: 'Single' }).click()
    await expect(page.getByText(`Room ${room.number}`)).toHaveCount(0)
  })
})

test.describe('a student with a room', () => {
  test('sees the room, and learns when the warden moves them', async ({ page }) => {
    const s = await newStudent()
    const first = await newRoom('DOUBLE', 2)
    const second = await newRoom('DOUBLE', 2)
    const stay = await place(s, first)
    await signIn(page, s.username, s.password, /\/my-room$/)
    await expect(page.getByRole('heading', { name: `Room ${first.number}` })).toBeVisible()
    await expect(page.getByText('Allocated by')).toBeVisible()

    await api('PUT', `/admin/allocations/${stay.id}/move`, await wardenToken(), { roomId: second.id })
    await page.reload()
    await expect(page.getByRole('heading', { name: `Room ${second.number}` })).toBeVisible()
    await expect(page.getByText(`The warden moved you here from room ${first.number}`)).toBeVisible()
  })

  test('is told when the room they got is not the type they asked for', async ({ page }) => {
    const s = await newStudent()
    const room = await newRoom('DOUBLE', 2)
    const request = await ask(s.token, 'SINGLE')
    await api('PUT', `/admin/requests/${request.id}/approve`, await wardenToken(), { roomId: room.id })
    await signIn(page, s.username, s.password, /\/my-room$/)
    await expect(page.getByText(/a double room, not the type you asked for/)).toBeVisible()
  })

  test('cannot open the warden pages', async ({ page }) => {
    const s = await newStudent()
    await signIn(page, s.username, s.password, /\/my-room$/)
    await page.goto('/admin')
    await expect(page).not.toHaveURL(/\/admin$/)
  })
})
