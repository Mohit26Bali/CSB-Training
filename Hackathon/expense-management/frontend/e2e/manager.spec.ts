import { expect, test, type Page } from '@playwright/test'
import { api, managerToken, newClaim, newEmployee, PDF, signIn, signInManager } from './helpers'

async function find(page: Page, tab: string, term: string) {
  await page.goto('/manager/review')
  await page.getByRole('button', { name: tab, exact: true }).click()
  await page.getByLabel('Search', { exact: true }).fill(term)
}

test('approve a claim, pay it with a reference, and it shows as paid', async ({ page }) => {
  const person = await newEmployee('Payee')
  const c = await newClaim(person.token, 800)
  await signInManager(page)
  await find(page, 'Pending', person.fullname)
  await page.getByRole('button', { name: `Approve: ${person.fullname}, ${c.description}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click()
  await find(page, 'To pay', person.fullname)
  await page.getByLabel(new RegExp(`Include in the payment: ${person.fullname}`)).check()
  await page.getByRole('button', { name: 'Mark as paid' }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Mark as paid' }).click()
  await expect(d.getByText('Give the payment reference')).toBeVisible()
  await d.getByLabel('Payment reference').fill('NEFT-E2E-1')
  await d.getByRole('button', { name: 'Mark as paid' }).click()
  await find(page, 'Paid', person.fullname)
  await expect(page.getByRole('article', { name: new RegExp(c.description) })).toContainText('NEFT-E2E-1')
})

test('reject with a reason, and a claim without its receipt cannot be approved', async ({ page }) => {
  const person = await newEmployee('Rejectee')
  const c = await newClaim(person.token, 900, false)
  await signInManager(page)
  await find(page, 'Pending', person.fullname)
  const card = page.getByRole('article', { name: new RegExp(c.description) })
  await expect(card).toContainText('No receipt yet')
  await expect(card.getByRole('button', { name: /^Approve:/ })).toBeDisabled()
  await card.getByRole('button', { name: /^Reject:/ }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Reject' }).click()
  await expect(d.getByText(/reason is required/i)).toBeVisible()
  await d.getByLabel('Reason').fill('Receipt missing')
  await d.getByRole('button', { name: 'Reject' }).click()
  await find(page, 'Rejected', person.fullname)
  await expect(page.getByRole('article', { name: new RegExp(c.description) })).toContainText('Receipt missing')
})

test('a large claim needs a second, different manager', async ({ page }) => {
  const person = await newEmployee('Big')
  const c = await newClaim(person.token, 60000)
  await signInManager(page)
  await find(page, 'Pending', person.fullname)
  await page.getByRole('button', { name: `Approve: ${person.fullname}, ${c.description}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click()
  await find(page, 'Second approval', person.fullname)
  const card = page.getByRole('article', { name: new RegExp(c.description) })
  await expect(card).toContainText('You gave the first approval')
  await expect(card.getByRole('button', { name: /^Approve:/ })).toHaveCount(0)
})

test('a manager claims too, and cannot decide their own', async ({ page }) => {
  await signInManager(page)
  await page.goto('/expenses')
  await page.getByRole('button', { name: 'New claim' }).click()
  const d = page.getByRole('dialog')
  const what = `Manager parking ${Date.now()}`
  await d.getByLabel('Category').selectOption('TRAVEL')
  await d.getByLabel('Amount in rupees').fill('45')
  await d.getByLabel('What was it for?').fill(what)
  await d.getByRole('button', { name: 'Submit claim' }).click()
  const again = d.getByLabel('Submit it anyway')
  await Promise.race([again.waitFor(), page.getByRole('dialog').waitFor({ state: 'detached' })])
  if (await again.count()) {
    await again.check()
    await d.getByRole('button', { name: 'Submit claim' }).click()
  }
  await find(page, 'Pending', what)
  await expect(page.getByRole('article', { name: new RegExp(what) })).toContainText('Your own claim')
})

test('the overview links through, and the export downloads a CSV', async ({ page }) => {
  await signInManager(page)
  await page.getByRole('link', { name: /^To pay/ }).click()
  await expect(page).toHaveURL(/status=APPROVED/)
  await page.goto('/manager')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download CSV' }).click()
  expect((await download).suggestedFilename()).toMatch(/^expenses-.*\.csv$/)
  expect(await api('GET', '/manager/dashboard', await managerToken())).toBeTruthy()
  expect(PDF.name).toBe('bill.pdf')
})
