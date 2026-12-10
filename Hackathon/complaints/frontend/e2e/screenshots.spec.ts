import { test } from '@playwright/test'
import { signIn, signInAgent } from './helpers'

/** Not a test: `SHOTS=1 npx playwright test screenshots` refreshes the pictures in docs/review/evidence. */
test.skip(!process.env.SHOTS, 'only when SHOTS=1')
const out = '../docs/review/evidence'

test('screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/login')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-login-desktop.png` })

  await signIn(page, 'aarav.sharma', 'customer123', /\/complaints$/)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-my-complaints-desktop.png` })
  await page.getByRole('button', { name: 'Waiting for you' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('link', { name: /^Open CMP-/ }).first().click()
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${out}/after-complaint-desktop.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/after-complaint-phone.png` })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()

  await signInAgent(page)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-statistics-desktop.png` })
  await page.goto('/agent/queue')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-queue-desktop.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/after-queue-phone.png` })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => localStorage.setItem('complaints.theme', 'dark'))
  await page.goto('/agent/queue')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-queue-dark.png` })
})
