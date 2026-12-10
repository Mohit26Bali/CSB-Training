import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'KitTrack',
  tagline: 'Every laptop and screen, and who has it.',
  /** SVG path(s), 24x24, for the logo mark (a laptop) */
  logo: ['M4 5h16v10H4z', 'M2 19h20', 'M9 15v4m6-4v4'],
  roleLabels: { ASSET_ADMIN: 'Asset admin', EMPLOYEE: 'Employee' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { ASSET_ADMIN: ['/admin'], EMPLOYEE: ['/my-assets', '/history'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to see your equipment',
  registerSubtitle: 'Employee accounts only. IT staff are set up by the administrator.',
  homePath: { ASSET_ADMIN: '/admin', EMPLOYEE: '/my-assets' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [
      { to: '/my-assets', label: 'My equipment' },
      { to: '/history', label: 'History' },
    ],
    ASSET_ADMIN: [
      { to: '/admin', label: 'Dashboard', end: true },
      { to: '/admin/assets', label: 'Assets' },
      { to: '/admin/returns', label: 'Returns' },
      { to: '/admin/people', label: 'People' },
    ],
  } as Record<Role, NavItem[]>,
}
