import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { addToCart, newCustomer, signIn } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]

const customerPages = ['/menu', '/cart', '/checkout', '/orders']
const kitchenPages = ['/admin', '/admin/menu', '/admin/sales']

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('food-delivery.theme', t), theme)
}

async function noSideways(page: Page, label: string) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(wide, `${label} scrolls sideways by ${wide}px`).toBeLessThanOrEqual(1)
}

/** Buttons, form fields and switches must be 44 px to tap (WCAG 2.2 asks 24 px at least; the Taste Skill and phones want 44). Links inside a sentence are exempt. */
async function tapTargets(page: Page, label: string) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=checkbox]):not([type=hidden]), select, textarea, [role=switch]')]
      .filter((e) => {
        const b = e.getBoundingClientRect()
        const inSentence = e.tagName === 'A' && !!e.closest('p')
        return b.width > 0 && b.height > 0 && !e.closest('.sr-only') && getComputedStyle(e).visibility !== 'hidden' && !inSentence && (b.height < 43.5 || b.width < 43.5)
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
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
    })

    test('every customer page', async ({ page }) => {
      const c = await newCustomer()
      await signIn(page, c.username, c.password, /\/menu$/)
      await addToCart(page, 'Chicken Biryani')
      await addToCart(page, 'Paneer Tikka')
      for (const path of customerPages) {
        await page.goto(path)
        await page.waitForTimeout(300)
        if (path === '/cart' && size.width >= 1024) continue            // the cart is the panel beside the menu there
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
    })

    test('every kitchen page', async ({ page }) => {
      await signIn(page, 'restaurant', 'admin123', /\/admin$/)
      for (const path of kitchenPages) {
        await page.goto(path)
        await page.waitForTimeout(400)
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
        await page.waitForTimeout(300)
        await axe(page, `${path} (${theme})`)
      }
    })

    test('customer pages', async ({ page }) => {
      await setTheme(page, theme)
      const c = await newCustomer()
      await signIn(page, c.username, c.password, /\/menu$/)
      await addToCart(page, 'Chicken Biryani')
      await addToCart(page, 'Paneer Tikka')
      for (const path of ['/menu', '/checkout', '/orders']) {
        await page.goto(path)
        await page.waitForTimeout(400)
        await axe(page, `${path} (${theme})`)
      }
    })

    test('kitchen pages', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, 'restaurant', 'admin123', /\/admin$/)
      for (const path of kitchenPages) {
        await page.goto(path)
        await page.waitForTimeout(500)
        await axe(page, `${path} (${theme})`)
      }
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape, hands focus back, and a stray click outside does not close a form', async ({ page }) => {
    await signIn(page, 'restaurant', 'admin123', /\/admin$/)
    await page.goto('/admin/menu')
    const opener = page.getByRole('button', { name: 'Add a dish' }).first()
    await opener.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')                    // the page behind does not scroll
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `Tab ${i + 1} left the dialog`).toBe(true)
    }
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await dialog.getByLabel('Name').fill('Half-typed dish')
    await page.mouse.click(5, 5)                                                          // outside the dialog
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Name')).toHaveValue('Half-typed dish')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden')
    await expect(opener).toBeFocused()
  })

  test('the first Tab on any page reaches "Skip to content"', async ({ page }) => {
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await page.goto('/menu')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  })

  test('the focus ring is visible on a button', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Password').focus()
    await page.keyboard.press('Tab')
    const outline = await page.getByRole('button', { name: 'Sign in' }).evaluate((b) => getComputedStyle(b).outlineStyle + ' ' + getComputedStyle(b).outlineWidth)
    expect(outline).toBe('solid 2px')
  })

  test('numbers line up: the page uses tabular figures', async ({ page }) => {
    await page.goto('/login')
    const widths = await page.evaluate(() => {
      const measure = (text: string) => {
        const s = document.createElement('span')
        s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'
        s.textContent = text
        document.body.appendChild(s)
        const w = s.getBoundingClientRect().width
        s.remove()
        return w
      }
      return [measure('1111'), measure('0000')]
    })
    expect(Math.abs(widths[0] - widths[1])).toBeLessThan(0.5)
  })
})
