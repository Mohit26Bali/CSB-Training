import { expect, test, type Page } from '@playwright/test'
import { ask, enrol, newCourse, newEmployee, signInAdmin } from './helpers'

async function findCourse(page: Page, title: string) {
  await page.goto('/admin/courses')
  await page.getByLabel('Search courses').fill(title)
  await expect(page.getByRole('article', { name: title })).toBeVisible()
}

async function findRequest(page: Page, tab: string, name: string) {
  await page.goto('/admin/requests')
  await page.getByRole('button', { name: tab, exact: true }).click()
  await page.getByLabel('Search', { exact: true }).fill(name)
}

test('create a course with dates, with field errors first', async ({ page }) => {
  await signInAdmin(page)
  await page.goto('/admin/courses')
  await page.getByRole('button', { name: 'New course' }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Create course' }).click()
  await expect(d.getByText('Title is required')).toBeVisible()
  const title = `Interface course ${Date.now().toString(36)}`
  await d.getByLabel('Title').fill(title)
  await d.getByLabel('Category').fill('Testing')
  await d.getByLabel('Start date (optional)').fill('2030-03-01')
  await d.getByLabel('Last day to ask (optional)').fill('2030-04-01')
  await d.getByRole('button', { name: 'Create course' }).click()
  await expect(d.getByText('The deadline cannot be after the start date')).toBeVisible()
  await d.getByLabel('Last day to ask (optional)').fill('2030-02-01')
  await d.getByRole('button', { name: 'Create course' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await findCourse(page, title)
  await expect(page.getByRole('article', { name: title })).toContainText('Starts 1 Mar 2030')
})

test('approve, then reject with a reason, from the request queue', async ({ page }) => {
  const one = await newEmployee('Approvee')
  const two = await newEmployee('Rejectee')
  const course = await newCourse()
  await ask(one.token, course.id)
  await ask(two.token, course.id)
  await signInAdmin(page)
  await findRequest(page, 'Pending', one.fullname)
  await page.getByRole('button', { name: `Approve: ${one.fullname}, ${course.title}` }).click()
  await expect(page.getByText('Nothing here')).toBeVisible()

  await findRequest(page, 'Pending', two.fullname)
  await page.getByRole('button', { name: `Reject: ${two.fullname}, ${course.title}` }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Reject the request' }).click()
  await expect(d.getByText('Give a reason')).toBeVisible()
  await d.getByLabel('Reason').fill('Not this quarter')
  await d.getByRole('button', { name: 'Reject the request' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await findRequest(page, 'Rejected', two.fullname)
  await expect(page.getByRole('article', { name: `${two.fullname}, ${course.title}` })).toContainText('Not this quarter')
})

test('the roster: enroll directly, mark attendance, remove with a reason', async ({ page }) => {
  const person = await newEmployee('Direct')
  const course = await newCourse()
  await signInAdmin(page)
  await findCourse(page, course.title)
  await page.getByRole('button', { name: `Roster: ${course.title}` }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel(/Enroll someone directly/).fill('nobody.here')
  await d.getByRole('button', { name: 'Give a seat' }).click()
  await expect(d.getByText('There is no employee called nobody.here')).toBeVisible()
  await d.getByLabel(/Enroll someone directly/).fill(person.username)
  await d.getByRole('button', { name: 'Give a seat' }).click()
  await expect(d).toContainText('Approved')
  await d.getByRole('button', { name: `Completed: ${person.fullname}, ${course.title}` }).click()
  await expect(d).toContainText('Completed')
  await d.getByRole('button', { name: `Absent: ${person.fullname}, ${course.title}` }).click()
  await expect(d).toContainText('Absent')

  const second = await newEmployee('Removed')
  await enrol(course.id, second.username)
  await page.reload()
  await findCourse(page, course.title)
  await page.getByRole('button', { name: `Roster: ${course.title}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: `Remove: ${second.fullname}, ${course.title}` }).click()
  await page.getByRole('dialog').getByLabel('Reason').fill('Moved teams')
  await page.getByRole('dialog').getByRole('button', { name: 'Remove from the course' }).click()
  await expect(page.getByRole('dialog')).not.toContainText(second.fullname)
})

test('closing a course cancels the waiting requests', async ({ page }) => {
  const person = await newEmployee()
  const course = await newCourse()
  await ask(person.token, course.id)
  await signInAdmin(page)
  await findCourse(page, course.title)
  await page.getByRole('button', { name: `Delete: ${course.title}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('article', { name: course.title })).toContainText('(closed)')
  await findRequest(page, 'Cancelled', person.fullname)
  await expect(page.getByRole('article', { name: `${person.fullname}, ${course.title}` })).toContainText('The course was closed')
})

test('the overview links through to the matching list', async ({ page }) => {
  await signInAdmin(page)
  await page.getByRole('link', { name: /^On a waiting list/ }).click()
  await expect(page).toHaveURL(/status=WAITLISTED/)
  await expect(page.getByRole('button', { name: 'Waiting list', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
