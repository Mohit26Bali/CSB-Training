import { expect, test, type Page } from '@playwright/test'
import { newEmployee, newVisit, phone, signInGuard, unique } from './helpers'

async function find(page: Page, name: string) {
  await page.getByLabel('Search', { exact: true }).fill(name)
  await expect(page.getByRole('list', { name: 'Visitors' }).getByRole('listitem')).toHaveCount(1)
}

test('check in with identification, undo, check in again and out', async ({ page }) => {
  const person = await newEmployee()
  const v = await newVisit(person.token)
  await signInGuard(page)
  await find(page, v.name)
  await page.getByRole('button', { name: `Check in ${v.name}` }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('ID seen (optional)').selectOption('PASSPORT')
  await d.getByRole('button', { name: 'Let them in' }).click()
  await expect(d.getByText('Enter the last 4 characters of the ID')).toBeVisible()
  await d.getByLabel('Last 4 characters').fill('q12x')
  await d.getByRole('button', { name: 'Let them in' }).click()
  await expect(d).toHaveCount(0)

  await page.getByRole('link', { name: `Open ${v.name}, ${v.passCode}` }).click()
  await expect(page.getByRole('region', { name: 'Details' })).toContainText('Passport ending Q12X')
  await page.getByRole('button', { name: 'Undo check-in' }).click()
  await d.getByRole('button', { name: 'Undo it' }).click()
  const actions = page.getByRole('group', { name: 'Actions' })
  await actions.getByRole('button', { name: 'Check in' }).click()
  await d.getByRole('button', { name: 'Let them in' }).click()
  await actions.getByRole('button', { name: 'Check out' }).click()
  await expect(page.getByRole('region', { name: 'History' })).toContainText('Checked out')
})

test('refusing needs a reason; the pass lookup finds the visit', async ({ page }) => {
  const person = await newEmployee()
  const v = await newVisit(person.token)
  await signInGuard(page)
  await page.getByLabel('Pass code').fill('VP-000000')
  await page.getByRole('button', { name: 'Find visitor' }).click()
  await expect(page.getByText(/No visitor has the pass/)).toBeVisible()
  await page.getByLabel('Pass code').fill(v.passCode.toLowerCase())
  await page.getByRole('button', { name: 'Find visitor' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(v.name)
  await page.getByRole('button', { name: 'Refuse' }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Refuse entry' }).click()
  await expect(d.getByText('Say why entry is refused')).toBeVisible()
  await d.getByLabel('Why?').fill('No identification')
  await d.getByRole('button', { name: 'Refuse entry' }).click()
  await expect(page.getByRole('region', { name: 'History' })).toContainText('No identification')
})

test('register a walk-in for a host', async ({ page }) => {
  const person = await newEmployee()
  const name = `Walker ${unique()}`
  await signInGuard(page)
  await page.getByRole('button', { name: 'Walk-in visitor' }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Register and let in' }).click()
  await expect(d.getByText('Choose who they are here to see')).toBeVisible()
  await d.getByLabel('Visitor’s name').fill(name)
  await d.getByLabel('Phone').fill(phone())
  await d.getByLabel('Purpose of the visit').fill('Delivery')
  await d.getByLabel('Find the host').fill(person.fullname)
  await expect(d.getByLabel('Here to see').getByRole('option', { name: person.fullname })).toBeAttached()
  await d.getByLabel('Here to see').selectOption(person.username)
  await d.getByRole('button', { name: 'Register and let in' }).click()
  await expect(d).toHaveCount(0)
  await find(page, name)
  await expect(page.getByRole('article', { name: new RegExp(`^${name},`) })).toContainText('Walk-in')
})

test('the report loads and the long list is paged', async ({ page }) => {
  await signInGuard(page)
  await page.getByLabel('Search', { exact: true }).fill('a')
  await expect(page.getByRole('button', { name: 'Next page' })).toBeEnabled()
  await page.goto('/gate/reports')
  await expect(page.getByRole('heading', { name: 'The last 7 days' })).toBeVisible()
})
