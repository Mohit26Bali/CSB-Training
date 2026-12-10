import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Expense Manager',
  tagline: 'Claim it with the receipt, and follow it until it is paid.',
  /** SVG path(s), 24x24, for the logo mark (a receipt) */
  logo: ['M6 3h12v18l-3-2-3 2-3-2-3 2V3z', 'M9 8h6', 'M9 12h6'],
  roleLabels: { MANAGER: 'Manager', EMPLOYEE: 'Employee' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { MANAGER: ['/manager'], EMPLOYEE: ['/expenses'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to claim and follow expenses',
  registerSubtitle: 'Employee accounts only. Managers are set up by finance.',
  homePath: { MANAGER: '/manager', EMPLOYEE: '/expenses' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [{ to: '/expenses', label: 'My claims' }],
    MANAGER: [
      { to: '/manager', label: 'Dashboard', end: true },
      { to: '/manager/review', label: 'Review' },
      { to: '/expenses', label: 'My claims' },
    ],
  } as Record<Role, NavItem[]>,
}
