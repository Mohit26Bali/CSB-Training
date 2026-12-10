import { http } from './client'
import type {
  Agent,
  AuthResponse,
  Complaint,
  ComplaintDetail,
  ComplaintInput,
  ComplaintStatus,
  Meta,
  MineFilter,
  QueueCounts,
  QueueFilter,
  RegisterInput,
  Similar,
  Statistics,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const complaintApi = {
  file: (input: ComplaintInput) => http.post<Complaint>('/complaints', input).then((r) => r.data),
  mine: (filter: MineFilter) => http.get<Complaint[]>('/complaints/my', { params: filter }).then((r) => r.data),
  similar: (category: string) => http.get<Similar>('/complaints/similar', { params: { category } }).then((r) => r.data),
  meta: () => http.get<Meta>('/complaints/meta').then((r) => r.data),
  detail: (id: number) => http.get<ComplaintDetail>(`/complaints/${id}`).then((r) => r.data),
  reply: (id: number, text: string) => http.post<Complaint>(`/complaints/${id}/messages`, { text }).then((r) => r.data),
  withdraw: (id: number, reason: string) => http.post<Complaint>(`/complaints/${id}/withdraw`, { reason: reason || null }).then((r) => r.data),
  confirm: (id: number) => http.post<Complaint>(`/complaints/${id}/confirm`).then((r) => r.data),
  reopen: (id: number, reason: string) => http.post<Complaint>(`/complaints/${id}/reopen`, { reason: reason || null }).then((r) => r.data),
  feedback: (id: number, rating: number, comment: string) => http.post<Complaint>(`/complaints/${id}/feedback`, { rating, comment }).then((r) => r.data),
}

export const agentApi = {
  queue: (filter: QueueFilter) => http.get<Complaint[]>('/agent/complaints', { params: filter }).then((r) => r.data),
  counts: () => http.get<QueueCounts>('/agent/complaints/counts').then((r) => r.data),
  assign: (id: number, assignee: string) => http.put<Complaint>(`/agent/complaints/${id}/assign`, { assignee }).then((r) => r.data),
  setStatus: (id: number, status: ComplaintStatus, note: string, confirmNotMine = false) =>
    http.put<Complaint>(`/agent/complaints/${id}/status`, { status, note: note || null, confirmNotMine }).then((r) => r.data),
  message: (id: number, text: string, internal: boolean) => http.post<Complaint>(`/agent/complaints/${id}/messages`, { text, internal }).then((r) => r.data),
  triage: (id: number, change: { priority?: string; category?: string }) => http.put<Complaint>(`/agent/complaints/${id}/triage`, change).then((r) => r.data),
  agents: () => http.get<Agent[]>('/agent/agents').then((r) => r.data),
  statistics: () => http.get<Statistics>('/agent/statistics').then((r) => r.data),
}
