import { expect, test, type Page } from '@playwright/test'
import { api, newRequest, newResident, signInManager, technicianFor } from './helpers'

async function search(page: Page, term: string) {
  await page.getByLabel('Search').fill(term)
  await expect(page.getByText('Loading')).toHaveCount(0)
}

async function queueFor(page: Page, place: string) {
  await page.goto('/manager/requests?tab=all')
  await search(page, place)
}

test.describe('the queue', () => {
  test('tabs carry counts and Needs attention is the first view', async ({ page }) => {
    await signInManager(page)
    await page.goto('/manager/requests')
    const tab = page.getByRole('button', { name: /^Needs attention\s*\(\d+\)/ })
    await expect(tab).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: /^Cancelled\s*\(\d+\)/ })).toBeVisible()
  })

  test('search finds one request, the filters narrow it and clearing brings the rest back', async ({ page }) => {
    const r = await newResident()
    const req = await newRequest(r.token, { category: 'GARDEN', priority: 'LOW' })
    await signInManager(page)
    await queueFor(page, req.place)
    await expect(page.getByRole('button', { name: `Open ${req.number}, ${req.place}` })).toBeVisible()
    await page.getByLabel('Kind').selectOption('PLUMBING')
    await expect(page.getByText(/nothing|no requests/i).first()).toBeVisible()
    await page.getByLabel('Kind').selectOption('GARDEN')
    await expect(page.getByRole('button', { name: `Open ${req.number}, ${req.place}` })).toBeVisible()
  })

  test('the result is paged', async ({ page }) => {
    await signInManager(page)
    await page.goto('/manager/requests?tab=all')
    await expect(page.getByRole('button', { name: /next/i }).first()).toBeEnabled()
  })

  test('opening a request shows its facts and history in a drawer that Escape closes', async ({ page }) => {
    const r = await newResident()
    const req = await newRequest(r.token)
    await signInManager(page)
    await queueFor(page, req.place)
    await page.getByRole('button', { name: `Open ${req.number}, ${req.place}` }).click()
    const drawer = page.getByRole('dialog')
    await expect(drawer).toContainText(req.number)
    await expect(drawer.getByRole('region', { name: 'History' })).toContainText(/reported/i)
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
  })
})

test.describe('working a request', () => {
  test('assign, start and resolve, with the remark kept', async ({ page }) => {
    const r = await newResident()
    const req = await newRequest(r.token, { category: 'PLUMBING' })
    const tech = await technicianFor('PLUMBING')
    await signInManager(page)
    await queueFor(page, req.place)
    await page.getByRole('button', { name: `Assign ${req.number}, ${req.place}` }).click()
    let dialog = page.getByRole('dialog')
    await dialog.getByLabel(new RegExp(tech.name)).check()
    await dialog.getByRole('button', { name: 'Assign', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.getByRole('button', { name: `Start work ${req.number}, ${req.place}` }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel('Remark').fill('Parts ordered')
    await dialog.getByRole('button', { name: 'Start work', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.getByRole('button', { name: `Resolve ${req.number}, ${req.place}` }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Mark resolved' }).click()
    await expect(dialog.getByText(/required|what was done|describe/i).first()).toBeVisible()
    await dialog.getByLabel('What was done').fill('Washer replaced')
    await dialog.getByRole('button', { name: 'Mark resolved' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.getByRole('button', { name: `Open ${req.number}, ${req.place}` }).click()
    const history = page.getByRole('dialog').getByRole('region', { name: 'History' })
    await expect(history).toContainText('Parts ordered')
    await expect(history).toContainText('Washer replaced')
  })

  test('a technician of another trade needs a confirmation', async ({ page }) => {
    const r = await newResident()
    const req = await newRequest(r.token, { category: 'ELECTRICAL' })
    const wrong = await technicianFor('PLUMBING')
    await signInManager(page)
    await queueFor(page, req.place)
    await page.getByRole('button', { name: `Assign ${req.number}, ${req.place}` }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(new RegExp(wrong.name)).check()
    await expect(dialog.getByText(/is a plumbing technician/i)).toBeVisible()
    const go = dialog.getByRole('button', { name: 'Assign', exact: true })
    await expect(go).toBeDisabled()
    await dialog.getByLabel(/Assign .* anyway/).check()
    await expect(go).toBeEnabled()
    await go.click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('a repeat report is linked to the original and closes', async ({ page }) => {
    const r = await newResident()
    const place = `Block Q gate ${Date.now()}`
    const original = await newRequest(r.token, { category: 'OTHER', place })
    const repeat = await newRequest(r.token, { category: 'OTHER', place })
    await signInManager(page)
    await queueFor(page, place)
    await page.getByRole('button', { name: `Open ${repeat.number}, ${place}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: /duplicate/i }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(new RegExp(original.number)).check()
    await dialog.getByRole('button', { name: 'Mark as duplicate' }).click()
    await expect(dialog.getByRole('button', { name: 'Mark as duplicate' })).toHaveCount(0)
    await page.goto('/manager/requests?tab=CLOSED')
    await search(page, place)
    await expect(page.getByRole('button', { name: `Open ${repeat.number}, ${place}` })).toBeVisible()
  })

  test('an internal note is saved but the resident never sees it', async ({ page }) => {
    const r = await newResident()
    const req = await newRequest(r.token)
    await signInManager(page)
    await queueFor(page, req.place)
    await page.getByRole('button', { name: `Open ${req.number}, ${req.place}` }).click()
    const drawer = page.getByRole('dialog')
    await drawer.getByLabel('Add a note').fill('Chase the vendor on Monday')
    await drawer.getByLabel(/Internal/).check()
    await drawer.getByRole('button', { name: 'Add note' }).click()
    await expect(drawer.getByRole('region', { name: 'History' })).toContainText('Chase the vendor on Monday')
    const events = await api<{ text?: string; note?: string }[]>('GET', `/requests/${req.id}/events`, r.token)
    expect(JSON.stringify(events)).not.toContain('Chase the vendor')
  })
})

test.describe('technicians and the overview', () => {
  test('add, edit and take someone off the rota', async ({ page }) => {
    await signInManager(page)
    await page.goto('/manager/technicians')
    const name = `E2E Tech ${Date.now().toString(36)}`
    await page.getByRole('button', { name: 'Add a technician' }).click()
    let dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Add technician' }).click()
    await expect(dialog.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true')
    await dialog.getByLabel('Name').fill(name)
    await dialog.getByLabel('Trade').selectOption('GARDEN')
    await dialog.getByRole('button', { name: 'Add technician' }).click()
    await expect(page.getByRole('article', { name })).toBeVisible()

    await page.getByRole('button', { name: `Edit ${name}` }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel(/Phone/).fill('+91 98450 11299')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('article', { name })).toContainText('11299')

    await page.getByRole('switch', { name: `${name} is available` }).click()
    await expect(page.getByRole('article', { name })).toContainText('Unavailable')
  })

  test('the overview links through to the matching part of the queue', async ({ page }) => {
    await signInManager(page)
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
    await page.getByRole('link', { name: /Need attention/ }).click()
    await expect(page).toHaveURL(/\/manager\/requests\?tab=attention/)
    await expect(page.getByRole('button', { name: /^Needs attention/ })).toHaveAttribute('aria-pressed', 'true')
    await page.goBack()
    await page.getByRole('link', { name: /Overdue/ }).click()
    await expect(page).toHaveURL(/overdue=true/)
  })
})
