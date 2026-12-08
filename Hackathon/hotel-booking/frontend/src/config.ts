import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Grand Stay',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M3 21V8l9-5 9 5v13', 'M9 21v-6h6v6', 'M3 21h18', 'M12 9v2'],
  loginSubtitle: 'Sign in to book rooms and manage your stays.',
  registerSubtitle: 'Guest accounts only. Hotel staff are set up by the manager.',
  roleLabels: { HOTEL_ADMIN: 'Hotel admin', CUSTOMER: 'Guest' } as Record<Role, string>,
  homePath: { HOTEL_ADMIN: '/admin', CUSTOMER: '/rooms' } as Record<Role, string>,
  nav: {
    CUSTOMER: [
      { to: '/rooms', label: 'Find a room' },
      { to: '/bookings', label: 'My bookings' },
    ],
    HOTEL_ADMIN: [
      { to: '/admin', label: 'Dashboard', end: true },
      { to: '/admin/bookings', label: 'Bookings' },
      { to: '/admin/calendar', label: 'Calendar' },
      { to: '/admin/rooms', label: 'Rooms' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    CUSTOMER: ['/rooms', '/bookings'],
    HOTEL_ADMIN: ['/admin'],
  } as Record<Role, string[]>,
}
