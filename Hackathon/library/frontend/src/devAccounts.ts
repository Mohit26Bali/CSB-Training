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
  { label: 'librarian', username: 'librarian', password: 'librarian123' },
  { label: 'member with an overdue book', username: 'aarav.sharma', password: 'member123' },
  { label: 'member', username: 'diya.patel', password: 'member123' },
]
