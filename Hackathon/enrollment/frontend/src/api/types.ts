export type Role = 'ADMIN' | 'EMPLOYEE'
export type EnrollmentStatus = 'PENDING' | 'WAITLISTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED' | 'ABSENT'

export interface Course {
  id: number
  title: string
  description: string | null
  category: string
  imageUrl: string | null
  capacity: number
  active: boolean
  approvedCount: number
  pendingCount: number
  waitlistCount: number
  startDate: string | null
  enrollmentDeadline: string | null
  open: boolean
}

export interface CourseInput {
  title: string
  description: string
  category: string
  imageUrl: string
  capacity: number
  active: boolean
  startDate: string | null
  enrollmentDeadline: string | null
}

export interface Enrollment {
  id: number
  courseId: number
  courseTitle: string
  employeeUsername: string
  employeeName: string
  status: EnrollmentStatus
  requestedAt: string
  decidedBy: string | null
  decidedAt: string | null
  reason: string | null
  waitlistPosition: number | null
  courseStartDate: string | null
  canCancel: boolean
}

export interface HistoryEntry {
  status: EnrollmentStatus
  actor: string
  note: string | null
  at: string
}

export interface AuthResponse {
  token: string
  expiresIn: number
  username: string
  fullname: string
  role: Role
}

export interface Dashboard {
  totalCourses: number
  activeCourses: number
  totalEmployees: number
  pending: number
  approved: number
  rejected: number
  waitlisted: number
  completed: number
  courses: Course[]
}

export interface MessageResponse {
  message: string
}

export interface RegisterInput {
  username: string
  password: string
  fullname: string
}

export interface CourseFilter {
  search?: string
  category?: string
  page?: number
  size?: number
}

export interface EnrollmentFilter {
  status?: EnrollmentStatus
  courseId?: number
  search?: string
  page?: number
  size?: number
}
