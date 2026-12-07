import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'AutoCare',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.4 2.4-2.1-.6-.6-2.1 2.1-2.7z'],
  loginSubtitle: 'Sign in to book and follow your services.',
  registerSubtitle: 'Customer accounts only. Workshop staff are set up by the manager.',
  roleLabels: { SERVICE_ADMIN: 'Service admin', CUSTOMER: 'Customer' } as Record<Role, string>,
  homePath: { SERVICE_ADMIN: '/admin', CUSTOMER: '/services' } as Record<Role, string>,
  nav: {
    CUSTOMER: [
      { to: '/services', label: 'My services' },
      { to: '/book', label: 'Book a service' },
      { to: '/vehicles', label: 'My vehicles' },
    ],
    SERVICE_ADMIN: [
      { to: '/admin', label: 'Dashboard', end: true },
      { to: '/admin/schedule', label: 'Schedule' },
      { to: '/admin/vehicles', label: 'Vehicles' },
      { to: '/admin/services', label: 'Services' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    CUSTOMER: ['/services', '/book', '/vehicles'],
    SERVICE_ADMIN: ['/admin'],
  } as Record<Role, string[]>,
}
