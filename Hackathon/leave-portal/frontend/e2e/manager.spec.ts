import { expect, test } from '@playwright/test'
import { api, marchDay, newEmployee, nextYear, requestByApi, signInManager, tokenFor } from './helpers'

test('a pending request shows the days left and who else is away, and can be approved', async ({ page }) => {
  const manager = await tokenFor('manager', 'manager123')
  const away = await newEmployee()
  const asking = await newEmployee()
  const first = await requestByApi(away.token, marchDay(2))
  await api('PUT', `/manager/leave/${first.id}/approve`, manager, {})
  await requestByApi(asking.token, marchDay(2), marchDay(2, 2))

  await signInManager(page)
  await page.getByLabel('Search').fill(asking.fullname)
  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: new RegExp(asking.fullname) }) })
  await expect(row.getByText('18 days of annual leave left, 15 after this.')).toBeVisible()
  await expect(row.getByText(new RegExp(`Also away then: .*${away.fullname}`))).toBeVisible()
  await row.getByRole('button', { name: /^Approve / }).click()
  await expect(page.getByText(`Approved 3 days for ${asking.fullname}`)).toBeVisible()
  const mine = await api<{ status: string }[]>('GET', '/leave/my', asking.token)
  expect(mine[0].status).toBe('APPROVED')
})

test('several requests can be approved at once', async ({ page }) => {
  const tag = `bulk-${Date.now().toString(36)}`
  for (let i = 0; i < 3; i++) {
    const e = await newEmployee()
    await requestByApi(e.token, marchDay(3, i), marchDay(3, i), tag)
  }
  await signInManager(page)
  await page.getByLabel('Search').fill(tag)
  await expect(page.getByRole('checkbox')).toHaveCount(3)
  await page.getByRole('button', { name: 'Select all 3' }).click()
  await page.getByRole('button', { name: 'Approve selected (3)' }).click()
  await expect(page.getByText('3 requests approved')).toBeVisible()
  await expect(page.getByText('No requests match your filters')).toBeVisible()
})

test('a rejection note reaches the employee', async ({ page }) => {
  const e = await newEmployee()
  await requestByApi(e.token, marchDay(4))
  await signInManager(page)
  await page.getByLabel('Search').fill(e.fullname)
  await page.getByRole('button', { name: new RegExp(`^Reject ${e.fullname},`) }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Message to the employee (optional)').fill('Release week, please move it')
  await dialog.getByRole('button', { name: 'Reject request' }).click()
  await expect(dialog).toHaveCount(0)
  const mine = await api<{ status: string; decisionNote: string; decidedByName: string }[]>('GET', '/leave/my', e.token)
  expect(mine[0]).toMatchObject({ status: 'REJECTED', decisionNote: 'Release week, please move it' })
  expect(mine[0].decidedByName).toBeTruthy()
})

test('managers cannot decide their own request, and the menu counts what waits for them', async ({ page }) => {
  const neha = await tokenFor('neha.kapoor', 'manager123')
  const own = await requestByApi(neha, marchDay(5), marchDay(5), `own-${Date.now().toString(36)}`)
  await signInManager(page, 'neha.kapoor')
  await page.getByLabel('Search').fill('neha.kapoor')
  await expect(page.getByText('Your own request: another manager must decide it.').first()).toBeVisible()
  const { pending } = await api<{ pending: number }>('GET', '/manager/leave/summary', neha)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: new RegExp(`^Review requests ?, ${pending} waiting$`) })).toBeVisible()
  await api('DELETE', `/leave/${own.id}`, neha)
})

test('approved leave appears on the team calendar, as a grid on a laptop and as a list on a phone', async ({ page }) => {
  const manager = await tokenFor('manager', 'manager123')
  const e = await newEmployee()
  const r = await requestByApi(e.token, marchDay(1))
  await api('PUT', `/manager/leave/${r.id}/approve`, manager, {})
  await signInManager(page)
  await page.goto('/manager/calendar')
  const now = new Date()
  const months = (nextYear - now.getFullYear()) * 12 + 2 - now.getMonth()
  for (let i = 0; i < months; i++) await page.getByRole('button', { name: 'Next month' }).click()
  await expect(page.getByRole('region', { name: 'Approved leave this month' }).getByText(e.fullname)).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByText(e.fullname).filter({ visible: true })).toHaveCount(1)
})
