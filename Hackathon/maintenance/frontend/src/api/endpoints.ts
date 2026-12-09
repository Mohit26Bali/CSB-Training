import { http } from './client'
import type {
  AuthResponse,
  Dashboard,
  MaintenanceRequest,
  Meta,
  QueueCounts,
  QueueFilter,
  RegisterInput,
  RequestEvent,
  RequestInput,
  RequestStatus,
  Similar,
  Technician,
  TechnicianInput,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const requestApi = {
  raise: (input: RequestInput) => http.post<MaintenanceRequest>('/requests', input).then((r) => r.data),
  mine: (params: { status?: RequestStatus; search?: string; page?: number; size?: number }) =>
    http.get<MaintenanceRequest[]>('/requests/my', { params }).then((r) => r.data),
  get: (id: number) => http.get<MaintenanceRequest>(`/requests/${id}`).then((r) => r.data),
  events: (id: number) => http.get<RequestEvent[]>(`/requests/${id}/events`).then((r) => r.data),
  similar: (category: string, location: string) => http.get<Similar>('/requests/similar', { params: { category, location } }).then((r) => r.data),
  meta: () => http.get<Meta>('/requests/meta').then((r) => r.data),
  cancel: (id: number, reason?: string) => http.post<MaintenanceRequest>(`/requests/${id}/cancel`, { reason }).then((r) => r.data),
  note: (id: number, text: string) => http.post<MaintenanceRequest>(`/requests/${id}/notes`, { text }).then((r) => r.data),
  confirm: (id: number) => http.post<MaintenanceRequest>(`/requests/${id}/confirm`).then((r) => r.data),
  reopen: (id: number, reason: string) => http.post<MaintenanceRequest>(`/requests/${id}/reopen`, { reason }).then((r) => r.data),
}

export const managerApi = {
  queue: (filter: QueueFilter) => http.get<MaintenanceRequest[]>('/manager/requests', { params: filter }).then((r) => r.data),
  counts: () => http.get<QueueCounts>('/manager/requests/counts').then((r) => r.data),
  assign: (id: number, technicianId: number, allowTradeMismatch: boolean) =>
    http.put<MaintenanceRequest>(`/manager/requests/${id}/assign`, { technicianId, allowTradeMismatch }).then((r) => r.data),
  setStatus: (id: number, status: RequestStatus, notes?: string) => http.put<MaintenanceRequest>(`/manager/requests/${id}/status`, { status, notes }).then((r) => r.data),
  note: (id: number, text: string, internal: boolean) => http.post<MaintenanceRequest>(`/manager/requests/${id}/notes`, { text, internal }).then((r) => r.data),
  duplicateOf: (id: number, originalId: number) => http.put<MaintenanceRequest>(`/manager/requests/${id}/duplicate-of/${originalId}`).then((r) => r.data),
  technicians: () => http.get<Technician[]>('/manager/technicians').then((r) => r.data),
  addTechnician: (input: TechnicianInput) => http.post<Technician>('/manager/technicians', input).then((r) => r.data),
  updateTechnician: (id: number, input: TechnicianInput) => http.put<Technician>(`/manager/technicians/${id}`, input).then((r) => r.data),
  setActive: (id: number, value: boolean) => http.put<Technician>(`/manager/technicians/${id}/active`, null, { params: { value } }).then((r) => r.data),
  dashboard: () => http.get<Dashboard>('/manager/dashboard').then((r) => r.data),
}
