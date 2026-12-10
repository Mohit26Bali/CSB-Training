import { test } from '@playwright/test'
import { signIn, signInManager } from './helpers'

/** Not a test: `SHOTS=1 npx playwright test screenshots` refreshes the pictures in docs/review/evidence. */
test.skip(!process.env.SHOTS, 'only when SHOTS=1')
const out = '../docs/review/evidence'

test('screenshots', async ({ page }) => {
  const shot = async (name: string) => {
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${out}/after-${name}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/login')
  await shot('login-desktop')
  await signIn(page, 'aarav.sharma', 'employee123', /\/requests$/)
  await shot('my-requests-desktop')
  await page.getByRole('link', { name: /^Open PR-/ }).first().click()
  await shot('request-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('request-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInManager(page)
  await shot('dashboard-desktop')
  await page.goto('/manager/review')
  await shot('review-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('review-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => localStorage.setItem('procurement.theme', 'dark'))
  await page.goto('/manager/review')
  await shot('review-dark')
})
