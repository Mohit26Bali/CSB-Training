import { test } from '@playwright/test'
import { signIn, signInAdmin } from './helpers'

/** Not a test: `SHOTS=1 npx playwright test screenshots` refreshes the pictures in docs/review/evidence. */
test.skip(!process.env.SHOTS, 'only when SHOTS=1')
const out = '../docs/review/evidence'

test('screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/login')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-login-desktop.png` })
  await signIn(page, 'aarav.sharma', 'employee123', /\/courses$/)
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/after-courses-desktop.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/my-enrollments')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-my-enrollments-phone.png` })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInAdmin(page)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-desktop.png` })
  await page.goto('/admin/courses')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-admin-courses-desktop.png` })
  await page.goto('/admin/requests')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-requests-desktop.png` })
  await page.evaluate(() => localStorage.setItem('enrollment.theme', 'dark'))
  await page.goto('/admin')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-dark.png` })
})
