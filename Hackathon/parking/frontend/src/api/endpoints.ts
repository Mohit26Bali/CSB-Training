import { http } from './client'
import type { Allocation, AuthResponse, Dashboard, ParkingRequest, RegisterInput, RequestStatus, Slot, SlotInput } from './types'

export const authApi = {
  login: (username: string, password: string) =>
    http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

/** The size every paged list asks for. The server accepts 1 to 100. */
export const PAGE_SIZE = 20

export const employeeApi = {
  freeSlots: (floor?: number) => http.get<Slot[]>('/slots', { params: { floor } }).then((r) => r.data),
  floors: () => http.get<number[]>('/slots/floors').then((r) => r.data),
  ask: (vehicleNumber: string, preferredFloor: number | '', note: string) =>
    http.post<ParkingRequest>('/parking/requests', { vehicleNumber, preferredFloor: preferredFloor === '' ? null : Number(preferredFloor), note }).then((r) => r.data),
  myRequests: () => http.get<ParkingRequest[]>('/parking/requests/my').then((r) => r.data),
  cancel: (id: number, reason: string) =>
    http.post<ParkingRequest>(`/parking/requests/${id}/cancel`, { reason: reason.trim() || null }).then((r) => r.data),
  /** 204 (no slot yet) comes back as an empty string */
  allocation: () => http.get<Allocation | ''>('/parking/allocation/my').then((r) => (r.data === '' ? null : r.data)),
  history: () => http.get<Allocation[]>('/parking/allocations/my').then((r) => r.data),
}

const slotBody = (input: SlotInput) => ({ ...input, floor: input.floor === '' ? null : Number(input.floor) })

export interface SlotQuery {
  floor?: number
  status?: string
  search?: string
  page?: number
  size?: number
}

export const adminApi = {
  slots: (query: SlotQuery = {}) => http.get<Slot[]>('/admin/slots', { params: query }).then((r) => r.data),
  createSlot: (input: SlotInput) => http.post<Slot>('/admin/slots', slotBody(input)).then((r) => r.data),
  updateSlot: (id: number, input: SlotInput) => http.put<Slot>(`/admin/slots/${id}`, slotBody(input)).then((r) => r.data),
  requests: (query: { status?: RequestStatus; search?: string; page?: number; size?: number } = {}) =>
    http.get<ParkingRequest[]>('/admin/requests', { params: query }).then((r) => r.data),
  approve: (id: number, slotId: number, allowReserved: boolean) =>
    http.put<ParkingRequest>(`/admin/requests/${id}/approve`, { slotId, allowReserved }).then((r) => r.data),
  reject: (id: number, reason: string) => http.put<ParkingRequest>(`/admin/requests/${id}/reject`, { reason }).then((r) => r.data),
  allocations: (query: { activeOnly: boolean; search?: string; slotId?: number; page?: number; size?: number }) =>
    http.get<Allocation[]>('/admin/allocations', { params: query }).then((r) => r.data),
  release: (id: number, reason: string) =>
    http.put<Allocation>(`/admin/allocations/${id}/release`, { reason: reason.trim() || null }).then((r) => r.data),
  move: (id: number, slotId: number, allowReserved: boolean, reason: string) =>
    http.put<Allocation>(`/admin/allocations/${id}/move`, { slotId, allowReserved, reason: reason.trim() || null }).then((r) => r.data),
  dashboard: () => http.get<Dashboard>('/admin/dashboard').then((r) => r.data),
}
