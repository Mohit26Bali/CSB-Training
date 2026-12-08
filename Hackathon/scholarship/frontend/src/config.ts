import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Scholarship Portal',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M22 10L12 5 2 10l10 5 10-5z', 'M6 12v5c3 2.5 9 2.5 12 0v-5'],
  tagline: 'Every decision, with its reason.',
  loginSubtitle: 'Sign in to apply and follow your applications.',
  registerSubtitle: 'Student accounts only. Administrators are set up by the scholarship office.',
  roleLabels: { SCHOLARSHIP_ADMIN: 'Administrator', STUDENT: 'Student' } as Record<Role, string>,
  homePath: { SCHOLARSHIP_ADMIN: '/admin', STUDENT: '/programs' } as Record<Role, string>,
  nav: {
    STUDENT: [
      { to: '/programs', label: 'Scholarships' },
      { to: '/applications', label: 'My applications' },
    ],
    SCHOLARSHIP_ADMIN: [
      { to: '/admin', label: 'Overview', end: true },
      { to: '/admin/applications', label: 'Review' },
      { to: '/admin/programs', label: 'Scholarships' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    STUDENT: ['/programs', '/applications'],
    SCHOLARSHIP_ADMIN: ['/admin'],
  } as Record<Role, string[]>,
}
