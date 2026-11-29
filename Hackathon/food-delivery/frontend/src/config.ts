import type { Role } from './api/types'

/** Branding, where each role lands, what it can navigate to, and a few display defaults. */

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Spice Route',
  /** SVG path(s), 24x24, for the logo mark */
  logo: ['M4 11h16a8 8 0 01-16 0z', 'M3 11h18', 'M9 4c0 2 2 2 2 4M13 4c0 2 2 2 2 4'],
  loginSubtitle: 'Your cart and your orders are waiting.',
  registerSubtitle: 'For customers. Restaurant staff are set up by the owner.',
  roleLabels: { RESTAURANT_ADMIN: 'Restaurant', CUSTOMER: 'Customer' } as Record<Role, string>,
  homePath: { RESTAURANT_ADMIN: '/admin', CUSTOMER: '/menu' } as Record<Role, string>,
  nav: {
    CUSTOMER: [
      { to: '/menu', label: 'Menu' },
      { to: '/orders', label: 'My orders' },
    ],
    RESTAURANT_ADMIN: [
      { to: '/admin', label: 'Orders', end: true },
      { to: '/admin/menu', label: 'Menu' },
      { to: '/admin/sales', label: 'Sales' },
    ],
  } as Record<Role, NavItem[]>,
  /** Every path a role may open, so the sign-in page can send someone back to where they were. */
  paths: {
    CUSTOMER: ['/menu', '/cart', '/checkout', '/orders'],
    RESTAURANT_ADMIN: ['/admin'],
  } as Record<Role, string[]>,
  /**
   * How long an open order waits before the kitchen board colours its timer. These are display defaults, NOT a business rule: the
   * restaurant has not said how long is too long, so confirm the numbers with them.
   */
  kitchen: { warnAfterMinutes: 15, lateAfterMinutes: 30 },
}
