import { expect, test } from '@playwright/test'
import { adminToken, api, at, newEmployee, newEvent, register, signIn } from './helpers'

async function find(page: import('@playwright/test').Page, title: string) {
  await page.goto('/events')
  await page.getByLabel('Search by title, venue or description').fill(title)
  const row = page.getByRole('listitem').filter({ hasText: title })
  await expect(row).toHaveCount(1)
  return row
}

test.describe('signing in and registering', () => {
  test('a wrong password says so, in words, and keeps the user on the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Username').fill('aarav.sharma')
    await page.getByLabel('Password').fill('not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText(/invalid|incorrect|wrong/i)
    await expect(page).toHaveURL(/\/login$/)
  })

  test('registration shows the field errors, then a new employee lands on the events', async ({ page }) => {
    await page.goto('/register')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText('Full name is required')).toBeVisible()
    const tag = Date.now().toString(36)
    await page.getByLabel('Full name').fill(`New Employee ${tag}`)
    await page.getByLabel('Username').fill(`new.${tag}`)
    await page.getByLabel('Password').fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/events$/)
  })

  test('the demo sign-in buttons exist in a development build and fill the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Fill in the event admin' }).click()
    await expect(page.getByLabel('Username')).toHaveValue('eventadmin')
  })
})

test.describe('events', () => {
  test('are an agenda by day, and a seat is taken and given up with a reason', async ({ page }) => {
    const event = await newEvent()
    const e = await newEmployee()
    await signIn(page, e.username, e.password, /\/events$/)
    const row = await find(page, event.title)
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible() // a day heading
    await expect(row).toContainText('5 of 5 seats left')
    await row.getByRole('button', { name: `Register for ${event.title}` }).click()
    await expect(page.getByRole('status').filter({ hasText: `You have a seat at ‘${event.title}’` })).toBeVisible()
    await expect(row).toContainText('You have a seat')
    await expect(row).toContainText('4 of 5 seats left')

    await row.getByRole('button', { name: `Cancel ${event.title}` }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Why? (optional)').fill('A clashing meeting')
    await dialog.getByRole('button', { name: 'Cancel registration' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Your registration is cancelled' })).toBeVisible()
    await expect(row.getByRole('button', { name: `Register for ${event.title}` })).toBeVisible()
  })

  test('a full event offers the waitlist, and the person moves up when a seat frees', async ({ page }) => {
    const event = await newEvent({ capacity: 1 })
    const holder = await newEmployee('Holder')
    const seat = await register(holder.token, event.id)
    const e = await newEmployee()
    await signIn(page, e.username, e.password, /\/events$/)
    const row = await find(page, event.title)
    await expect(row).toContainText('Full')
    await row.getByRole('button', { name: `Join the waitlist for ${event.title}` }).click()
    await expect(page.getByRole('status').filter({ hasText: 'You are number 1 on the waitlist' })).toBeVisible()
    await page.getByRole('link', { name: 'My registrations' }).click()
    await expect(page.getByText('Waitlist place 1')).toBeVisible()

    await api('POST', `/registrations/${seat.id}/cancel`, holder.token, { reason: 'Flu' })
    await page.reload()
    await expect(page.getByRole('heading', { name: 'What changed' })).toBeVisible()
    await expect(page.getByText(/You moved up from the waitlist and got a seat on/)).toBeVisible()
    await expect(page.getByText('You have a seat')).toBeVisible()
  })

  test('an overlap is shown on the row and confirmed before the second seat is taken', async ({ page }) => {
    const first = await newEvent({ days: 700, hour: 10, hours: 3 })
    const second = await newEvent({ days: 700, hour: 11, hours: 2 })
    const e = await newEmployee()
    await register(e.token, first.id)
    await signIn(page, e.username, e.password, /\/events$/)
    const row = await find(page, second.title)
    await expect(row).toContainText(`Overlaps ${first.title}`)
    await row.getByRole('button', { name: `Register for ${second.title}` }).click()
    const dialog = page.getByRole('dialog', { name: 'This overlaps another event' })
    await expect(dialog).toContainText(first.title)
    await dialog.getByRole('button', { name: 'Do not register' }).click()
    await expect(row).not.toContainText('You have a seat')
    await row.getByRole('button', { name: `Register for ${second.title}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Register for both' }).click()
    await expect(page.getByRole('status').filter({ hasText: `You have a seat at ‘${second.title}’` })).toBeVisible()
  })

  test('the filters narrow the list: category, search and "only events I am in"', async ({ page }) => {
    const sport = await newEvent({ category: 'Sports' })
    const talk = await newEvent({ category: 'Tech Talk' })
    const e = await newEmployee()
    await register(e.token, talk.id)
    await signIn(page, e.username, e.password, /\/events$/)
    await page.getByLabel('Search by title, venue or description').fill('E2E')
    await page.getByRole('button', { name: 'Sports', exact: true }).click()
    await expect(page.getByRole('listitem').filter({ hasText: sport.title })).toHaveCount(1)
    await expect(page.getByRole('listitem').filter({ hasText: talk.title })).toHaveCount(0)
    await page.getByRole('button', { name: 'Tech Talk', exact: true }).click()
    await page.getByLabel('Only events I am in').check()
    await expect(page.getByRole('listitem').filter({ hasText: talk.title })).toHaveCount(1)
    await expect(page.getByRole('listitem').filter({ hasText: sport.title })).toHaveCount(0)
  })

  test('cannot open the admin pages', async ({ page }) => {
    const e = await newEmployee()
    await signIn(page, e.username, e.password, /\/events$/)
    await page.goto('/admin')
    await expect(page).not.toHaveURL(/\/admin$/)
  })
})

test.describe('my registrations tell what changed', () => {
  test('a cancelled event stays visible with the reason and no cancel button', async ({ page }) => {
    const event = await newEvent()
    const e = await newEmployee()
    await register(e.token, event.id)
    await api('POST', `/admin/events/${event.id}/cancel`, await adminToken(), { reason: 'The venue is flooded' })
    await signIn(page, e.username, e.password, /\/events$/)
    await page.getByRole('link', { name: 'My registrations' }).click()
    const row = page.getByRole('listitem').filter({ hasText: event.title })
    await expect(row).toContainText('Event cancelled')
    await expect(row).toContainText('The event was cancelled: The venue is flooded')
    await expect(row.getByRole('button')).toHaveCount(0)
  })

  test('a moved event says where and when it used to be', async ({ page }) => {
    const event = await newEvent({ days: 300, hour: 10 })
    const e = await newEmployee()
    await register(e.token, event.id)
    await api('PUT', `/admin/events/${event.id}`, await adminToken(), {
      title: event.title, category: 'Workshop', venue: 'Hall 2', description: 'About it', startsAt: at(301, 14), endsAt: at(301, 16), capacity: 5,
    })
    await signIn(page, e.username, e.password, /\/events$/)
    await page.getByRole('link', { name: 'My registrations' }).click()
    const row = page.getByRole('listitem').filter({ hasText: event.title })
    await expect(row).toContainText('This event was moved. It used to start')
    await expect(row).toContainText('at Hall 1')
    await expect(page.getByRole('heading', { name: 'What changed' })).toBeVisible()
  })

  test('a removed participant sees the reason', async ({ page }) => {
    const event = await newEvent()
    const e = await newEmployee()
    const seat = await register(e.token, event.id)
    await api('POST', `/admin/registrations/${seat.id}/remove`, await adminToken(), { reason: 'Left the company' })
    await signIn(page, e.username, e.password, /\/events$/)
    await page.getByRole('link', { name: 'My registrations' }).click()
    const row = page.getByRole('listitem').filter({ hasText: event.title })
    await expect(row).toContainText('Removed')
    await expect(row).toContainText('You were removed: Left the company')
  })

  test('an employee’s own cancellation is not listed, and past events load on request', async ({ page }) => {
    const event = await newEvent()
    const e = await newEmployee()
    const seat = await register(e.token, event.id)
    await api('POST', `/registrations/${seat.id}/cancel`, e.token, {})
    await signIn(page, e.username, e.password, /\/events$/)
    await page.getByRole('link', { name: 'My registrations' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: event.title })).toHaveCount(0)
    await expect(page.getByText('You are not registered for anything yet')).toBeVisible()
    await page.getByRole('button', { name: 'Show past events' }).click()
    await expect(page.getByText('No past events.')).toBeVisible()
  })

  test('the seeded employee has a Coming up list', async ({ page }) => {
    await signIn(page, 'aarav.sharma', 'employee123', /\/events$/)
    await page.getByRole('link', { name: 'My registrations' }).click()
    await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible()
  })
})
