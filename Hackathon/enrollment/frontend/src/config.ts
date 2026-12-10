import type { Role } from './api/types'

/** Everything that makes this app different from the other hackathon apps: its name, where each role lands and what it can navigate to. */
export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export const config = {
  appName: 'Course Enrollment',
  tagline: 'Find a course, ask for a seat, and know where you stand.',
  /** SVG path(s), 24x24, for the logo mark (a mortarboard) */
  logo: ['M12 4l9 4-9 4-9-4 9-4z', 'M7 10.5V15c0 1.4 2.2 3 5 3s5-1.6 5-3v-4.5', 'M21 8v6'],
  roleLabels: { ADMIN: 'Administrator', EMPLOYEE: 'Employee' } as Record<Role, string>,
  /** The pages each role may open, so a sign-in only goes back to a page that role can use. */
  paths: { ADMIN: ['/admin'], EMPLOYEE: ['/courses', '/my-enrollments'] } as Record<Role, string[]>,
  loginSubtitle: 'Sign in to see courses and your seats',
  registerSubtitle: 'Employee accounts only. Administrators are set up by the training team.',
  homePath: { ADMIN: '/admin', EMPLOYEE: '/courses' } as Record<Role, string>,
  nav: {
    EMPLOYEE: [
      { to: '/courses', label: 'Courses' },
      { to: '/my-enrollments', label: 'My enrollments' },
    ],
    ADMIN: [
      { to: '/admin', label: 'Dashboard', end: true },
      { to: '/admin/courses', label: 'Courses' },
      { to: '/admin/requests', label: 'Requests' },
    ],
  } as Record<Role, NavItem[]>,
}
