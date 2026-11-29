import { expect, test } from '@playwright/test'
import { addToCart, api, fillDelivery, goToCheckout, newCustomer, signIn } from './helpers'

async function placeOrder(page: import('@playwright/test').Page, dishName: string) {
  const c = await newCustomer()
  await signIn(page, c.username, c.password, /\/menu$/)
  await addToCart(page, dishName)
  await goToCheckout(page)
  await fillDelivery(page)
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page).toHaveURL(/\/orders$/)
  const mine: any[] = await api('GET', '/orders/my?scope=active', c.token)
  return { c, order: mine[0] }
}

test.describe('kitchen', () => {
  test('the live board asks for open orders only, and the answer is small', async ({ page }) => {
    const calls: { url: string; bytes: number }[] = []
    page.on('response', async (r) => {
      if (r.url().includes('/api/admin/orders')) calls.push({ url: r.url(), bytes: (await r.body()).length })
    })
    await signIn(page, 'restaurant', 'admin123', /\/admin$/)
    await expect.poll(() => calls.some((c) => c.url.includes('scope=open'))).toBe(true)
    const live = calls.find((c) => c.url.includes('scope=open'))!
    const everything = JSON.stringify(await api('GET', '/admin/orders', await (await import('./helpers')).adminToken())).length
    expect(live.bytes).toBeLessThan(everything / 5)
  })

  test('history loads a page at a time', async ({ page }) => {
    const urls: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/admin/orders')) urls.push(r.url())
    })
    await signIn(page, 'restaurant', 'admin123', /\/admin$/)
    await page.getByRole('button', { name: 'Delivered', exact: true }).click()
    await expect.poll(() => urls.some((u) => u.includes('status=DELIVERED') && u.includes('page=0') && u.includes('size=20'))).toBe(true)
    const rows = page.getByRole('main').locator('ul.card > li')
    await expect(rows.first()).toBeVisible()
    const before = await rows.count()
    await page.getByRole('button', { name: 'Show older orders' }).click()
    await expect.poll(() => rows.count()).toBeGreaterThan(before)
    expect(urls.some((u) => u.includes('page=1'))).toBe(true)
  })

  test('an order moves one step at a time from New to Delivered, with the live count on the rail', async ({ browser, page }) => {
    const { order } = await placeOrder(page, 'Chicken Biryani')
    const kitchen = await browser.newContext()
    const k = await kitchen.newPage()
    await k.setViewportSize({ width: 1440, height: 900 })
    await signIn(k, 'restaurant', 'admin123', /\/admin$/)
    const card = (name: RegExp) => k.getByRole('button', { name })
    await expect(k.getByRole('link', { name: /Orders/ })).toContainText(/\d/)          // the count of new orders
    await card(new RegExp(`Accept order: ${order.number}`)).click()
    await card(new RegExp(`Start preparing: ${order.number}`)).click()
    await card(new RegExp(`Mark ready: ${order.number}`)).click()
    await card(new RegExp(`Mark delivered: ${order.number}`)).click()
    await expect.poll(async () => (await api<any[]>('GET', `/admin/orders?search=${order.number}`, await (await import('./helpers')).adminToken()))[0]?.status).toBe('DELIVERED')
    await kitchen.close()
  })

  test('rejecting needs a reason, offers quick reasons, and tells the customer', async ({ browser, page }) => {
    const { c, order } = await placeOrder(page, 'Chicken Biryani')
    const kitchen = await browser.newContext()
    const k = await kitchen.newPage()
    await k.setViewportSize({ width: 1440, height: 900 })
    await signIn(k, 'restaurant', 'admin123', /\/admin$/)
    await k.getByRole('button', { name: `Reject ${order.number}` }).click()
    await k.getByRole('dialog').getByRole('button', { name: 'Reject order' }).click()
    await expect(k.getByText('Tell the customer why')).toBeVisible()                        // a reason is required
    await k.getByRole('button', { name: 'Out of stock' }).click()
    await expect(k.getByLabel('Reason for the customer')).toHaveValue('Out of stock')
    await k.getByRole('dialog').getByRole('button', { name: 'Reject order' }).click()
    await expect.poll(async () => (await api<any[]>('GET', '/orders/my?scope=past', c.token))[0]?.cancelReason).toBe('Out of stock')
    await kitchen.close()
  })

  test('the timer on an order says how long it has waited, in words', async ({ page }) => {
    await signIn(page, 'restaurant', 'admin123', /\/admin$/)
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.getByText(/\d+ min|\d+ h \d+ min/).first()).toBeVisible()
    await expect(page.getByText(/· late/).first()).toBeVisible()                           // the seed data has old open orders
  })

  test('menu management: switching a dish off is a labelled switch, and sold-out dishes disappear for customers', async ({ page }) => {
    await signIn(page, 'restaurant', 'admin123', /\/admin$/)
    await page.goto('/admin/menu')
    const sw = page.getByRole('switch', { name: 'Masala Chai is on the menu' })
    await expect(sw).toHaveAttribute('aria-checked', 'true')
    await sw.click()
    await expect(sw).toHaveAttribute('aria-checked', 'false')
    const c = await newCustomer()
    const menu: any[] = await api('GET', '/menu', c.token)
    expect(menu.find((m) => m.name === 'Masala Chai')).toBeUndefined()
    await sw.click()
    await expect(sw).toHaveAttribute('aria-checked', 'true')
  })
})
