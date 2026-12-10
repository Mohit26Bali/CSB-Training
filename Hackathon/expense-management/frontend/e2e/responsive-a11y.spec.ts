import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { api, managerToken, newClaim, newEmployee, signIn, signInManager } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]
const managerPages = ['/manager', '/manager/review', '/manager/review?status=APPROVED', '/expenses']

let person: Awaited<ReturnType<typeof newEmployee>>

/** An employee with a pending, a returned, a paid and a rejected claim, so every page has something to show. */
test.beforeAll(async () => {
  person = await newEmployee()
  const m = await managerToken()
  await newClaim(person.token, 700)
  const back = await newClaim(person.token, 200)
  await api('PUT', `/manager/expenses/${back.id}/return`, m, { note: 'Which client?' })
  const paid = await newClaim(person.token, 300)
  await api('PUT', `/manager/expenses/${paid.id}/approve`, m)
  await api('POST', '/manager/payments', m, { ids: [paid.id], reference: 'NEFT-A11Y' })
  const no = await newClaim(person.token, 400)
  await api('PUT', `/manager/expenses/${no.id}/reject`, m, { reason: 'Personal' })
  const approved = await newClaim(person.token, 350)
  await api('PUT', `/manager/expenses/${approved.id}/approve`, m)
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('expense.theme', t), theme)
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
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze()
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

    test('my claims and the claim form', async ({ page }) => {
      await signIn(page, person.username, person.password, /\/expenses$/)
      await settled(page)
      await noSideways(page, `/expenses at ${size.name}`)
      await tapTargets(page, `/expenses at ${size.name}`)
      await page.getByRole('button', { name: 'New claim' }).click()
      await noSideways(page, `claim form at ${size.name}`)
      await tapTargets(page, `claim form at ${size.name}`)
    })

    test('the manager pages and a dialog', async ({ page }) => {
      await signInManager(page)
      for (const path of managerPages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.goto('/manager/review')
      await settled(page)
      await page.getByRole('button', { name: /^Reject:/ }).first().click()
      await noSideways(page, `reject dialog at ${size.name}`)
      await tapTargets(page, `reject dialog at ${size.name}`)
    })
  })
}

test('my claims are paged, so the page stays short on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, 'aarav.sharma', 'employee123', /\/expenses$/)
  await settled(page)
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  console.log(`my claims height on a phone: ${height}px`)
  expect(height).toBeLessThan(5000)
})

for (const theme of ['light', 'dark'] as const) {
  test.describe(`accessibility (axe, WCAG 2.2 AA) in ${theme} mode`, () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test('sign-in, registration and the 404 page', async ({ page }) => {
      await setTheme(page, theme)
      for (const path of ['/login', '/register', '/no-such-page']) {
        await page.goto(path)
        await page.waitForTimeout(400)
        await axe(page, `${path} (${theme})`)
      }
    })

    test('my claims and the dialogs', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, person.username, person.password, /\/expenses$/)
      await settled(page)
      await axe(page, `/expenses (${theme})`)
      await page.getByRole('button', { name: 'New claim' }).click()
      await page.waitForTimeout(300)
      await axe(page, `claim form (${theme})`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /^History:/ }).first().click()
      await page.waitForTimeout(400)
      await axe(page, `history (${theme})`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /^Receipt:/ }).first().click()
      await page.waitForTimeout(500)
      await axe(page, `receipt (${theme})`)
    })

    test('manager pages on a laptop and on a phone, and a dialog', async ({ page }) => {
      await setTheme(page, theme)
      await signInManager(page)
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 })
        for (const path of managerPages) {
          await page.goto(path)
          await settled(page)
          await axe(page, `${path} at ${width} (${theme})`)
        }
      }
      await page.setViewportSize({ width: 1280, height: 900 })
      await page.goto('/manager/review')
      await settled(page)
      await page.getByRole('button', { name: /^Return:/ }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `return dialog (${theme})`)
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape and hands focus back', async ({ page }) => {
    await signIn(page, person.username, person.password, /\/expenses$/)
    const opener = page.getByRole('button', { name: 'New claim' })
    await opener.click()
    const dialog = page.getByRole('dialog')
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `Tab ${i + 1} left the dialog`).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  })

  test('the first Tab reaches "Skip to content"', async ({ page }) => {
    await signInManager(page)
    await page.reload()
    await settled(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  })

  test('on a phone the menu opens and closes after a choice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInManager(page)
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: /^Review/ }).first().click()
    await expect(page).toHaveURL(/\/manager\/review$/)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})

test('the production bundle carries no demo passwords', async () => {
  const { readdirSync, readFileSync } = await import('node:fs')
  const js = readdirSync('dist/assets').filter((f) => f.endsWith('.js'))
  expect(js.length).toBeGreaterThan(0)
  for (const f of js) {
    const text = readFileSync(`dist/assets/${f}`, 'utf8')
    expect(text).not.toContain('manager123')
    expect(text).not.toContain('employee123')
  }
})
