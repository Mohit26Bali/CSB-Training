import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Visitor Pass',
  tagline: 'Expected at the door, known at the desk.',
  /** SVG path(s), 24x24, for the logo mark (a badge) */
  logo: ['M4 5h16v14H4z', 'M9 11a2 2 0 104 0 2 2 0 00-4 0', 'M7 17c.6-1.7 2-2.5 4-2.5s3.4.8 4 2.5'],
  roleLabels: { SECURITY_ADMIN: 'Security', EMPLOYEE: 'Employee' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { SECURITY_ADMIN: ['/gate'], EMPLOYEE: ['/invitations'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to invite visitors or run the gate',
  registerSubtitle: 'Employee accounts only. Security officers are set up by the facilities team.',
  homePath: { SECURITY_ADMIN: '/gate', EMPLOYEE: '/invitations' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [{ to: '/invitations', label: 'My visitors' }],
    SECURITY_ADMIN: [
      { to: '/gate', label: 'Gate', end: true },
      { to: '/gate/reports', label: 'Daily report' },
    ],
  } as Record<Role, NavItem[]>,
}
