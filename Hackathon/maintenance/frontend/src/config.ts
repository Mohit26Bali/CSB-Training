import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Community Care',
  tagline: 'Report it once. See who is on it. Read what was done.',
  /** SVG path(s), 24x24, for the logo mark (a wrench) */
  logo: ['M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6z'],
  roleLabels: { FACILITY_MANAGER: 'Facility manager', RESIDENT: 'Resident' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { FACILITY_MANAGER: ['/manager'], RESIDENT: ['/requests'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to report and follow maintenance requests',
  registerSubtitle: 'Resident accounts only. Facility managers are set up by the society office.',
  homePath: { FACILITY_MANAGER: '/manager', RESIDENT: '/requests' } as Record<Role, string>,
  nav: {
    RESIDENT: [{ to: '/requests', label: 'My requests' }],
    FACILITY_MANAGER: [
      { to: '/manager', label: 'Dashboard', end: true },
      { to: '/manager/requests', label: 'Requests' },
      { to: '/manager/technicians', label: 'Technicians' },
    ],
  } as Record<Role, NavItem[]>,
}
