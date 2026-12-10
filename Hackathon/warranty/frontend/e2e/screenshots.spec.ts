import { test } from '@playwright/test'
import { signIn, signInAgent } from './helpers'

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
  await signIn(page, 'aarav.sharma', 'customer123', /\/products$/)
  await shot('products-desktop')
  await page.goto('/claims')
  await shot('my-claims-desktop')
  await page.getByRole('link', { name: /^Open WC-/ }).first().click()
  await shot('claim-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('claim-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInAgent(page)
  await shot('queue-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('queue-phone')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => localStorage.setItem('warranty.theme', 'dark'))
  await page.goto('/agent')
  await shot('queue-dark')
})
