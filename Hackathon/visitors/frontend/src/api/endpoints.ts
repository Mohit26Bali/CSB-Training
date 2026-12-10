import { http } from './client'
import type {
  AuthResponse,
  HostOption,
  IdType,
  ListFilter,
  MySummary,
  RegisterInput,
  Stats,
  Visit,
  VisitDetail,
  VisitInput,
  WalkInInput,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const visitApi = {
  invite: (input: VisitInput) => http.post<Visit>('/visitors', input).then((r) => r.data),
  update: (id: number, input: VisitInput) => http.put<Visit>(`/visitors/${id}`, input).then((r) => r.data),
  cancel: (id: number) => http.delete<Visit>(`/visitors/${id}`).then((r) => r.data),
  mine: (filter: ListFilter) => http.get<Visit[]>('/visitors/my', { params: filter }).then((r) => r.data),
  summary: () => http.get<MySummary>('/visitors/my/summary').then((r) => r.data),
  arrivals: () => http.get<Visit[]>('/visitors/arrivals').then((r) => r.data),
  detail: (id: number) => http.get<VisitDetail>(`/visitors/${id}`).then((r) => r.data),
}

export const gateApi = {
  list: (filter: ListFilter) => http.get<Visit[]>('/security/visitors', { params: filter }).then((r) => r.data),
  detail: (id: number) => http.get<VisitDetail>(`/security/visitors/${id}`).then((r) => r.data),
  overstays: () => http.get<Visit[]>('/security/overstays').then((r) => r.data),
  hosts: (search: string) => http.get<HostOption[]>('/security/hosts', { params: { search } }).then((r) => r.data),
  byPass: (code: string) => http.get<Visit>(`/security/pass/${encodeURIComponent(code)}`).then((r) => r.data),
  walkIn: (input: WalkInInput) => http.post<Visit>('/security/visitors', input).then((r) => r.data),
  checkIn: (id: number, idType: IdType | null, idLast4: string) =>
    http.put<Visit>(`/security/visitors/${id}/check-in`, { idType, idLast4: idLast4 || null }).then((r) => r.data),
  checkOut: (id: number, note: string) => http.put<Visit>(`/security/visitors/${id}/check-out`, { note: note || null }).then((r) => r.data),
  refuse: (id: number, reason: string) => http.put<Visit>(`/security/visitors/${id}/refuse`, { reason }).then((r) => r.data),
  undo: (id: number) => http.put<Visit>(`/security/visitors/${id}/undo-check-in`).then((r) => r.data),
  stats: () => http.get<Stats>('/security/stats').then((r) => r.data),
}
