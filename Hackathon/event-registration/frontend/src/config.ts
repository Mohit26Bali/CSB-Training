import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Event Hub',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M8 3v3M16 3v3M4 8h16', 'M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z', 'M9 14l2 2 4-4'],
  tagline: 'What is on, and where you stand.',
  loginSubtitle: 'Sign in to register for events.',
  registerSubtitle: 'Employee accounts only. Event admins are set up by the events team.',
  roleLabels: { EVENT_ADMIN: 'Event admin', EMPLOYEE: 'Employee' } as Record<Role, string>,
  homePath: { EVENT_ADMIN: '/admin', EMPLOYEE: '/events' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [
      { to: '/events', label: 'Upcoming events' },
      { to: '/registrations', label: 'My registrations' },
    ],
    EVENT_ADMIN: [
      { to: '/admin', label: 'Dashboard', end: true },
      { to: '/admin/events', label: 'Events' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    EMPLOYEE: ['/events', '/registrations'],
    EVENT_ADMIN: ['/admin'],
  } as Record<Role, string[]>,
}
