import { http } from './client'
import type { AuthResponse, Balance, Leave, LeaveFilter, LeaveInput, RegisterInput, TypeOption } from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

/** Page size for the "show more" lists (the server allows 1 to 100). */
export const PAGE_SIZE = 20

export const leaveApi = {
  types: () => http.get<TypeOption[]>('/leave/types').then((r) => r.data),
  /** The server accepts last year to next year. */
  balance: (year: number) => http.get<Balance[]>('/leave/balance', { params: { year } }).then((r) => r.data),
  submit: (input: LeaveInput) => http.post<Leave>('/leave', { ...input, startDate: input.startDate || null, endDate: input.endDate || null }).then((r) => r.data),
  mine: (filter: LeaveFilter, page: number, size: number) => http.get<Leave[]>('/leave/my', { params: { ...filter, page, size } }).then((r) => r.data),
  cancel: (id: number) => http.delete<Leave>(`/leave/${id}`).then((r) => r.data),
}

export const managerApi = {
  list: (filter: LeaveFilter, page: number, size: number) => http.get<Leave[]>('/manager/leave', { params: { ...filter, page, size } }).then((r) => r.data),
  summary: () => http.get<{ pending: number }>('/manager/leave/summary').then((r) => r.data),
  approve: (id: number, note?: string) => http.put<Leave>(`/manager/leave/${id}/approve`, { note }).then((r) => r.data),
  reject: (id: number, note?: string) => http.put<Leave>(`/manager/leave/${id}/reject`, { note }).then((r) => r.data),
  calendar: (month: string) => http.get<Leave[]>('/manager/leave/calendar', { params: { month } }).then((r) => r.data),
}
