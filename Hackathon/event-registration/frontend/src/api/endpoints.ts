import { http } from './client'
import type { AuthResponse, Dashboard, EventInput, EventItem, EventStatus, Registration, RegisterInput } from './types'

export const authApi = {
  login: (username: string, password: string) =>
    http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

/** The size every paged list asks for. The server accepts 1 to 100. */
export const PAGE_SIZE = 20

export const eventApi = {
  upcoming: (query: { search?: string; category?: string; page?: number; size?: number } = {}) =>
    http.get<EventItem[]>('/events', { params: query }).then((r) => r.data),
  categories: () => http.get<string[]>('/events/categories').then((r) => r.data),
}

export const registrationApi = {
  register: (eventId: number, joinWaitlist: boolean, allowOverlap: boolean) =>
    http.post<Registration>('/registrations', { eventId, joinWaitlist, allowOverlap }).then((r) => r.data),
  mine: (query: { scope?: 'upcoming' | 'past'; page?: number; size?: number } = {}) =>
    http.get<Registration[]>('/registrations/my', { params: query }).then((r) => r.data),
  cancel: (id: number, reason: string) =>
    http.post<Registration>(`/registrations/${id}/cancel`, { reason: reason.trim() || null }).then((r) => r.data),
}

/** The form keeps the datetime-local text; seconds are added so the server reads it as a local date and time. */
const body = (input: EventInput) => ({
  ...input,
  startsAt: withSeconds(input.startsAt),
  endsAt: withSeconds(input.endsAt),
  capacity: input.capacity === '' ? null : Number(input.capacity),
})

function withSeconds(value: string): string {
  return value && value.length === 16 ? `${value}:00` : value
}

export const adminApi = {
  events: (query: { status?: EventStatus; search?: string; page?: number; size?: number } = {}) =>
    http.get<EventItem[]>('/admin/events', { params: query }).then((r) => r.data),
  event: (id: number) => http.get<EventItem>(`/admin/events/${id}`).then((r) => r.data),
  create: (input: EventInput) => http.post<EventItem>('/admin/events', body(input)).then((r) => r.data),
  update: (id: number, input: EventInput) => http.put<EventItem>(`/admin/events/${id}`, body(input)).then((r) => r.data),
  publish: (id: number) => http.put<EventItem>(`/admin/events/${id}/publish`).then((r) => r.data),
  cancel: (id: number, reason: string) =>
    http.post<EventItem>(`/admin/events/${id}/cancel`, { reason: reason.trim() || null }).then((r) => r.data),
  participants: (id: number, query: { search?: string; page?: number; size?: number } = {}) =>
    http.get<Registration[]>(`/admin/events/${id}/participants`, { params: query }).then((r) => r.data),
  remove: (registrationId: number, reason: string) =>
    http.post<Registration>(`/admin/registrations/${registrationId}/remove`, { reason }).then((r) => r.data),
  dashboard: () => http.get<Dashboard>('/admin/dashboard').then((r) => r.data),
}
