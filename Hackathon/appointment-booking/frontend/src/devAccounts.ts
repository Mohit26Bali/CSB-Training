/**
 * The demo accounts the backend seeds when it runs with the `dev` profile. Only the development sign-in page imports this, behind
 * `import.meta.env.DEV`, so a production build drops it: the published passwords never reach a deployed bundle.
 */
export interface DemoAccount {
  label: string
  username: string
  password: string
}

export const devAccounts: DemoAccount[] = [
  { label: 'provider (Dr. Neha Mehta)', username: 'dr.mehta', password: 'provider123' },
  { label: 'customer with appointments', username: 'aarav.sharma', password: 'customer123' },
  { label: 'administrator', username: 'admin', password: 'admin123' },
]
