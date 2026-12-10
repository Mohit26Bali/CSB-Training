import { test } from '@playwright/test'
import { signIn, signInManager } from './helpers'

/** Not a test: `SHOTS=1 npx playwright test screenshots` refreshes the pictures in docs/review/evidence. */
test.skip(!process.env.SHOTS, 'only when SHOTS=1')
const out = '../docs/review/evidence'

test('screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/login')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-login-desktop.png` })
  await signIn(page, 'aarav.sharma', 'employee123', /\/expenses$/)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-my-claims-desktop.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/after-my-claims-phone.png` })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInManager(page)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-desktop.png` })
  await page.goto('/manager/review')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-review-desktop.png` })
  await page.evaluate(() => localStorage.setItem('expense.theme', 'dark'))
  await page.goto('/manager')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-dark.png` })
})
