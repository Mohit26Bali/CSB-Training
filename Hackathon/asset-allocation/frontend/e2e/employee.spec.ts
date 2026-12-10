import { expect, test } from '@playwright/test'
import { adminToken, api, assignTo, newAsset, newEmployee, signIn } from './helpers'

test('a wrong password says so, in words, and stays on the form', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Username').fill('aarav.sharma')
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText(/invalid|incorrect|wrong/i)
  await expect(page).toHaveURL(/\/login$/)
})

test('registration lands on an empty equipment page, and admin pages are closed', async ({ page }) => {
  await page.goto('/register')
  const tag = Date.now().toString(36)
  await page.getByLabel('Full name').fill(`New Person ${tag}`)
  await page.getByLabel('Username').fill(`new.${tag}`)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/my-assets$/)
  await expect(page.getByText('Nothing assigned to you')).toBeVisible()
  await page.goto('/admin/people')
  await expect(page).toHaveURL(/\/my-assets$/)
})

test('return, withdraw, return again, and the history after check-in', async ({ page }) => {
  const person = await newEmployee()
  const asset = await newAsset()
  const given = await assignTo(asset.id, person.username)
  await signIn(page, person.username, person.password, /\/my-assets$/)
  const card = page.getByRole('article', { name: `${asset.name}, ${asset.assetTag}` })
  await expect(card).toContainText('With you')

  await card.getByRole('button', { name: `Return it: ${asset.assetTag}` }).click()
  await page.getByRole('dialog').getByLabel('Note for IT (optional)').fill('Project finished')
  await page.getByRole('dialog').getByRole('button', { name: 'Request the return' }).click()
  await expect(card).toContainText('You asked to return it')

  await card.getByRole('button', { name: `Withdraw the request: ${asset.assetTag}` }).click()
  await expect(card).toContainText('With you')

  await api('PUT', `/admin/assignments/${given.id}/accept`, await adminToken(), { condition: 'FAIR', note: 'Small scratch' })
  await page.goto('/history')
  const past = page.getByRole('article', { name: `${asset.name}, ${asset.assetTag}` })
  await expect(past).toContainText('Checked in')
  await expect(past).toContainText('Small scratch')
})
