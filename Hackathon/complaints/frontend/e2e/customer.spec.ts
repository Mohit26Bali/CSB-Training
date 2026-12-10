import { expect, test } from '@playwright/test'
import { agentToken, api, move, newComplaint, newCustomer, signIn } from './helpers'

test('a wrong password says so, in words, and stays on the form', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Username').fill('aarav.sharma')
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText(/invalid|incorrect|wrong/i)
})

test('register, file with field errors, and be told about a similar one', async ({ page }) => {
  await page.goto('/register')
  const tag = Date.now().toString(36)
  await page.getByLabel('Full name').fill(`New Customer ${tag}`)
  await page.getByLabel('Username').fill(`new.${tag}`)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/complaints$/)

  for (const round of [1, 2]) {
    await page.goto('/complaints')
    await page.getByRole('button', { name: 'New complaint' }).click()
    const d = page.getByRole('dialog')
    if (round === 1) {
      await d.getByRole('button', { name: 'File it' }).click()
      await expect(d.getByText('Subject is required')).toBeVisible()
    }
    await d.getByLabel('What is it about?').selectOption('DELIVERY')
    if (round === 2) await expect(d).toContainText('unfinished complaint about this')
    await d.getByLabel('Subject').fill(`Parcel missing ${round}`)
    await d.getByLabel('What happened?').fill('It never arrived')
    await d.getByRole('button', { name: 'File it' }).click()
    await expect(page).toHaveURL(/\/complaints\/\d+$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Parcel missing ${round}`)
    await expect(page.getByText(/First reply due/)).toBeVisible()
  }
})

test('answer a question, reject a resolution, then confirm and rate', async ({ page }) => {
  const person = await newCustomer()
  const c = await newComplaint(person.token)
  await move(c.id, 'IN_PROGRESS')
  await api('POST', `/agent/complaints/${c.id}/messages`, await agentToken(), { text: 'Secret staff chatter', internal: true })
  await move(c.id, 'WAITING_ON_CUSTOMER', 'What is your flat number?')

  await signIn(page, person.username, person.password, /\/complaints$/)
  const card = page.getByRole('article', { name: `${c.number}, ${c.subject}` })
  await expect(card).toContainText('We need your answer')
  await card.getByRole('link', { name: `Open ${c.number}` }).click()
  const history = page.getByRole('region', { name: 'History' })
  await expect(history).toContainText('What is your flat number?')
  await expect(history).not.toContainText('Secret staff chatter')
  await page.getByLabel('Add a message').fill('Flat 4B')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(history).toContainText('Flat 4B')
  await expect(page.getByText('Being worked on').first()).toBeVisible()

  await move(c.id, 'RESOLVED', 'Sent a replacement')
  await page.reload()
  await page.getByRole('button', { name: 'It is not fixed' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send it back' }).click()
  await expect(page.getByRole('dialog').getByText('Say what is still wrong')).toBeVisible()
  await page.getByRole('dialog').getByLabel('What is still wrong?').fill('Wrong item came')
  await page.getByRole('dialog').getByRole('button', { name: 'Send it back' }).click()
  await expect(page.getByRole('region', { name: 'Resolution' })).toHaveCount(0)

  await move(c.id, 'RESOLVED', 'Sent the right one')
  await page.reload()
  await page.getByRole('button', { name: 'Yes, it is fixed' }).click()
  await expect(page.getByRole('button', { name: 'Yes, it is fixed' })).toHaveCount(0)
  await page.getByLabel('How did we do?').selectOption('5')
  await page.getByRole('button', { name: 'Send rating' }).click()
  await expect(page.getByRole('region', { name: 'Resolution' })).toContainText('Rated 5 of 5')
})

test('an open complaint can be withdrawn, and the agent pages are closed to customers', async ({ page }) => {
  const person = await newCustomer()
  const c = await newComplaint(person.token)
  await signIn(page, person.username, person.password, /\/complaints$/)
  await page.goto(`/complaints/${c.id}`)
  await page.getByRole('button', { name: 'Withdraw it' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw it' }).click()
  await expect(page.getByText('Withdrawn').first()).toBeVisible()
  await expect(page.getByLabel('Add a message')).toHaveCount(0)
  await page.goto('/agent/queue')
  await expect(page).toHaveURL(/\/complaints$/)
})
