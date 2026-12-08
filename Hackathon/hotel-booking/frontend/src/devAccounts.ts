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
  { label: 'hotel admin', username: 'hoteladmin', password: 'admin123' },
  { label: 'guest with bookings in every state', username: 'aarav.sharma', password: 'customer123' },
]
