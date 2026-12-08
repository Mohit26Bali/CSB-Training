import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Hostel Desk',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M3 21V10l9-6 9 6v11', 'M9 21v-6h6v6', 'M3 21h18'],
  tagline: 'Every bed, every room, one board.',
  loginSubtitle: 'Sign in to request a room or manage the hostel.',
  registerSubtitle: 'Student accounts only. Wardens are set up by the hostel office.',
  roleLabels: { HOSTEL_ADMIN: 'Warden', STUDENT: 'Student' } as Record<Role, string>,
  homePath: { HOSTEL_ADMIN: '/admin', STUDENT: '/my-room' } as Record<Role, string>,
  nav: {
    STUDENT: [
      { to: '/my-room', label: 'My room' },
      { to: '/rooms', label: 'Available rooms' },
    ],
    HOSTEL_ADMIN: [
      { to: '/admin', label: 'Board', end: true },
      { to: '/admin/requests', label: 'Requests' },
      { to: '/admin/residents', label: 'Residents' },
      { to: '/admin/rooms', label: 'Rooms' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    STUDENT: ['/my-room', '/rooms'],
    HOSTEL_ADMIN: ['/admin'],
  } as Record<Role, string[]>,
}
