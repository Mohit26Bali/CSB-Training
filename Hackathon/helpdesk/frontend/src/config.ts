import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'IT Help Desk',
  tagline: 'Tell us what broke, and watch it get fixed.',
  /** SVG path(s), 24x24, for the logo mark (a headset) */
  logo: ['M4 12a8 8 0 0116 0', 'M4 12v3a2 2 0 002 2h1v-5H6a2 2 0 00-2 2z', 'M20 12v3a2 2 0 01-2 2h-1v-5h1a2 2 0 012 2z', 'M17 17v1a3 3 0 01-3 3h-2'],
  roleLabels: { SUPPORT_AGENT: 'Support agent', EMPLOYEE: 'Employee' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { SUPPORT_AGENT: ['/agent'], EMPLOYEE: ['/tickets'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to raise and follow IT tickets',
  registerSubtitle: 'Employee accounts only. Support agents are set up by IT.',
  homePath: { SUPPORT_AGENT: '/agent', EMPLOYEE: '/tickets' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [{ to: '/tickets', label: 'My tickets' }],
    SUPPORT_AGENT: [
      { to: '/agent', label: 'Dashboard', end: true },
      { to: '/agent/queue', label: 'Queue' },
    ],
  } as Record<Role, NavItem[]>,
}
