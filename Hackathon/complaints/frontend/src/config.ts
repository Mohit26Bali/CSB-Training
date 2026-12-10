import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Complaint Desk',
  tagline: 'Say what went wrong, and follow it until it is right.',
  /** SVG path(s), 24x24, for the logo mark (a speech bubble) */
  logo: ['M4 5h16v11H9l-5 4V5z', 'M8 9h8', 'M8 12h5'],
  roleLabels: { SUPPORT_AGENT: 'Support agent', CUSTOMER: 'Customer' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { SUPPORT_AGENT: ['/agent'], CUSTOMER: ['/complaints'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to file and follow your complaints',
  registerSubtitle: 'Customer accounts only. Support agents are set up by the service team.',
  homePath: { SUPPORT_AGENT: '/agent', CUSTOMER: '/complaints' } as Record<Role, string>,
  nav: {
    CUSTOMER: [{ to: '/complaints', label: 'My complaints' }],
    SUPPORT_AGENT: [
      { to: '/agent', label: 'Statistics', end: true },
      { to: '/agent/queue', label: 'Queue' },
    ],
  } as Record<Role, NavItem[]>,
}
