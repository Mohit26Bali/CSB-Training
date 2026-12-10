import { http } from './client'
import type {
  AdminProvider,
  Appointment,
  AppointmentStatus,
  AuthResponse,
  BlockedDay,
  BulkInput,
  Dashboard,
  Hour,
  NewProvider,
  NoticeList,
  ProfileInput,
  Provider,
  RegisterInput,
  Slot,
  SlotInput,
} from './types'

export const authApi = {
  login: (username: string, password: string) =>
    http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

/** Page size for the "show more" lists (the server allows 1 to 100). */
export const PAGE_SIZE = 20

export const customerApi = {
  providers: (search?: string) => http.get<Provider[]>('/providers', { params: { search: search || undefined } }).then((r) => r.data),
  slots: (providerId: number, from: string, days: number) =>
    http.get<Slot[]>(`/providers/${providerId}/slots`, { params: { from, days } }).then((r) => r.data),
  /** Booking a slot you already hold returns your appointment, so a repeated request is safe. */
  book: (slotId: number, reason: string) => http.post<Appointment>('/appointments', { slotId, reason: reason || null }).then((r) => r.data),
  mine: (scope: 'upcoming' | 'previous', page?: number, size?: number) =>
    http.get<Appointment[]>('/appointments/my', { params: { scope, page, size } }).then((r) => r.data),
  cancel: (id: number, reason?: string) => http.post<Appointment>(`/appointments/${id}/cancel`, { reason: reason || null }).then((r) => r.data),
  reschedule: (id: number, slotId: number) => http.post<Appointment>(`/appointments/${id}/reschedule`, { slotId }).then((r) => r.data),
  accept: (id: number) => http.post<Appointment>(`/appointments/${id}/accept`).then((r) => r.data),
}

export interface AppointmentQuery {
  status?: AppointmentStatus
  date?: string
  search?: string
  page?: number
  size?: number
}

const orNull = (v: string | number) => (v === '' ? null : v)

function singleBody(input: SlotInput) {
  return { date: orNull(input.date), startTime: orNull(input.startTime), minutes: input.minutes === '' ? null : Number(input.minutes) }
}

function bulkBody(input: BulkInput) {
  return { date: orNull(input.date), fromTime: orNull(input.fromTime), toTime: orNull(input.toTime), minutes: input.minutes === '' ? null : Number(input.minutes) }
}

export const providerApi = {
  slots: (from: string, days: number) => http.get<Slot[]>('/provider/slots', { params: { from, days } }).then((r) => r.data),
  createSlot: (input: SlotInput) => http.post<Slot>('/provider/slots', singleBody(input)).then((r) => r.data),
  createBulk: (input: BulkInput) => http.post<Slot[]>('/provider/slots/bulk', bulkBody(input)).then((r) => r.data),
  closeSlot: (id: number) => http.delete(`/provider/slots/${id}`).then(() => undefined),
  appointments: ({ status, date, search, page, size }: AppointmentQuery = {}) =>
    http.get<Appointment[]>('/provider/appointments', { params: { status, date: date || undefined, search: search || undefined, page, size } }).then((r) => r.data),
  confirm: (id: number) => http.put<Appointment>(`/provider/appointments/${id}/confirm`).then((r) => r.data),
  cancel: (id: number, reason: string) => http.put<Appointment>(`/provider/appointments/${id}/cancel`, { reason }).then((r) => r.data),
  profile: () => http.get<Provider>('/provider/profile').then((r) => r.data),
  updateProfile: (input: ProfileInput) =>
    http.put<Provider>('/provider/profile', { ...input, noticeHours: input.noticeHours === '' ? null : Number(input.noticeHours) }).then((r) => r.data),
  reschedule: (id: number, slotId: number) => http.put<Appointment>(`/provider/appointments/${id}/reschedule`, { slotId }).then((r) => r.data),
  outcome: (id: number, outcome: 'COMPLETED' | 'NO_SHOW') => http.put<Appointment>(`/provider/appointments/${id}/outcome`, { outcome }).then((r) => r.data),
  hours: () => http.get<Hour[]>('/provider/hours').then((r) => r.data),
  saveHours: (hours: Hour[]) => http.put<Hour[]>('/provider/hours', { hours }).then((r) => r.data),
  generate: (weeks: number) => http.post<{ created: number; skipped: number }>('/provider/hours/generate', { weeks }).then((r) => r.data),
  blocked: () => http.get<BlockedDay[]>('/provider/blocked').then((r) => r.data),
  block: (date: string, reason: string) => http.post<BlockedDay>('/provider/blocked', { date: date || null, reason }).then((r) => r.data),
  unblock: (id: number) => http.delete(`/provider/blocked/${id}`).then(() => undefined),
  dashboard: () => http.get<Dashboard>('/provider/dashboard').then((r) => r.data),
}

export const noticeApi = {
  latest: () => http.get<NoticeList>('/notices').then((r) => r.data),
  markRead: () => http.post('/notices/read').then(() => undefined),
}

export const adminApi = {
  providers: () => http.get<AdminProvider[]>('/admin/providers').then((r) => r.data),
  create: (input: NewProvider) => http.post<AdminProvider>('/admin/providers', input).then((r) => r.data),
  setEnabled: (id: number, enabled: boolean) => http.put<AdminProvider>(`/admin/providers/${id}/enabled`, { enabled }).then((r) => r.data),
  slots: (id: number, from: string, days: number) => http.get<Slot[]>(`/admin/providers/${id}/slots`, { params: { from, days } }).then((r) => r.data),
  createSlot: (id: number, input: SlotInput) => http.post<Slot>(`/admin/providers/${id}/slots`, singleBody(input)).then((r) => r.data),
  createBulk: (id: number, input: BulkInput) => http.post<Slot[]>(`/admin/providers/${id}/slots/bulk`, bulkBody(input)).then((r) => r.data),
  closeSlot: (id: number, slotId: number) => http.delete(`/admin/providers/${id}/slots/${slotId}`).then(() => undefined),
}
