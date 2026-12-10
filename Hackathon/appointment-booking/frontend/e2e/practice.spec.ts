import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { api, bookByApi, dayFromToday, newCustomer, openTimes, signIn, signInProvider, tokenFor } from './helpers'

const signInAdmin = (page: Page) => signIn(page, 'admin', 'admin123', /\/admin$/)
let unique = 0
const tag = () => `${Date.now().toString(36)}${++unique}`

async function accessible(page: Page, label: string) {
  await page.waitForTimeout(300)
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' '))}`), label).toEqual([])
}

/** Buttons and fields at least 44 px, no sideways scrolling. */
async function usable(page: Page, label: string) {
  await expect(page.getByText('Loading')).toHaveCount(0)
  const problems = await page.evaluate(() => {
    const small = [...document.querySelectorAll<HTMLElement>('button, a.btn, input:not([type=checkbox]):not([type=hidden]), select, textarea')]
      .filter((e) => {
        const b = e.getBoundingClientRect()
        return b.width > 0 && b.height > 0 && !e.classList.contains('sr-only') && (b.height < 43.5 || b.width < 43.5)
      })
      .map((e) => (e.textContent || e.tagName).trim().slice(0, 20))
    return { small, sideways: document.documentElement.scrollWidth - window.innerWidth }
  })
  expect(problems.small, `${label}: controls under 44px`).toEqual([])
  expect(problems.sideways, `${label}: sideways scroll`).toBeLessThanOrEqual(1)
}

/** A provider of this test's own, with times on one day, so nothing else interferes. */
async function newProvider(daysAhead = 4) {
  const admin = await tokenFor('admin', 'admin123')
  const username = `doc.${tag()}`
  const name = `Dr. ${username}`
  const made = await api<{ id: number }>('POST', '/admin/providers', admin, { username, fullname: name, password: 'longpassword1', title: 'GP' })
  const token = await tokenFor(username, 'longpassword1')
  const date = dayFromToday(daysAhead)
  const slots = await api<{ id: number }[]>('POST', '/provider/slots/bulk', token, { date, fromTime: '09:00', toTime: '11:00', minutes: 30 })
  return { id: made.id, username, name, token, date, slots, admin }
}

test('a customer moves an appointment, then accepts a time the provider proposes, and reads the notices', async ({ page }) => {
  const doc = await newProvider()
  const person = await newCustomer()
  const booked = await bookByApi(person.token, doc.slots[0].id)
  await signIn(page, person.username, person.password, /\/providers$/)
  await page.goto('/appointments')
  await page.getByRole('button', { name: `Move appointment ${booked.number}` }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('New time').selectOption(String(doc.slots[1].id))
  await d.getByRole('button', { name: 'Move here' }).click()
  await expect(d).toHaveCount(0)
  await expect(page.getByText('Waiting for the provider to confirm')).toBeVisible()

  await api('PUT', `/provider/appointments/${booked.id}/reschedule`, doc.token, { slotId: doc.slots[2].id })
  await page.reload()
  await expect(page.getByText('The provider proposes this new time')).toBeVisible()
  await page.getByRole('button', { name: `Accept new time for ${booked.number}` }).click()
  await expect(page.getByText('Confirmed.')).toBeVisible()

  await page.getByRole('button', { name: /^Notices/ }).click()
  await expect(page.getByRole('dialog', { name: 'Notices' })).toContainText('proposes moving')
  await accessible(page, 'notices')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'Notices', exact: true })).toBeVisible()
})

test('a third booking with one provider is refused in words', async ({ page }) => {
  const doc = await newProvider()
  const person = await newCustomer()
  await bookByApi(person.token, doc.slots[0].id)
  await bookByApi(person.token, doc.slots[1].id)
  await signIn(page, person.username, person.password, /\/providers$/)
  await page.goto(`/providers/${doc.id}`)
  await page.getByRole('button', { name: /^Book / }).first().click()
  const d = page.getByRole('dialog')
  await expect(d).toContainText('erased 90 days')
  await d.getByRole('button', { name: 'Request this time' }).click()
  await expect(d.getByRole('alert')).toContainText('2 upcoming appointments')
})

test('weekly hours, making the times and blocking a day', async ({ page }) => {
  const doc = await newProvider()
  const person = await newCustomer()
  await bookByApi(person.token, doc.slots[0].id)
  await signIn(page, doc.username, 'longpassword1', /\/provider$/)
  await page.goto('/provider/hours')
  await page.getByRole('button', { name: 'Add a block' }).click()
  const block = page.getByRole('listitem', { name: 'Block 1' })
  await block.getByLabel('To').fill('08:00')
  await page.getByRole('button', { name: 'Save week' }).click()
  await expect(page.getByRole('alert')).toContainText('end after it starts')
  await block.getByLabel('To').fill('12:00')
  await page.getByRole('button', { name: 'Save week' }).click()
  await expect(page.getByText('Weekly hours saved')).toBeVisible()
  await page.getByRole('button', { name: 'Make the times' }).click()
  await expect(page.getByText(/times? added/)).toBeVisible()

  await page.getByLabel('Day', { exact: true }).last().fill(doc.date)
  await page.getByLabel('Reason').fill('At a conference')
  await page.getByRole('button', { name: 'Block the day' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Block and cancel' }).click()
  await expect(page.getByRole('list', { name: 'Blocked days' })).toContainText('At a conference')
  const mine = await api<{ status: string }[]>('GET', '/appointments/my', person.token)
  expect(mine[0].status).toBe('CANCELLED')
})

test('the provider records who came', async ({ page }) => {
  await signInProvider(page)
  await page.goto('/provider/appointments')
  await page.getByRole('button', { name: 'Confirmed', exact: true }).click()
  await page.getByLabel('On day').fill(dayFromToday(-1))
  // the demo data has confirmed appointments on past weekdays
  for (let back = 2; back < 8 && (await page.getByRole('button', { name: /^Attended AP-/ }).count()) === 0; back++) {
    await page.waitForTimeout(500)
    if ((await page.getByRole('button', { name: /^Attended AP-/ }).count()) === 0) await page.getByLabel('On day').fill(dayFromToday(-back))
  }
  await page.getByRole('button', { name: /^Attended AP-/ }).first().click()
  await expect(page.getByText(/AP-\d+ recorded/)).toBeVisible()
})

test('the administrator adds a provider, manages times, and disables them', async ({ page }) => {
  await signInAdmin(page)
  await page.getByRole('button', { name: 'Add a provider' }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('button', { name: 'Add provider' }).click()
  await expect(d.getByText('Full name is required')).toBeVisible()
  const id = tag()
  await d.getByLabel('Full name').fill(`Dr. Admin ${id}`)
  await d.getByLabel('Speciality').fill('Dermatologist')
  await d.getByLabel('Username').fill(`adm.${id}`)
  await d.getByLabel('First password').fill('longpassword1')
  await d.getByRole('button', { name: 'Add provider' }).click()
  await expect(d).toHaveCount(0)

  await page.getByRole('link', { name: `Times of Dr. Admin ${id}` }).click()
  await page.getByRole('button', { name: 'Add times' }).first().click()
  await d.getByLabel('Date').fill(dayFromToday(3))
  await d.getByRole('button', { name: 'Add times' }).click()
  await expect(page.getByRole('button', { name: /^Withdraw / }).first()).toBeVisible()

  await page.goto('/admin')
  await page.getByRole('button', { name: `Disable Dr. Admin ${id}` }).click()
  await d.getByRole('button', { name: 'Disable provider' }).click()
  await expect(page.getByRole('article', { name: `Dr. Admin ${id}` })).toContainText('Disabled')
})

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test(`new screens are accessible and usable at ${width}px in ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('appointment-booking.theme', t), theme)
      await page.setViewportSize({ width, height: 900 })
      const doc = await newProvider()
      const person = await newCustomer()
      const booked = await bookByApi(person.token, doc.slots[0].id)

      await signIn(page, person.username, person.password, /\/providers$/)
      await page.goto('/appointments')
      await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0)
      await usable(page, 'my appointments')
      await accessible(page, 'my appointments')
      await page.getByRole('button', { name: `Move appointment ${booked.number}` }).click()
      await accessible(page, 'move dialog')
      await page.evaluate(() => sessionStorage.clear())

      await signIn(page, doc.username, 'longpassword1', /\/provider$/)
      for (const path of ['/provider/hours', '/provider/appointments', '/provider/profile']) {
        await page.goto(path)
        await usable(page, path)
        await accessible(page, path)
      }
      await page.evaluate(() => sessionStorage.clear())

      await signInAdmin(page)
      for (const path of ['/admin', `/admin/providers/${doc.id}`]) {
        await page.goto(path)
        await usable(page, path)
        await accessible(page, path)
      }
    })
  }
}
