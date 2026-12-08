import { expect, test } from '@playwright/test'
import { adminToken, api, ask, newEmployee, newSlot, newVehicle, place, signIn } from './helpers'

test.describe('signing in and registering', () => {
  test('a wrong password says so, in words, and keeps the user on the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Username').fill('aarav.sharma')
    await page.getByLabel('Password').fill('not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText(/invalid|incorrect|wrong/i)
    await expect(page).toHaveURL(/\/login$/)
  })

  test('registration shows the field errors, then a new employee lands on My parking', async ({ page }) => {
    await page.goto('/register')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText('Full name is required')).toBeVisible()
    const tag = Date.now().toString(36)
    await page.getByLabel('Full name').fill(`New Employee ${tag}`)
    await page.getByLabel('Username').fill(`new.${tag}`)
    await page.getByLabel('Password').fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/my-parking$/)
    await expect(page.getByRole('heading', { name: 'You do not have a slot yet' })).toBeVisible()
  })

  test('the demo sign-in buttons exist in a development build and fill the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Fill in the parking admin' }).click()
    await expect(page.getByLabel('Username')).toHaveValue('parkadmin')
  })
})

test.describe('an employee with no slot', () => {
  test('sends a request, sees the place in the queue, and cancels with a reason', async ({ page }) => {
    const e = await newEmployee()
    await signIn(page, e.username, e.password, /\/my-parking$/)
    await page.getByRole('button', { name: 'Request a slot' }).click()
    const dialog = page.getByRole('dialog')
    const vehicle = newVehicle()
    await dialog.getByLabel('Vehicle number').fill(vehicle.toLowerCase())
    await dialog.getByLabel('Preferred floor (optional)').selectOption('1')
    await dialog.getByLabel('Anything the parking desk should know? (optional)').fill('Near the lift please')
    await dialog.getByRole('button', { name: 'Send request' }).click()
    await expect(page.getByRole('status').filter({ hasText: /Request sent. You are number \d+ in the queue/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Your request is waiting' })).toBeVisible()
    await expect(page.getByText(`Vehicle ${vehicle} · prefers floor 1`)).toBeVisible() // tidied to upper case
    await expect(page.getByText('“Near the lift please”')).toBeVisible()

    await page.getByRole('button', { name: 'Cancel request' }).click()
    const cancel = page.getByRole('dialog')
    await cancel.getByLabel('Why? (optional)').fill('Taking the bus')
    await cancel.getByRole('button', { name: 'Cancel request' }).click()
    await expect(page.getByText('Your reason: Taking the bus')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'You do not have a slot yet' })).toBeVisible()
  })

  test('a bad vehicle number is a field error, and only floors with slots are offered', async ({ page }) => {
    const e = await newEmployee()
    await signIn(page, e.username, e.password, /\/my-parking$/)
    await page.getByRole('button', { name: 'Request a slot' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Vehicle number').fill('ABCDEF')
    await dialog.getByRole('button', { name: 'Send request' }).click()
    await expect(dialog.getByText('Enter a valid vehicle number such as MH12AB1234')).toBeVisible()
    // only floors that have slots are offered, so there is no way to choose a floor with none
    await expect(dialog.getByLabel('Preferred floor (optional)').locator('option', { hasText: 'Floor 8' })).toHaveCount(0)
    await expect(dialog.getByLabel('Preferred floor (optional)').locator('option', { hasText: 'Ground floor' })).toHaveCount(1)
  })

  test('a vehicle on another employee’s pending request is refused with a message', async ({ page }) => {
    const first = await newEmployee()
    const second = await newEmployee()
    const vehicle = newVehicle()
    await ask(first.token, vehicle)
    await signIn(page, second.username, second.password, /\/my-parking$/)
    await page.getByRole('button', { name: 'Request a slot' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Vehicle number').fill(vehicle)
    await dialog.getByRole('button', { name: 'Send request' }).click()
    await expect(dialog.getByRole('alert')).toContainText("already on another employee's pending request")
    await expect(api('POST', '/parking/requests', second.token, { vehicleNumber: vehicle })).rejects.toThrow(/409/)
  })

  test('a rejection shows the admin’s reason', async ({ page }) => {
    const e = await newEmployee()
    const request = await ask(e.token)
    await api('PUT', `/admin/requests/${request.id}/reject`, await adminToken(), { reason: 'The lot is closed for resurfacing' })
    await signIn(page, e.username, e.password, /\/my-parking$/)
    await expect(page.getByText('Reason: The lot is closed for resurfacing')).toBeVisible()
  })

  test('the free slots page shows bays by floor in words and can be filtered by floor', async ({ page }) => {
    const e = await newEmployee()
    const slot = await newSlot()
    await signIn(page, e.username, e.password, /\/my-parking$/)
    await page.getByRole('link', { name: 'Free slots' }).click()
    await expect(page.getByRole('heading', { name: 'Floor 9' })).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: slot.code })).toContainText('Free')
    await page.getByRole('button', { name: 'Floor 1', exact: true }).click()
    await expect(page.getByText(slot.code)).toHaveCount(0)
  })
})

test.describe('an employee with a slot', () => {
  test('sees the slot and vehicle, and later the history and the move', async ({ page }) => {
    const e = await newEmployee()
    const first = await newSlot()
    const second = await newSlot()
    const stay = await place(e, first)
    await signIn(page, e.username, e.password, /\/my-parking$/)
    await expect(page.getByRole('heading', { name: `Slot ${first.code}` })).toBeVisible()
    await expect(page.getByText(stay.vehicleNumber).first()).toBeVisible()

    await api('PUT', `/admin/allocations/${stay.id}/move`, await adminToken(), { slotId: second.id, reason: 'Closer to the lift' })
    await page.reload()
    await expect(page.getByRole('heading', { name: `Slot ${second.code}` })).toBeVisible()
    await expect(page.getByText(`The parking desk moved you here from slot ${first.code}`)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Slots I have had' })).toBeVisible()
    await expect(page.getByText(/Closer to the lift/)).toBeVisible()
  })

  test('is told when the slot is on another floor, and when it is a reserved bay', async ({ page }) => {
    const e = await newEmployee()
    const bay = await newSlot('RESERVED')
    const request = await ask(e.token, newVehicle(), 1)
    await api('PUT', `/admin/requests/${request.id}/approve`, await adminToken(), { slotId: bay.id, allowReserved: true })
    await signIn(page, e.username, e.password, /\/my-parking$/)
    await expect(page.getByText(/on floor 9, not the floor you asked for/)).toBeVisible()
    await expect(page.getByText('This is a reserved bay.')).toBeVisible()
  })

  test('cannot open the admin pages', async ({ page }) => {
    const e = await newEmployee()
    await signIn(page, e.username, e.password, /\/my-parking$/)
    await page.goto('/admin')
    await expect(page).not.toHaveURL(/\/admin$/)
  })
})
