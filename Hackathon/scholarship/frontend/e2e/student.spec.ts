import { expect, test, type Page } from '@playwright/test'
import { adminToken, api, apply, newProgram, newStudent, signIn } from './helpers'

async function row(page: Page, name: string) {
  await page.goto('/programs')
  return page.getByRole('listitem').filter({ hasText: name })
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

  test('registration shows the field errors, then a new student lands on the scholarships', async ({ page }) => {
    await page.goto('/register')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText('Full name is required')).toBeVisible()
    const tag = Date.now().toString(36)
    await page.getByLabel('Full name').fill(`New Student ${tag}`)
    await page.getByLabel('Username').fill(`new.${tag}`)
    await page.getByLabel('Password').fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/programs$/)
  })

  test('the demo sign-in buttons exist in a development build and fill the form', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Fill in the administrator' }).click()
    await expect(page.getByLabel('Username')).toHaveValue('scholarship')
  })
})

test.describe('scholarships', () => {
  test('show the amount, the deadline, the criteria and the awards in words', async ({ page }) => {
    const p = await newProgram({ awards: 3, minGpa: 7.5, ceiling: 400000 })
    const s = await newStudent()
    await signIn(page, s.username, s.password, /\/programs$/)
    const r = await row(page, p.name)
    await expect(r).toContainText('CGPA of at least 7.50')
    await expect(r).toContainText('4,00,000')
    await expect(r).toContainText('30 days left')
    await expect(r).toContainText('3 awards')
    await expect(r.getByRole('button', { name: `Apply for ${p.name}` })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Open for applications' })).toBeVisible()
  })

  test('applying shows a live score, is confirmed, and then shows the state on the card', async ({ page }) => {
    const p = await newProgram({ minGpa: 8, ceiling: 1000000 })
    const s = await newStudent()
    await signIn(page, s.username, s.password, /\/programs$/)
    const r = await row(page, p.name)
    await r.getByRole('button', { name: `Apply for ${p.name}` }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Enter your CGPA and family income to preview your score.')).toBeVisible()
    await dialog.getByRole('button', { name: 'Submit application' }).click()
    await expect(dialog.getByText('CGPA is required')).toBeVisible()
    await dialog.getByLabel('CGPA (out of 10)').fill('9')
    await dialog.getByLabel('Annual family income (₹)').fill('100000')
    await expect(dialog.getByText('Score 90')).toBeVisible()
    await expect(dialog.getByText('Meets the criteria')).toBeVisible()
    await dialog.getByLabel('Annual family income (₹)').fill('1200000')
    await expect(dialog.getByText(/Does not meet the criteria/)).toBeVisible()
    await dialog.getByLabel('Annual family income (₹)').fill('100000')
    await dialog.getByLabel('Course of study').fill('B.Tech Computer Science')
    await dialog.getByLabel('Year').selectOption('3')
    await dialog.getByLabel('Why are you applying?').fill('To fund my final project.')
    await dialog.getByRole('button', { name: 'Submit application' }).click()
    await expect(page.getByRole('status').filter({ hasText: `Application sent for ${p.name}` })).toBeVisible()
    await expect(r).toContainText('You: waiting for a decision')
    await expect(r.getByRole('link', { name: `See my application for ${p.name}` })).toBeVisible()
  })

  test('a hidden scholarship is not listed at all', async ({ page }) => {
    const p = await newProgram()
    await api('PUT', `/admin/programs/${p.id}`, await adminToken(), { name: p.name, amount: 40000, deadline: new Date().toISOString().slice(0, 10), minGpa: 7, maxFamilyIncome: 600000, active: false })
    const s = await newStudent()
    await signIn(page, s.username, s.password, /\/programs$/)
    await page.goto('/programs')
    await expect(page.getByText(p.name)).toHaveCount(0)
  })
})

test.describe('my applications', () => {
  test('show the decision and the reason, and what was awarded', async ({ page }) => {
    const p = await newProgram({ amount: 25000 })
    const s = await newStudent()
    const a = await apply(s.token, p.id, 9, 100000)
    await api('PUT', `/admin/applications/${a.id}/approve`, await adminToken(), { reason: 'Excellent results' })
    await signIn(page, s.username, s.password, /\/programs$/)
    await page.getByRole('link', { name: 'My applications' }).click()
    const r = page.getByRole('listitem').filter({ hasText: p.name })
    await expect(r).toContainText('Approved')
    await expect(r).toContainText('Awarded ₹25,000')
    await expect(r).toContainText('Reason: Excellent results')
    await expect(r.getByRole('button')).toHaveCount(0)
  })

  test('a rejection shows the reason', async ({ page }) => {
    const p = await newProgram()
    const s = await newStudent()
    const a = await apply(s.token, p.id)
    await api('PUT', `/admin/applications/${a.id}/reject`, await adminToken(), { reason: 'Income documents missing' })
    await signIn(page, s.username, s.password, /\/programs$/)
    await page.getByRole('link', { name: 'My applications' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: p.name })).toContainText('Reason: Income documents missing')
  })

  test('a waiting application is withdrawn with a reason, and applying again is offered', async ({ page }) => {
    const p = await newProgram()
    const s = await newStudent()
    await apply(s.token, p.id, 9, 100000)
    await signIn(page, s.username, s.password, /\/programs$/)
    await page.getByRole('link', { name: 'My applications' }).click()
    const r = page.getByRole('listitem').filter({ hasText: p.name })
    await r.getByRole('button', { name: `Withdraw ${p.name}` }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Why? (optional)').fill('I typed the wrong income')
    await dialog.getByRole('button', { name: 'Withdraw', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Your application is withdrawn' })).toBeVisible()
    await expect(r).toContainText('Withdrawn')
    await expect(r).toContainText('I typed the wrong income')

    await r.getByRole('link', { name: 'apply again' }).click()
    await expect(page).toHaveURL(/\/programs$/)
    const card = page.getByRole('listitem').filter({ hasText: p.name })
    await card.getByRole('button', { name: `Apply again for ${p.name}` }).click()
    const form = page.getByRole('dialog')
    await form.getByLabel('CGPA (out of 10)').fill('9.2')
    await form.getByLabel('Annual family income (₹)').fill('90000')
    await form.getByLabel('Course of study').fill('B.Tech CS')
    await form.getByLabel('Year').selectOption('2')
    await form.getByLabel('Why are you applying?').fill('Corrected figures.')
    await form.getByRole('button', { name: 'Submit application' }).click()
    await expect(page.getByRole('status').filter({ hasText: `Application sent for ${p.name}` })).toBeVisible()
    await page.getByRole('link', { name: 'My applications' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: p.name })).toContainText('Waiting for a decision')
  })

  test('a student with no applications is pointed at the scholarships', async ({ page }) => {
    const s = await newStudent()
    await signIn(page, s.username, s.password, /\/programs$/)
    await page.getByRole('link', { name: 'My applications' }).click()
    await expect(page.getByText('You have not applied yet')).toBeVisible()
    await expect(page.getByRole('link', { name: 'See the scholarships' })).toBeVisible()
  })

  test('cannot open the admin pages', async ({ page }) => {
    const s = await newStudent()
    await signIn(page, s.username, s.password, /\/programs$/)
    await page.goto('/admin')
    await expect(page).not.toHaveURL(/\/admin$/)
  })
})
