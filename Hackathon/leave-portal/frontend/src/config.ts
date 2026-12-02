import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Leave Portal',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M8 2v4M16 2v4M3 10h18', 'M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z'],
  loginSubtitle: 'Sign in to manage your leave.',
  registerSubtitle: 'Employee accounts only. Managers are set up by HR.',
  roleLabels: { MANAGER: 'Manager', EMPLOYEE: 'Employee' } as Record<Role, string>,
  homePath: { MANAGER: '/manager/review', EMPLOYEE: '/leave' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [{ to: '/leave', label: 'My leave' }],
    MANAGER: [
      { to: '/manager/review', label: 'Review requests' },
      { to: '/manager/calendar', label: 'Team calendar' },
      { to: '/leave', label: 'My leave' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    EMPLOYEE: ['/leave'],
    MANAGER: ['/manager', '/leave'],
  } as Record<Role, string[]>,
}
