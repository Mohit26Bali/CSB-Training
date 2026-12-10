import { expect, test, type Page } from '@playwright/test'
import { agentToken, api, move, newComplaint, newCustomer, signInAgent } from './helpers'

async function find(page: Page, number: string) {
  await page.goto('/agent/queue?tab=all')
  await page.getByLabel('Search', { exact: true }).fill(number)
  await expect(page.getByRole('link', { name: new RegExp(`^Open ${number},`) })).toBeVisible()
}

test('start from the queue, ask a question, resolve, and closing early needs a reason', async ({ page }) => {
  const person = await newCustomer()
  const c = await newComplaint(person.token)
  await signInAgent(page)
  await find(page, c.number)
  await page.getByRole('button', { name: `Start work on ${c.number}` }).click()
  await expect(page.getByRole('button', { name: `Start work on ${c.number}` })).toHaveCount(0)
  await page.getByRole('link', { name: new RegExp(`^Open ${c.number},`) }).click()

  const actions = page.getByRole('group', { name: 'Actions' })
  await actions.getByRole('button', { name: 'Ask the customer' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send the question' }).click()
  await expect(page.getByRole('dialog').getByText('Tell the customer what you need from them')).toBeVisible()
  await page.getByRole('dialog').getByLabel('What do you need from them?').fill('Order number?')
  await page.getByRole('dialog').getByRole('button', { name: 'Send the question' }).click()
  await expect(page.getByText(/Clock paused/)).toBeVisible()

  await actions.getByRole('button', { name: 'Resolve' }).click()
  await page.getByRole('dialog').getByLabel('What was done').fill('Refunded')
  await page.getByRole('dialog').getByRole('button', { name: 'Mark resolved' }).click()
  await expect(page.getByRole('region', { name: 'Resolution' })).toContainText('Refunded')

  await actions.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close it' }).click()
  await expect(page.getByRole('dialog').getByText(/Give a reason to close it now/)).toBeVisible()
  await page.getByRole('dialog').getByLabel('Reason for closing').fill('Confirmed by phone')
  await page.getByRole('dialog').getByRole('button', { name: 'Close it' }).click()
  await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible()
})

test('resolving a colleague’s complaint asks for a tick', async ({ page }) => {
  const person = await newCustomer()
  const c = await newComplaint(person.token)
  await move(c.id, 'IN_PROGRESS', '', 'zoya.khan')
  await signInAgent(page)
  await page.goto(`/complaints/${c.id}`)
  await page.getByRole('group', { name: 'Actions' }).getByRole('button', { name: 'Resolve' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('What was done').fill('Sorted')
  await expect(d.getByRole('button', { name: 'Mark resolved' })).toBeDisabled()
  await d.getByLabel('Resolve it anyway').check()
  await d.getByRole('button', { name: 'Mark resolved' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('correct the priority, write a private note and reassign', async ({ page }) => {
  const person = await newCustomer()
  const c = await newComplaint(person.token, { priority: 'URGENT' })
  await signInAgent(page)
  await page.goto(`/complaints/${c.id}`)
  await page.getByLabel('Priority').selectOption('LOW')
  await expect(page.getByRole('region', { name: 'History' })).toContainText('urgent → low')
  await page.getByLabel('Reply to the customer').fill('Check with the carrier')
  await page.getByLabel('Internal: the customer will not see it').check()
  await page.getByRole('button', { name: 'Save the note' }).click()
  await expect(page.getByRole('region', { name: 'History' })).toContainText('Internal note')
  await page.getByLabel('Category').selectOption('BILLING')
  await expect(page.getByRole('region', { name: 'History' })).toContainText('delivery → billing')
  await page.getByLabel('Assigned to').selectOption('zoya.khan')
  await expect(page.getByText('Looked after by Zoya Khan.')).toBeVisible()
  const seen = await api('GET', `/complaints/${c.id}`, person.token)
  expect(JSON.stringify(seen)).not.toContain('carrier')
})

test('the statistics link through, overdue can be filtered and the queue is paged', async ({ page }) => {
  await signInAgent(page)
  await page.getByRole('link', { name: /^Overdue/ }).click()
  await expect(page).toHaveURL(/overdue=true/)
  await expect(page.getByText(/^Overdue:/).first()).toBeVisible()
  await page.goto('/agent/queue?tab=all')
  await expect(page.getByRole('button', { name: /^Everything\s*\(\d+\)/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Next page' })).toBeEnabled()
  expect(await agentToken()).toBeTruthy()
})
