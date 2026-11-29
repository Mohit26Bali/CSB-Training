import { expect, test } from '@playwright/test'
import { addToCart, adminToken, api, dish, fillDelivery, goToCheckout, newCustomer, setDish, signIn } from './helpers'

test.describe('customer: ordering', () => {
  test('the cart survives a reload, including on the checkout page', async ({ page }) => {
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Paneer Tikka')
    await addToCart(page, 'Butter Naan')
    await page.goto('/checkout')
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Paneer Tikka')
  })

  test('an empty cart sends you back to the menu instead of an empty checkout', async ({ page }) => {
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await page.goto('/checkout')
    await expect(page).toHaveURL(/\/menu$/)
  })

  test('a double-clicked "Place order" makes exactly one order, and the customer lands on My orders', async ({ page }) => {
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Chicken Biryani')
    const keys: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/orders')) keys.push(r.headers()['idempotency-key'])
    })
    await goToCheckout(page)
    await fillDelivery(page)
    await page.getByRole('button', { name: 'Place order' }).dblclick({ delay: 10 })
    await expect(page).toHaveURL(/\/orders$/)
    const mine: any[] = await api('GET', '/orders/my?scope=active', c.token)
    expect(mine).toHaveLength(1)
    expect(keys.length).toBeGreaterThanOrEqual(1)
    expect(new Set(keys).size).toBe(1)
    expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    await expect(page.getByRole('main')).toContainText('FD-')
  })

  test('a price that changes while checkout is open is announced and blocks a stale order', async ({ page }) => {
    const { token, dish: tikka } = await dish('Paneer Tikka')
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Paneer Tikka')
    await addToCart(page, 'Butter Naan')
    try {
      await goToCheckout(page)
      await fillDelivery(page)
      await setDish(token, tikka, { price: 333 })                       // the restaurant changes the price while the customer is on this page
      await page.getByRole('button', { name: 'Place order' }).click()
      await expect(page.getByRole('alert')).toContainText('The menu changed')
      expect(await api<any[]>('GET', '/orders/my?scope=active', c.token)).toHaveLength(0)
      const summary = page.getByRole('complementary', { name: 'Order summary' })
      await expect(summary).toContainText(`Paneer Tikka is now ₹333 (was ₹${tikka.price})`)
      await expect(summary).toContainText('₹333')
      await summary.getByRole('button', { name: 'Got it' }).click()
      await expect(summary).not.toContainText('The menu changed since')
    } finally {
      await setDish(token, tikka, { price: tikka.price })
    }
  })

  test('a price that changed before the page was opened is shown at checkout too, not changed silently', async ({ page }) => {
    const { token, dish: tikka } = await dish('Paneer Tikka')
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Paneer Tikka')
    await addToCart(page, 'Butter Naan')
    try {
      await setDish(token, tikka, { price: 333 })
      await goToCheckout(page)
      await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText(`Paneer Tikka is now ₹333 (was ₹${tikka.price})`)
      await page.goto('/menu')
      await expect(page.getByRole('complementary', { name: 'Your cart' })).toContainText('₹333 each')
    } finally {
      await setDish(token, tikka, { price: tikka.price })
    }
  })

  test('a dish that sells out is flagged, blocks the order, and must be removed before checkout', async ({ page }) => {
    const { token, dish: naan } = await dish('Butter Naan')
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Chicken Biryani')
    await addToCart(page, 'Butter Naan')
    try {
      await goToCheckout(page)
      await fillDelivery(page)
      await setDish(token, naan, { active: false })
      await page.getByRole('button', { name: 'Place order' }).click()
      await expect(page.getByRole('alert')).toContainText('The menu changed')
      const summary = page.getByRole('complementary', { name: 'Order summary' })
      await expect(summary).toContainText('Butter Naan is sold out right now')
      await expect(summary).toContainText('Sold out')                    // the line stays visible instead of vanishing
      await expect(summary.getByRole('button', { name: 'Place order' })).toBeDisabled()
      await summary.getByRole('link', { name: 'Go back and remove it' }).click()
      const cart = page.getByRole('complementary', { name: 'Your cart' })
      await expect(cart.getByRole('button', { name: 'Checkout' })).toBeDisabled()
      await cart.getByRole('button', { name: 'Remove Butter Naan' }).click()
      await expect(cart.getByRole('link', { name: 'Checkout' })).toBeVisible()
    } finally {
      await setDish(token, naan, { active: true })
    }
  })

  test('the checkout page marks the field that is wrong and moves focus to it', async ({ page }) => {
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Chicken Biryani')
    await goToCheckout(page)
    await page.getByLabel('Delivery address').fill('short')
    await page.getByLabel('Mobile number').fill('123')
    await page.getByRole('button', { name: 'Place order' }).click()
    await expect(page.getByText('Address must be 10 to 200 characters')).toBeVisible()
    await expect(page.getByText('Enter a 10 digit mobile number')).toBeVisible()
    await expect(page.getByLabel('Delivery address')).toBeFocused()
    await expect(page.getByLabel('Delivery address')).toHaveAttribute('aria-invalid', 'true')
  })

  test('cancelling sends the reason in the request body, not the URL, and the order moves to Past orders', async ({ page }) => {
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Chicken Biryani')
    await goToCheckout(page)
    await fillDelivery(page)
    await page.getByRole('button', { name: 'Place order' }).click()
    await expect(page).toHaveURL(/\/orders$/)
    const cancels: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/cancel')) cancels.push(`${r.method()} ${r.url()}`)
    })
    await page.getByRole('button', { name: /Cancel order FD-/ }).click()
    await page.getByLabel(/Reason/).fill('Ordered by mistake')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel order' }).click()
    await expect.poll(() => cancels.length).toBe(1)
    expect(cancels[0]).toMatch(/^POST .*\/cancel$/)
    expect(cancels[0]).not.toContain('mistake')
    await page.getByRole('button', { name: 'Past orders' }).click()
    await expect(page.getByRole('main')).toContainText('Cancelled by you: Ordered by mistake')
  })

  test('a phone gets a cart button with a count, a "View cart" bar, and a cart page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const c = await newCustomer()
    await signIn(page, c.username, c.password, /\/menu$/)
    await addToCart(page, 'Chicken Biryani')
    await expect(page.getByRole('link', { name: 'Cart, 1 item' })).toBeVisible()
    await page.getByRole('link', { name: /View cart · 1 item/ }).click()
    await expect(page).toHaveURL(/\/cart$/)
    await expect(page.getByRole('heading', { name: 'Your order' })).toBeVisible()
    await page.getByRole('link', { name: 'Checkout' }).click()
    await expect(page).toHaveURL(/\/checkout$/)
  })

  test('the demo accounts are shown in a development build only, and the old template copy is gone', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByText('Demo accounts (development only)')).toBeVisible()   // `npm run dev` is a development build
    await expect(page.getByText('New employee?')).toHaveCount(0)
    await expect(page.getByText('New here?')).toBeVisible()
  })
})

test.describe('safety nets', () => {
  test('the API refuses a request with no token', async () => {
    const res = await fetch('http://localhost:8101/api/menu')
    expect(res.status).toBe(401)
    expect(await adminToken()).toBeTruthy()
  })
})
