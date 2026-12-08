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
  { label: 'parking admin', username: 'parkadmin', password: 'admin123' },
  { label: 'employee with no slot yet', username: 'aarav.sharma', password: 'employee123' },
  { label: 'employee who has a slot', username: 'diya.patel', password: 'employee123' },
]
