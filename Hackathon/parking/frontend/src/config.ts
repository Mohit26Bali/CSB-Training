import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'ParkEasy',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M5 3h8a5 5 0 010 10H9v8', 'M5 3v18'],
  tagline: 'Every bay, every floor, one map.',
  loginSubtitle: 'Sign in to find and manage your parking slot.',
  registerSubtitle: 'Employee accounts only. Parking admins are set up by facilities.',
  roleLabels: { PARKING_ADMIN: 'Parking admin', EMPLOYEE: 'Employee' } as Record<Role, string>,
  homePath: { PARKING_ADMIN: '/admin', EMPLOYEE: '/my-parking' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [
      { to: '/my-parking', label: 'My parking' },
      { to: '/slots', label: 'Free slots' },
    ],
    PARKING_ADMIN: [
      { to: '/admin', label: 'Lot', end: true },
      { to: '/admin/requests', label: 'Requests' },
      { to: '/admin/allocations', label: 'Allocations' },
      { to: '/admin/slots', label: 'Slots' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    EMPLOYEE: ['/my-parking', '/slots'],
    PARKING_ADMIN: ['/admin'],
  } as Record<Role, string[]>,
}
