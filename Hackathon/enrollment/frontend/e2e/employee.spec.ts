import { expect, test, type Page } from '@playwright/test'
import { api, adminToken, ask, enrol, newCourse, newEmployee, signIn } from './helpers'

async function card(page: Page, title: string) {
  await page.goto('/courses')
  await page.getByLabel('Search courses').fill(title)
  return page.getByRole('article', { name: title })
}

test('a wrong password says so, in words, and stays on the form', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Username').fill('employee1')
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText(/invalid|incorrect|wrong/i)
})

test('ask for a seat, see it as pending, withdraw it and ask again', async ({ page }) => {
  const person = await newEmployee()
  const course = await newCourse()
  await signIn(page, person.username, person.password, /\/courses$/)
  const c = await card(page, course.title)
  await c.getByRole('button', { name: `Ask for a seat: ${course.title}` }).click()
  await expect(c).toContainText('Pending')

  await page.goto('/my-enrollments')
  await page.getByRole('button', { name: `Withdraw: ${course.title}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw' }).click()
  const mine = page.getByRole('article', { name: course.title })
  await expect(mine).toContainText('Cancelled')
  await page.getByRole('button', { name: `History: ${course.title}` }).click()
  await expect(page.getByRole('dialog')).toContainText('Withdrawn')
  await page.keyboard.press('Escape')

  const again = await card(page, course.title)
  await again.getByRole('button', { name: `Ask again: ${course.title}` }).click()
  await expect(again).toContainText('Pending')
})

test('a full course puts you in line, and a freed seat moves you up', async ({ page }) => {
  const holder = await newEmployee('Holder')
  const person = await newEmployee('Queuer')
  const course = await newCourse({ seats: 1 })
  const seat = await enrol(course.id, holder.username)
  await signIn(page, person.username, person.password, /\/courses$/)
  const c = await card(page, course.title)
  await expect(c).toContainText('Full')
  await c.getByRole('button', { name: `Join the waiting list: ${course.title}` }).click()
  await expect(c).toContainText('Waiting list, 1')
  await page.goto('/my-enrollments')
  await expect(page.getByRole('article', { name: course.title })).toContainText('You are number 1 in line')

  await api('DELETE', `/enrollments/${seat.id}`, holder.token)
  await page.reload()
  await expect(page.getByRole('article', { name: course.title })).toContainText('Pending')
})

test('a rejection shows its reason, and admin pages are closed to employees', async ({ page }) => {
  const person = await newEmployee()
  const course = await newCourse()
  const asked = await ask(person.token, course.id)
  await api('PUT', `/admin/enrollments/${asked.id}/reject`, await adminToken(), { reason: 'The team is travelling' })
  await signIn(page, person.username, person.password, /\/courses$/)
  await page.goto('/my-enrollments')
  await expect(page.getByRole('article', { name: course.title })).toContainText('Reason: The team is travelling')
  await page.goto('/admin/requests')
  await expect(page).toHaveURL(/\/courses$/)
})
