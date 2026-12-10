import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { move, newEmployee, newReferral, signIn, signInRecruiter } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]
const recruiterPages = ['/recruiter', '/recruiter/referrals', '/recruiter/jobs']

let person: Awaited<ReturnType<typeof newEmployee>>
let screened: Awaited<ReturnType<typeof newReferral>>
let rejected: Awaited<ReturnType<typeof newReferral>>
let open: Awaited<ReturnType<typeof newReferral>>

/** An employee with a screened, a rejected and a new referral, so every page has something to show. */
test.beforeAll(async () => {
  person = await newEmployee()
  screened = await newReferral(person.token)
  await move(screened.id, 'SCREENING', 'Call booked', 'Private thought')
  rejected = await newReferral(person.token)
  await move(rejected.id, 'REJECTED', 'Role filled')
  open = await newReferral(person.token)
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('referral.theme', t), theme)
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

const employeePaths = () => ['/jobs', '/referrals', `/referrals/${screened.id}`, `/referrals/${open.id}`]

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

    test('the employee pages and the refer dialog', async ({ page }) => {
      await signIn(page, person.username, person.password, /\/jobs$/)
      for (const path of employeePaths()) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.goto('/jobs')
      await page.getByRole('button', { name: /^Refer someone for/ }).first().click()
      await noSideways(page, `refer at ${size.name}`)
      await tapTargets(page, `refer at ${size.name}`)
    })

    test('the recruiter pages, a referral and a dialog', async ({ page }) => {
      await signInRecruiter(page)
      for (const path of [...recruiterPages, `/recruiter/referrals/${open.id}`]) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.getByRole('button', { name: 'Move to screening' }).click()
      await noSideways(page, `move dialog at ${size.name}`)
      await tapTargets(page, `move dialog at ${size.name}`)
    })
  })
}

test('the referral list is short on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signInRecruiter(page)
  await page.goto('/recruiter/referrals')
  await settled(page)
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  console.log(`referral list height on a phone: ${height}px`)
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

    test('employee pages and dialogs', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, person.username, person.password, /\/jobs$/)
      for (const path of employeePaths()) {
        await page.goto(path)
        await settled(page)
        await axe(page, `${path} (${theme})`)
      }
      await page.goto('/jobs')
      await page.getByRole('button', { name: /^Refer someone for/ }).first().click()
      await page.getByRole('dialog').getByLabel('The candidate agreed to be referred').check()
      await page.waitForTimeout(400)
      await axe(page, `refer (${theme})`)
    })

    test('recruiter pages on a laptop and on a phone, and a dialog', async ({ page }) => {
      await setTheme(page, theme)
      await signInRecruiter(page)
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 })
        for (const path of [...recruiterPages, `/recruiter/referrals/${screened.id}`, `/recruiter/referrals/${open.id}`]) {
          await page.goto(path)
          await settled(page)
          await axe(page, `${path} at ${width} (${theme})`)
        }
      }
      await page.setViewportSize({ width: 1280, height: 900 })
      await page.goto(`/recruiter/referrals/${open.id}`)
      await page.getByRole('button', { name: 'Move to screening' }).click()
      await page.waitForTimeout(300)
      await axe(page, `move dialog (${theme})`)
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape and hands focus back', async ({ page }) => {
    await signIn(page, person.username, person.password, /\/jobs$/)
    const opener = page.getByRole('button', { name: /^Refer someone for/ }).first()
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
    await signInRecruiter(page)
    await page.reload()
    await settled(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  })

  test('on a phone the menu opens and closes after a choice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInRecruiter(page)
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: /^Referrals/ }).click()
    await expect(page).toHaveURL(/\/recruiter\/referrals$/)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})

test('the production bundle carries no demo passwords', async () => {
  const { readdirSync, readFileSync } = await import('node:fs')
  const js = readdirSync('dist/assets').filter((f) => f.endsWith('.js'))
  expect(js.length).toBeGreaterThan(0)
  for (const f of js) {
    const text = readFileSync(`dist/assets/${f}`, 'utf8')
    expect(text).not.toContain('recruiter123')
    expect(text).not.toContain('employee123')
  }
})
