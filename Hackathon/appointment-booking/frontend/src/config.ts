import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Slotwise',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z', 'M9 16l2 2 4-4'],
  loginSubtitle: 'Your appointments are waiting.',
  registerSubtitle: 'For customers. Providers are set up by the practice.',
  roleLabels: { SERVICE_PROVIDER: 'Provider', CUSTOMER: 'Customer', ADMIN: 'Administrator' } as Record<Role, string>,
  homePath: { SERVICE_PROVIDER: '/provider', CUSTOMER: '/providers', ADMIN: '/admin' } as Record<Role, string>,
  nav: {
    CUSTOMER: [
      { to: '/providers', label: 'Find a provider' },
      { to: '/appointments', label: 'My appointments' },
    ],
    SERVICE_PROVIDER: [
      { to: '/provider', label: 'Dashboard', end: true },
      { to: '/provider/calendar', label: 'Calendar' },
      { to: '/provider/appointments', label: 'Appointments' },
      { to: '/provider/hours', label: 'Hours' },
      { to: '/provider/profile', label: 'Profile' },
    ],
    ADMIN: [{ to: '/admin', label: 'Providers' }],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    CUSTOMER: ['/providers', '/appointments'],
    SERVICE_PROVIDER: ['/provider'],
    ADMIN: ['/admin'],
  } as Record<Role, string[]>,
}
