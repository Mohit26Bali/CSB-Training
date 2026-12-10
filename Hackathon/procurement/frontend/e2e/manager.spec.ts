import { expect, test, type Page } from '@playwright/test'
import { api, newEmployee, newRequest, signInManager } from './helpers'

async function find(page: Page, number: string) {
  await page.goto('/manager/review?status=all')
  await page.getByLabel('Search', { exact: true }).fill(number)
  await expect(page.getByRole('link', { name: new RegExp(`^Open ${number},`) })).toBeVisible()
}

test('approve, order with the price paid and deliver from the list', async ({ page }) => {
  const person = await newEmployee()
  const r = await newRequest(person.token)
  await signInManager(page)
  await find(page, r.number)
  await page.getByRole('button', { name: `Approve ${r.number}` }).click()
  await page.getByRole('button', { name: `Mark ordered ${r.number}` }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Price paid').fill('900000')
  await d.getByRole('button', { name: 'Mark ordered' }).click()
  await expect(d).toContainText('would exceed')
  await d.getByLabel('Price paid').fill('80')
  await d.getByLabel('Order reference (optional)').fill('PO-5')
  await d.getByRole('button', { name: 'Mark ordered' }).click()
  await page.getByRole('button', { name: `Mark delivered ${r.number}` }).click()
  await expect(page.getByRole('group', { name: `Actions for ${r.number}` })).toHaveCount(0)
  const seen = await api('GET', `/requests/${r.id}`, person.token)
  expect(seen.request.actualTotal).toBe(80)
})

test('reject needs a reason, and an approved request can be cancelled', async ({ page }) => {
  const person = await newEmployee()
  const no = await newRequest(person.token)
  const yes = await newRequest(person.token)
  await signInManager(page)
  await page.goto(`/manager/requests/${no.id}`)
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Reject it' }).click()
  await expect(d.getByText(/reason is required/i)).toBeVisible()
  await d.getByLabel('Why is it rejected?').fill('Use the one in stock')
  await d.getByRole('button', { name: 'Reject it' }).click()
  await expect(page.getByRole('region', { name: 'Reason' })).toContainText('Use the one in stock')

  await page.goto(`/manager/requests/${yes.id}`)
  await page.getByRole('button', { name: 'Approve' }).click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await d.getByLabel('Why is it cancelled?').fill('Vendor cannot supply')
  await d.getByRole('button', { name: 'Cancel the request' }).click()
  await expect(page.getByRole('region', { name: 'History' })).toContainText('Vendor cannot supply')
})

test('the dashboard links into the list, which is paged and counted', async ({ page }) => {
  await signInManager(page)
  await page.getByRole('link', { name: /^Waiting for a decision/ }).click()
  await expect(page).toHaveURL(/status=PENDING/)
  await expect(page.getByRole('button', { name: /^Pending \(\d+\)/ })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/manager/review?status=all')
  await expect(page.getByRole('button', { name: 'Next page' })).toBeEnabled()
})
