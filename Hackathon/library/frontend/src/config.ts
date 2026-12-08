import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Library Desk',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2V5z', 'M18 19v2H6', 'M9 7h6'],
  loginSubtitle: 'Sign in to reserve books and track your loans.',
  registerSubtitle: 'Member accounts only. Librarians are set up by the library office.',
  roleLabels: { LIBRARIAN: 'Librarian', MEMBER: 'Member' } as Record<Role, string>,
  homePath: { LIBRARIAN: '/desk', MEMBER: '/catalogue' } as Record<Role, string>,
  nav: {
    MEMBER: [
      { to: '/catalogue', label: 'Catalogue' },
      { to: '/shelf', label: 'My shelf' },
    ],
    LIBRARIAN: [
      { to: '/desk', label: 'Desk', end: true },
      { to: '/desk/loans', label: 'Reservations and loans' },
      { to: '/desk/books', label: 'Books' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    MEMBER: ['/catalogue', '/shelf'],
    LIBRARIAN: ['/desk'],
  } as Record<Role, string[]>,
}
