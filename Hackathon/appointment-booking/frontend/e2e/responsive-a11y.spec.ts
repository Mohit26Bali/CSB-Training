import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { api, bookByApi, dayFromToday, newCustomer, signIn, signInProvider } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]

const providerPages = ['/provider', '/provider/calendar', '/provider/appointments', '/provider/profile', '/provider/hours']

/** A customer holding one waiting appointment, so the pages have something to show. */
let customer: Awaited<ReturnType<typeof newCustomer>>
let providerId: number

test.beforeAll(async () => {
  customer = await newCustomer()
  const dentist: { id: number }[] = await api('GET', '/providers?search=dentist', customer.token)
  providerId = dentist[0].id
  const slots: { id: number; status: string }[] = await api('GET', `/providers/${providerId}/slots?from=${dayFromToday(2)}&days=12`, customer.token)
  const open = slots.find((s) => s.status === 'AVAILABLE')
  if (!open) throw new Error('the seed data has no open time for the dentist')
  await bookByApi(customer.token, open.id)
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('appointment-booking.theme', t), theme)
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
    [...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=checkbox]):not([type=hidden]), select, textarea, [role=switch], label:has(input[type=checkbox])')]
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

    test('every customer page', async ({ page }) => {
      await signIn(page, customer.username, customer.password, /\/providers$/)
      for (const path of ['/providers', `/providers/${providerId}`, '/appointments']) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
    })

    test('every provider page', async ({ page }) => {
      await signInProvider(page, 'dr.rao')
      for (const path of providerPages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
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

    test('customer pages and the booking dialog', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, customer.username, customer.password, /\/providers$/)
      for (const path of ['/providers', `/providers/${providerId}`, '/appointments']) {
        await page.goto(path)
        await settled(page)
        await axe(page, `${path} (${theme})`)
      }
      await page.goto(`/providers/${providerId}`)
      await page.getByRole('button', { name: 'Later week' }).click()
      await page.getByRole('button', { name: /^Book / }).first().click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.waitForTimeout(300)
      await axe(page, `booking dialog (${theme})`)
    })

    test('provider pages', async ({ page }) => {
      await setTheme(page, theme)
      await signInProvider(page, 'dr.rao')
      for (const path of providerPages) {
        await page.goto(path)
        await settled(page)
        await axe(page, `${path} (${theme})`)
      }
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape, hands focus back, and a stray click outside does not close a form', async ({ page }) => {
    await signInProvider(page)
    await page.goto('/provider/calendar')
    const opener = page.getByRole('button', { name: 'Add times' }).first()
    await opener.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `Tab ${i + 1} left the dialog`).toBe(true)
    }
    await dialog.getByLabel('From').fill('13:15')
    await page.mouse.click(5, 5)
    await expect(dialog.getByLabel('From')).toHaveValue('13:15')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  })

  test('the first Tab reaches "Skip to content"', async ({ page }) => {
    await signInProvider(page)
    await page.goto('/provider')
    await settled(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  })

  test('on a phone the menu opens, lists the provider links and closes after a choice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInProvider(page)
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'Calendar', exact: true }).click()
    await expect(page).toHaveURL(/\/provider\/calendar$/)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})
