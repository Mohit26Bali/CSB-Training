import { test } from '@playwright/test'
import { signIn, signInGuard } from './helpers'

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
  await signIn(page, 'aarav.sharma', 'employee123', /\/invitations$/)
  await shot('invitations-desktop')
  await page.getByRole('link', { name: /VP-100001$/ }).click()
  await shot('visit-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('visit-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInGuard(page)
  await shot('gate-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('gate-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/gate/reports')
  await shot('report-desktop')
  await page.evaluate(() => localStorage.setItem('visitors.theme', 'dark'))
  await page.goto('/gate')
  await shot('gate-dark')
})
