import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Referral Portal',
  tagline: 'Know someone good? Put their name forward and see how it goes.',
  /** SVG path(s), 24x24, for the logo mark (two people) */
  logo: ['M16 11a4 4 0 100-8 4 4 0 000 8z', 'M3 21v-1a6 6 0 0112 0v1', 'M17 14.5a5 5 0 014 4.5v2'],
  roleLabels: { RECRUITER: 'Recruiter', EMPLOYEE: 'Employee' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { RECRUITER: ['/recruiter'], EMPLOYEE: ['/jobs', '/referrals'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to refer candidates and follow their progress',
  registerSubtitle: 'Employee accounts only. Recruiters are set up by the People team.',
  homePath: { RECRUITER: '/recruiter', EMPLOYEE: '/jobs' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [
      { to: '/jobs', label: 'Open roles' },
      { to: '/referrals', label: 'My referrals' },
    ],
    RECRUITER: [
      { to: '/recruiter', label: 'Dashboard', end: true },
      { to: '/recruiter/referrals', label: 'Referrals' },
      { to: '/recruiter/jobs', label: 'Jobs' },
    ],
  } as Record<Role, NavItem[]>,
}
