import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { adminToken, api, apply, newProgram, newStudent, signIn, signInAdmin } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]

const adminPages = ['/admin', '/admin/applications', '/admin/programs']
const studentPages = ['/programs', '/applications']

/** A student with a waiting application, one with an approval and one who withdrew, so every page has something to show. */
let waiting: Awaited<ReturnType<typeof newStudent>>
let approved: Awaited<ReturnType<typeof newStudent>>
let withdrawn: Awaited<ReturnType<typeof newStudent>>

test.beforeAll(async () => {
  waiting = await newStudent()
  approved = await newStudent()
  withdrawn = await newStudent()
  const p = await newProgram({ awards: 2 })
  await apply(waiting.token, p.id, 6, 700000)
  const a = await apply(approved.token, p.id, 9.5, 80000)
  await api('PUT', `/admin/applications/${a.id}/approve`, await adminToken(), { reason: 'Excellent results' })
  const w = await apply(withdrawn.token, p.id, 8, 100000)
  await api('POST', `/applications/${w.id}/withdraw`, withdrawn.token, { reason: 'Wrong income' })
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('scholarship.theme', t), theme)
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

    test('every student page and the apply dialog', async ({ page }) => {
      await signIn(page, waiting.username, waiting.password, /\/programs$/)
      for (const path of studentPages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.goto('/programs')
      await settled(page)
      await page.getByRole('button', { name: /^Apply for / }).first().click()
      await noSideways(page, `apply dialog at ${size.name}`)
      await tapTargets(page, `apply dialog at ${size.name}`)
    })

    test('every admin page and the approve dialog', async ({ page }) => {
      await signInAdmin(page)
      for (const path of adminPages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.goto('/admin/applications')
      await settled(page)
      await page.getByRole('button', { name: /^Approve / }).first().click()
      await noSideways(page, `approve dialog at ${size.name}`)
      await tapTargets(page, `approve dialog at ${size.name}`)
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

    test('student pages and the dialogs', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, waiting.username, waiting.password, /\/programs$/)
      for (const path of studentPages) {
        await page.goto(path)
        await settled(page)
        await axe(page, `${path} (${theme})`)
      }
      await page.getByRole('button', { name: /^Withdraw / }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `withdraw dialog (${theme})`)
      await page.keyboard.press('Escape')
      await page.goto('/programs')
      await settled(page)
      await page.getByRole('button', { name: /^Apply for / }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `apply dialog (${theme})`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Sign out' }).click()
      await signIn(page, approved.username, approved.password, /\/(programs|applications)$/)
      await page.goto('/applications')
      await settled(page)
      await axe(page, `approved (${theme})`)
      await page.getByRole('button', { name: 'Sign out' }).click()
      await signIn(page, withdrawn.username, withdrawn.password, /\/(programs|applications)$/)
      await page.goto('/applications')
      await settled(page)
      await axe(page, `withdrawn (${theme})`)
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
      await page.goto('/admin/applications')
      await settled(page)
      await page.getByRole('button', { name: /^Approve / }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `approve dialog (${theme})`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /^Reject / }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `reject dialog (${theme})`)
      await page.keyboard.press('Escape')
      await page.goto('/admin/programs')
      await settled(page)
      await page.getByRole('button', { name: 'New scholarship' }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `scholarship dialog (${theme})`)
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape and hands focus back', async ({ page }) => {
    await signInAdmin(page)
    await page.goto('/admin/programs')
    const opener = page.getByRole('button', { name: 'New scholarship' }).first()
    await opener.click()
    const dialog = page.getByRole('dialog')
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')
    for (let i = 0; i < 18; i++) {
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
    await page.getByRole('link', { name: /^Scholarships/ }).click()
    await expect(page).toHaveURL(/\/admin\/programs$/)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})
