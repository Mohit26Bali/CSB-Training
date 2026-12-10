import { http } from './client'
import type {
  AuthResponse,
  Course,
  CourseFilter,
  CourseInput,
  Dashboard,
  Enrollment,
  EnrollmentFilter,
  HistoryEntry,
  MessageResponse,
  RegisterInput,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const courseApi = {
  browse: (filter: CourseFilter) => http.get<Course[]>('/courses', { params: filter }).then((r) => r.data),
  categories: () => http.get<string[]>('/courses/categories').then((r) => r.data),
}

export const enrollmentApi = {
  request: (courseId: number) => http.post<Enrollment>('/enrollments', { courseId }).then((r) => r.data),
  mine: () => http.get<Enrollment[]>('/enrollments/my').then((r) => r.data),
  cancel: (id: number) => http.delete<MessageResponse>(`/enrollments/${id}`).then((r) => r.data),
  history: (id: number) => http.get<HistoryEntry[]>(`/enrollments/${id}/history`).then((r) => r.data),
}

export const adminApi = {
  dashboard: () => http.get<Dashboard>('/admin/dashboard').then((r) => r.data),
  courses: (filter: CourseFilter) => http.get<Course[]>('/admin/courses', { params: filter }).then((r) => r.data),
  createCourse: (input: CourseInput) => http.post<Course>('/admin/courses', input).then((r) => r.data),
  updateCourse: (id: number, input: CourseInput) => http.put<Course>(`/admin/courses/${id}`, input).then((r) => r.data),
  deleteCourse: (id: number) => http.delete<MessageResponse>(`/admin/courses/${id}`).then((r) => r.data),
  roster: (courseId: number) => http.get<Enrollment[]>(`/admin/courses/${courseId}/roster`).then((r) => r.data),
  rejectPending: (courseId: number, reason: string) => http.post<MessageResponse>(`/admin/courses/${courseId}/reject-pending`, { reason }).then((r) => r.data),
  enrollments: (filter: EnrollmentFilter) => http.get<Enrollment[]>('/admin/enrollments', { params: filter }).then((r) => r.data),
  enroll: (courseId: number, username: string) => http.post<Enrollment>('/admin/enrollments', { courseId, username }).then((r) => r.data),
  approve: (id: number) => http.put<Enrollment>(`/admin/enrollments/${id}/approve`).then((r) => r.data),
  reject: (id: number, reason: string) => http.put<Enrollment>(`/admin/enrollments/${id}/reject`, { reason }).then((r) => r.data),
  remove: (id: number, reason: string) => http.put<Enrollment>(`/admin/enrollments/${id}/remove`, { reason }).then((r) => r.data),
  completion: (id: number, completed: boolean) => http.put<Enrollment>(`/admin/enrollments/${id}/completion`, { completed }).then((r) => r.data),
  history: (id: number) => http.get<HistoryEntry[]>(`/admin/enrollments/${id}/history`).then((r) => r.data),
}
