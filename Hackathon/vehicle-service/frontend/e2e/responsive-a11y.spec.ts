import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { addVehicle, adminToken, bookByApi, dayFromToday, newCustomer, signIn, signInAdmin } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]

const adminPages = ['/admin', '/admin/schedule', '/admin/vehicles', '/admin/services']

/** A customer with a vehicle, a booking ahead and one for today that is in service, so the pages have something to show. */
let customer: Awaited<ReturnType<typeof newCustomer>>

test.beforeAll(async () => {
  const admin = await adminToken()
  customer = await newCustomer()
  const v = await addVehicle(customer.token)
  await bookByApi(customer.token, v.id, 'Basic service', dayFromToday(12))
  const w = await addVehicle(customer.token)
  const today = await bookByApi(customer.token, w.id, 'Full service', dayFromToday(0))
  await fetch(`http://localhost:8102/api/admin/bookings/${today.id}/start`, { method: 'PUT', headers: { Authorization: `Bearer ${admin}` } })
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('vehicle-service.theme', t), theme)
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

const customerPages = ['/services', '/book', '/vehicles']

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
      await signIn(page, customer.username, customer.password, /\/services$/)
      for (const path of customerPages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
    })

    test('every admin page', async ({ page }) => {
      await signInAdmin(page)
      for (const path of adminPages) {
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

    test('customer pages, with a service chosen and the vehicle dialog open', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, customer.username, customer.password, /\/services$/)
      for (const path of customerPages) {
        await page.goto(path)
        await settled(page)
        await axe(page, `${path} (${theme})`)
      }
      await page.goto('/book')
      await settled(page)
      await page.getByRole('button', { name: /^Basic service/ }).click()
      await page.getByLabel('Which vehicle?').selectOption({ index: 1 })
      await axe(page, `/book with a service chosen (${theme})`)
      await page.goto('/vehicles')
      await settled(page)
      await page.getByRole('button', { name: 'Add a vehicle' }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `add-vehicle dialog (${theme})`)
    })

    test('admin pages, on a laptop and on a phone', async ({ page }) => {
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
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape and hands focus back', async ({ page }) => {
    await signIn(page, customer.username, customer.password, /\/services$/)
    await page.goto('/vehicles')
    const opener = page.getByRole('button', { name: 'Add a vehicle' }).first()
    await opener.click()
    const dialog = page.getByRole('dialog')
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')
    for (let i = 0; i < 14; i++) {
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

  test('on a phone the menu opens, lists the workshop links and closes after a choice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInAdmin(page)
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'Schedule', exact: false }).first().click()
    await expect(page).toHaveURL(/\/admin\/schedule$/)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})
