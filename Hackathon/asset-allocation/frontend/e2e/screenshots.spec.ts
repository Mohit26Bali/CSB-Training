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

  await signIn(page, 'aarav.sharma', 'employee123', /\/my-assets$/)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/after-my-equipment-desktop.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/after-my-equipment-phone.png` })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Sign out' }).click()

  await signInAdmin(page)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-desktop.png` })
  await page.goto('/admin/assets')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-assets-desktop.png` })
  await page.getByRole('button', { name: /^Open / }).first().click()
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-drawer-desktop.png` })
  await page.keyboard.press('Escape')
  await page.goto('/admin/returns')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-returns-desktop.png` })
  await page.goto('/admin/people')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-people-desktop.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/admin/assets')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-assets-phone.png` })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => localStorage.setItem('asset-allocation.theme', 'dark'))
  await page.goto('/admin')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/after-dashboard-dark.png` })
})
