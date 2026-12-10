import { test } from '@playwright/test'
import { signIn, signInRecruiter } from './helpers'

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
  await signIn(page, 'aarav.sharma', 'employee123', /\/jobs$/)
  await shot('jobs-desktop')
  await page.goto('/referrals')
  await shot('my-referrals-desktop')
  await page.getByRole('link', { name: /^Open REF-/ }).first().click()
  await shot('referral-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('referral-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInRecruiter(page)
  await shot('dashboard-desktop')
  await page.goto('/recruiter/referrals')
  await shot('referrals-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('referrals-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => localStorage.setItem('referral.theme', 'dark'))
  await page.goto('/recruiter/referrals')
  await shot('referrals-dark')
})
