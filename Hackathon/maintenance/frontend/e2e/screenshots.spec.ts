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

  await signIn(page, 'aarav.sharma', 'resident123', /\/requests$/)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-resident-desktop.png` })
  await page.getByRole('button', { name: 'Report a problem' }).first().click()
  await page.getByLabel('What kind of problem?').selectOption('LIFT')
  await page.getByLabel('Where is it?').fill('Block B lift')
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/after-report-similar.png` })
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/after-resident-phone.png`, fullPage: false })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()

  await page.setViewportSize({ width: 1440, height: 900 })
  await signInManager(page)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-desktop.png` })
  await page.goto('/manager/requests')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-queue-desktop.png` })
  await page.getByRole('button', { name: /^Open MR-/ }).first().click()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-panel-desktop.png` })
  await page.keyboard.press('Escape')
  await page.goto('/manager/technicians')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-technicians-desktop.png` })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/manager/requests')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-queue-phone.png` })
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  console.log(`queue height on a phone: ${height}px`)

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => localStorage.setItem('maintenance.theme', 'dark'))
  await page.goto('/manager')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-dark.png` })
})
