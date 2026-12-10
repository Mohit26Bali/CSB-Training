import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Procurement Portal',
  tagline: 'Ask for what your team needs, and follow it to your desk.',
  /** SVG path(s), 24x24, for the logo mark (a trolley) */
  logo: ['M3 3h2l.4 2m0 0L7 13h10l3-8H5.4z', 'M9 19.5a1 1 0 100 .01M17 19.5a1 1 0 100 .01'],
  roleLabels: { PROCUREMENT_MANAGER: 'Procurement manager', EMPLOYEE: 'Employee' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { PROCUREMENT_MANAGER: ['/manager'], EMPLOYEE: ['/requests'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to request and track purchases',
  registerSubtitle: 'Employee accounts only. Procurement managers are set up by Finance.',
  homePath: { PROCUREMENT_MANAGER: '/manager', EMPLOYEE: '/requests' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [{ to: '/requests', label: 'My requests' }],
    PROCUREMENT_MANAGER: [
      { to: '/manager', label: 'Dashboard', end: true },
      { to: '/manager/review', label: 'Review' },
    ],
  } as Record<Role, NavItem[]>,
}
