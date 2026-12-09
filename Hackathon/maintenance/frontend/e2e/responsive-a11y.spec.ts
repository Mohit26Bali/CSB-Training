import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { api, managerToken, newRequest, newResident, signIn, signInManager, technicianFor } from './helpers'

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
]
const managerPages = ['/manager', '/manager/requests', '/manager/technicians']

let resident: Awaited<ReturnType<typeof newResident>>
let sample: Awaited<ReturnType<typeof newRequest>>

/** A resident with an open request, a resolved one and a cancelled one, so every page has something to show. */
test.beforeAll(async () => {
  resident = await newResident()
  sample = await newRequest(resident.token, { category: 'PLUMBING', priority: 'HIGH' })
  const m = await managerToken()
  const tech = await technicianFor('ELECTRICAL')
  const fixed = await newRequest(resident.token, { category: 'ELECTRICAL' })
  await api('PUT', `/manager/requests/${fixed.id}/assign`, m, { technicianId: tech.id, allowTradeMismatch: false })
  await api('PUT', `/manager/requests/${fixed.id}/status`, m, { status: 'IN_PROGRESS' })
  await api('PUT', `/manager/requests/${fixed.id}/status`, m, { status: 'RESOLVED', notes: 'Breaker replaced' })
  const gone = await newRequest(resident.token)
  await api('POST', `/requests/${gone.id}/cancel`, resident.token, { reason: 'Not needed' })
})

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('maintenance.theme', t), theme)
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

    test('the resident page, the report dialog and the request panel', async ({ page }) => {
      await signIn(page, resident.username, resident.password, /\/requests$/)
      await settled(page)
      await noSideways(page, `/requests at ${size.name}`)
      await tapTargets(page, `/requests at ${size.name}`)
      await page.getByRole('button', { name: 'Report a problem' }).first().click()
      await noSideways(page, `report dialog at ${size.name}`)
      await tapTargets(page, `report dialog at ${size.name}`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: `Open ${sample.number}, ${sample.place}` }).click()
      await noSideways(page, `panel at ${size.name}`)
      await tapTargets(page, `panel at ${size.name}`)
    })

    test('every manager page, the panel and the assign dialog', async ({ page }) => {
      await signInManager(page)
      for (const path of managerPages) {
        await page.goto(path)
        await settled(page)
        await noSideways(page, `${path} at ${size.name}`)
        await tapTargets(page, `${path} at ${size.name}`)
      }
      await page.goto('/manager/requests?tab=OPEN')
      await settled(page)
      await page.getByRole('button', { name: /^Assign MR-/ }).first().click()
      await noSideways(page, `assign dialog at ${size.name}`)
      await tapTargets(page, `assign dialog at ${size.name}`)
    })
  })
}

test('the queue is short on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signInManager(page)
  await page.goto('/manager/requests')
  await settled(page)
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  expect(height, 'the first page of the queue is ten cards and a collapsed filter bar, not a wall').toBeLessThan(5000)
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

    test('resident page, dialogs and panel', async ({ page }) => {
      await setTheme(page, theme)
      await signIn(page, resident.username, resident.password, /\/requests$/)
      await settled(page)
      await axe(page, `/requests (${theme})`)
      await page.getByRole('button', { name: 'Report a problem' }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `report dialog (${theme})`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: `Open ${sample.number}, ${sample.place}` }).click()
      await page.waitForTimeout(300)
      await axe(page, `resident panel (${theme})`)
    })

    test('manager pages on a laptop and on a phone, and the dialogs', async ({ page }) => {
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
      await page.goto('/manager/requests?tab=OPEN')
      await settled(page)
      await page.getByRole('button', { name: /^Assign MR-/ }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `assign dialog (${theme})`)
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /^Open MR-/ }).first().click()
      await page.waitForTimeout(300)
      await axe(page, `manager panel (${theme})`)
      await page.keyboard.press('Escape')
      await page.goto('/manager/technicians')
      await settled(page)
      await page.getByRole('button', { name: 'Add a technician' }).click()
      await page.waitForTimeout(300)
      await axe(page, `technician dialog (${theme})`)
    })
  })
}

test.describe('dialogs and keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a dialog keeps focus inside, closes on Escape and hands focus back', async ({ page }) => {
    await signInManager(page)
    await page.goto('/manager/technicians')
    const opener = page.getByRole('button', { name: 'Add a technician' }).first()
    await opener.click()
    const dialog = page.getByRole('dialog')
    for (let i = 0; i < 12; i++) {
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

  test('on a phone the menu opens, lists the links and closes after a choice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInManager(page)
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: /^Technicians/ }).click()
    await expect(page).toHaveURL(/\/manager\/technicians$/)
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })
})

test('the production bundle carries no demo passwords', async () => {
  const { readdirSync, readFileSync } = await import('node:fs')
  const dir = 'dist/assets'
  const js = readdirSync(dir).filter((f) => f.endsWith('.js'))
  expect(js.length).toBeGreaterThan(0)
  for (const f of js) {
    const text = readFileSync(`${dir}/${f}`, 'utf8')
    expect(text).not.toContain('manager123')
    expect(text).not.toContain('resident123')
  }
})
