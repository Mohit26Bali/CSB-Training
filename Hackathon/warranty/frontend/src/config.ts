import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Warranty Claims',
  tagline: 'Keep the receipt here, and follow the repair.',
  /** SVG path(s), 24x24, for the logo mark (a shield) */
  logo: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z', 'M9 12l2 2 4-4'],
  roleLabels: { SERVICE_AGENT: 'Service agent', CUSTOMER: 'Customer' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { SERVICE_AGENT: ['/agent'], CUSTOMER: ['/products', '/claims'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to manage your products and claims',
  registerSubtitle: 'Customer accounts only. Service agents are set up by the service centre.',
  homePath: { SERVICE_AGENT: '/agent', CUSTOMER: '/products' } as Record<Role, string>,
  nav: {
    CUSTOMER: [
      { to: '/products', label: 'My products' },
      { to: '/claims', label: 'My claims' },
    ],
    SERVICE_AGENT: [
      { to: '/agent', label: 'Claims queue', end: true },
      { to: '/agent/serials', label: 'Serial numbers' },
    ],
  } as Record<Role, NavItem[]>,
}
