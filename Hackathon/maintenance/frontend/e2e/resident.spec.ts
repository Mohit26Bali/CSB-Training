import { expect, test, type Page } from '@playwright/test'
import { api, managerToken, newRequest, newResident, signIn, technicianFor } from './helpers'

async function openRequest(page: Page, number: string, place: string) {
  await page.getByRole('button', { name: `Open ${number}, ${place}` }).click()
  return page.getByRole('dialog')
}

test.describe('signing in and registering', () => {
  test('a wrong password says so, in words, and stays on the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Username').fill('aarav.sharma')
    await page.getByLabel('Password').fill('not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText(/invalid|incorrect|wrong/i)
    await expect(page).toHaveURL(/\/login$/)
  })

  test('registration shows field errors, then a new resident lands on their requests', async ({ page }) => {
    await page.goto('/register')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText(/full name is required/i)).toBeVisible()
    const tag = Date.now().toString(36)
    await page.getByLabel('Full name').fill(`New Resident ${tag}`)
    await page.getByLabel('Username').fill(`new.${tag}`)
    await page.getByLabel('Password').fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/requests$/)
  })

  test('a resident cannot open the manager pages', async ({ page }) => {
    const r = await newResident()
    await signIn(page, r.username, r.password, /\/requests$/)
    await page.goto('/manager/technicians')
    await expect(page).toHaveURL(/\/requests$/)
  })
})

test.describe('reporting and following a request', () => {
  test('reporting shows the field errors, then the new request with its target time', async ({ page }) => {
    const r = await newResident()
    await signIn(page, r.username, r.password, /\/requests$/)
    await page.getByRole('button', { name: 'Report a problem' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Report it' }).click()
    await expect(dialog.getByText('Choose a category')).toBeVisible()
    await dialog.getByLabel('What kind of problem?').selectOption('PLUMBING')
    await dialog.getByLabel('Where is it?').fill('Flat 9, kitchen')
    await dialog.getByText('High', { exact: true }).click()
    await dialog.getByLabel('What is wrong?').fill('The tap will not stop dripping')
    await dialog.getByRole('button', { name: 'Report it' }).click()
    await expect(page.getByRole('heading', { name: 'Report a problem' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('article', { name: /Flat 9, kitchen/ })).toBeVisible()
  })

  test('a similar open request is mentioned before reporting, and the report still goes through', async ({ page }) => {
    const first = await newResident()
    const second = await newResident()
    const a = await newRequest(first.token, { category: 'ELECTRICAL', place: `Block Z lift ${Date.now()}` })
    await signIn(page, second.username, second.password, /\/requests$/)
    await page.getByRole('button', { name: 'Report a problem' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('What kind of problem?').selectOption('ELECTRICAL')
    await dialog.getByLabel('Where is it?').fill(a.place)
    await expect(dialog.getByText(/already cover this/)).toContainText(a.number)
    await dialog.getByLabel('What is wrong?').fill('Lights flicker and it stops between floors')
    await dialog.getByRole('button', { name: 'Report it' }).click()
    await expect(page.getByRole('heading', { name: 'Report a problem' })).toHaveCount(0)
  })

  test('the panel shows the history, the resident can add a detail and the manager note stays hidden', async ({ page }) => {
    const r = await newResident()
    const req = await newRequest(r.token)
    const m = await managerToken()
    await api('POST', `/manager/requests/${req.id}/notes`, m, { text: 'Secret staff chatter', internal: true })
    await api('POST', `/manager/requests/${req.id}/notes`, m, { text: 'Plumber is on the way', internal: false })
    await signIn(page, r.username, r.password, /\/requests$/)
    const panel = await openRequest(page, req.number, req.place)
    await expect(panel.getByRole('region', { name: 'History' })).toContainText('Plumber is on the way')
    await expect(panel).not.toContainText('Secret staff chatter')
    await panel.getByLabel('Add a detail').fill('It is getting worse')
    await panel.getByRole('button', { name: 'Add note' }).click()
    await expect(panel.getByRole('region', { name: 'History' })).toContainText('It is getting worse')
  })

  test('cancelling asks for confirmation and moves the request to cancelled', async ({ page }) => {
    const r = await newResident()
    const req = await newRequest(r.token)
    await signIn(page, r.username, r.password, /\/requests$/)
    const panel = await openRequest(page, req.number, req.place)
    await panel.getByRole('button', { name: 'Cancel this request' }).click()
    await page.getByRole('dialog').getByLabel('Why (optional)').fill('Fixed it myself')
    await page.getByRole('dialog').getByRole('button', { name: /Cancel (the|this) request|Yes, cancel/ }).click()
    await expect(page.getByRole('article', { name: new RegExp(req.number) })).toContainText(/cancelled/i)
  })

  test('resolved work can be confirmed, or sent back with a reason', async ({ page }) => {
    const r = await newResident()
    const m = await managerToken()
    const tech = await technicianFor('PLUMBING')
    const a = await newRequest(r.token)
    const b = await newRequest(r.token)
    for (const x of [a, b]) {
      await api('PUT', `/manager/requests/${x.id}/assign`, m, { technicianId: tech.id, allowTradeMismatch: false })
      await api('PUT', `/manager/requests/${x.id}/status`, m, { status: 'IN_PROGRESS' })
      await api('PUT', `/manager/requests/${x.id}/status`, m, { status: 'RESOLVED', notes: 'Washer replaced' })
    }
    await signIn(page, r.username, r.password, /\/requests$/)
    let panel = await openRequest(page, a.number, a.place)
    await expect(panel).toContainText('Washer replaced')
    await panel.getByRole('button', { name: 'Yes, it is fixed' }).click()
    await expect(page.getByRole('article', { name: new RegExp(a.number) })).toContainText(/closed/i)
    await page.keyboard.press('Escape')

    panel = await openRequest(page, b.number, b.place)
    await panel.getByRole('button', { name: 'It is not fixed' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Send it back' }).click()
    await expect(dialog.getByText(/required|say what|reason/i).first()).toBeVisible()
    await dialog.getByLabel('What is still wrong').fill('It leaks again')
    await dialog.getByRole('button', { name: 'Send it back' }).click()
    await expect(page.getByRole('article', { name: new RegExp(b.number) })).toContainText(/in progress/i)
  })
})
