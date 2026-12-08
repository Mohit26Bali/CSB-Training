import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { api, adminToken, newEmployee, newEvent, register, signIn, signInAdmin } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]

let adminPages = ['/admin', '/admin/events']
const employeePages = ['/events', '/registrations']

/** An employee with a seat, one on a waitlist and one whose event changed, so every page has something to show. */
let seated: Awaited<ReturnType<typeof newEmployee>>
let waiting: Awaited<ReturnType<typeof newEmployee>>
let cancelledOn: Awaited<ReturnType<typeof newEmployee>>
let eventId = 0

test.beforeAll(async () => {
  seated = await newEmployee()
  waiting = await newEmployee()
  cancelledOn = await newEmployee()
  const full = await newEvent({ capacity: 1 })
  eventId = full.id
  adminPages = ['/admin', '/admin/events', `/admin/events/${full.id}`]
  await register(seated.token, full.id)
  await register(waiting.token, full.id, { joinWaitlist: true })
  const gone = await newEvent()
  await register(cancelledOn.token, gone.id)
  await api('POST', `/admin/events/${gone.id}/cancel`, await adminToken(), { reason: 'The venue is flooded' })
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('event-registration.theme', t), theme)
}

async function settled(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Loading')).toHaveCount(0)
  await page.waitForTimeout(300)
}

async function noSideways(page: Page, label: string) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(wide, `${label} scrolls sideways by ${wide}px`).toBeLessThanOrEqual(1)
}

/** Buttons and form fields must be 44 px to tap. A checkbox is measured by the label around it. Links inside a sentence are exempt. */
async function tapTargets(page: Page, label: string) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea, [role=switch], label:has(input[type=checkbox]), label:has(input[type=radio])')]
      .filter((e) => {
        const b = e.getBoundingClientRect()
        const inSentence = e.tagName === 'A' && !!e.closest('p')
        const hidden = e.classList.contains('sr-only') || !!e.parentElement?.closest('.sr-only') || getComputedStyle(e).visibility === 'hidden'
        return b.width > 0 && b.height > 0 && !hidden && !inSentence && (b.height < 43.5 || b.width < 43.5)
      })
      .map((e) => `${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`),
  )
  expect(small, `${label}: controls smaller than 44px`).toEqual([])
}

async function axe(page: Page, label: string) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  const summary = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
  expect(summary, `${label}: accessibility violations`).toEqual([])
}

for (const size of sizes) {
  test.describe(`layout at ${size.name} (${size.width}px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } })

    test('sign-in and registration', async ({ page }) => {
      for (const path of ['/login', '/register']) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
    })

    test('every employee page and the cancel dialog', async ({ page }) => {
      await signIn(page, seated.username, seated.password, /\/events$/)
      for (const path of employeePages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.goto('/registrations')
      await settled(page)
      await page.getByRole('button', { name: /^Cancel / }).first().click()
      await noSideways(page, `cancel dialog at ${size.name}`)
      await tapTargets(page, `cancel dialog at ${size.name}`)
    })

    test('every admin page and the event dialog', async ({ page }) => {
      await signInAdmin(page)
      for (const path of adminPages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.goto('/admin/events')
      await settled(page)
      await page.getByRole('button', { name: 'New event' }).first().click()
      await noSideways(page, `event dialog at ${size.name}`)
      await tapTargets(page, `event dialog at ${size.name}`)
    })
  })
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`accessibility (axe, WCAG 2.2 AA) in ${theme} mode`, () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('sign-in, registration and the 404 page', async ({ page }) => {
      await setTheme(page, theme)
      for (const path of ['/login', '/register', '/no-such-page']) {
        await page.goto(path)
        await settled(page)
        await axe(page, `${path} (${theme})`)
      }
    })

    test('employee pages, what changed, and the dialogs', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, seated.username, seated.password, /\/events$/)
      for (const path of employeePages) {
        await page.goto(path)
        await settled(page)
        await axe(page, `${path} (${theme})`)
      }
      await page.goto('/registrations')
      await settled(page)
      await page.getByRole('button', { name: /^Cancel / }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `cancel dialog (${theme})`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Sign out' }).click()
      await signIn(page, cancelledOn.username, cancelledOn.password, /\/(events|registrations)$/)
      await page.goto('/registrations')
      await settled(page)
      await axe(page, `what changed (${theme})`)
      await page.getByRole('button', { name: 'Sign out' }).click()
      await signIn(page, waiting.username, waiting.password, /\/(events|registrations)$/)
      await page.goto('/registrations')
      await settled(page)
      await axe(page, `waitlisted (${theme})`)
    })

    test('admin pages on a laptop and on a phone, and every dialog', async ({ page }) => {
      await setTheme(page, theme)
      await signInAdmin(page)
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 })
        for (const path of adminPages) {
          await page.goto(path)
          await settled(page)
          await axe(page, `${path} at ${width} (${theme})`)
        }
      }
      await page.setViewportSize({ width: 1280, height: 900 })
      await page.goto('/admin/events')
      await settled(page)
      await page.getByRole('button', { name: 'New event' }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `event dialog (${theme})`)
      await page.keyboard.press('Escape')

      await page.goto(`/admin/events/${eventId}`)
      await settled(page)
      await page.getByRole('button', { name: /^Remove / }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `remove dialog (${theme})`)
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape and hands focus back', async ({ page }) => {
    await signInAdmin(page)
    await page.goto('/admin/events')
    const opener = page.getByRole('button', { name: 'New event' }).first()
    await opener.click()
    const dialog = page.getByRole('dialog')
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `Tab ${i + 1} left the dialog`).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  })

  test('the first Tab reaches "Skip to content"', async ({ page }) => {
    await signInAdmin(page)
    await settled(page)
    await page.reload()
    await settled(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  })

  test('on a phone the menu opens, lists the links and closes after a choice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInAdmin(page)
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: /^Events\b/ }).click()
    await expect(page).toHaveURL(/\/admin\/events$/)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})
