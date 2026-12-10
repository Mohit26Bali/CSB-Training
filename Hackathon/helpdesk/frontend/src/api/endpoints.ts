import { http } from './client'
import type {
  Agent,
  AgentDashboard,
  AuthResponse,
  Meta,
  MineFilter,
  QueueCounts,
  QueueFilter,
  RegisterInput,
  Similar,
  Ticket,
  TicketDetail,
  TicketInput,
  TicketStatus,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const ticketApi = {
  raise: (input: TicketInput) => http.post<Ticket>('/tickets', input).then((r) => r.data),
  mine: (filter: MineFilter) => http.get<Ticket[]>('/tickets/my', { params: filter }).then((r) => r.data),
  similar: (category: string) => http.get<Similar>('/tickets/similar', { params: { category } }).then((r) => r.data),
  meta: () => http.get<Meta>('/tickets/meta').then((r) => r.data),
  detail: (id: number) => http.get<TicketDetail>(`/tickets/${id}`).then((r) => r.data),
  comment: (id: number, body: string, internal: boolean) => http.post(`/tickets/${id}/comments`, { body, internal }).then((r) => r.data),
  cancel: (id: number, reason: string) => http.post<Ticket>(`/tickets/${id}/cancel`, { reason: reason || null }).then((r) => r.data),
  confirm: (id: number) => http.post<Ticket>(`/tickets/${id}/confirm`).then((r) => r.data),
  reopen: (id: number, reason: string) => http.post<Ticket>(`/tickets/${id}/reopen`, { reason: reason || null }).then((r) => r.data),
  attach: (id: number, file: File) =>
    http.post<TicketDetail>(`/tickets/${id}/attachments`, file, { params: { name: file.name }, headers: { 'Content-Type': 'application/octet-stream' } }).then((r) => r.data),
  file: (id: number, attachmentId: number) => http.get<Blob>(`/tickets/${id}/attachments/${attachmentId}`, { responseType: 'blob' }).then((r) => r.data),
}

export const agentApi = {
  queue: (filter: QueueFilter) => http.get<Ticket[]>('/agent/tickets', { params: filter }).then((r) => r.data),
  counts: () => http.get<QueueCounts>('/agent/tickets/counts').then((r) => r.data),
  assign: (id: number, assignee: string) => http.put<Ticket>(`/agent/tickets/${id}/assign`, { assignee }).then((r) => r.data),
  setStatus: (id: number, status: TicketStatus, note: string, confirmNotMine = false) =>
    http.put<Ticket>(`/agent/tickets/${id}/status`, { status, note: note || null, confirmNotMine }).then((r) => r.data),
  triage: (id: number, change: { priority?: string; category?: string }) => http.put<Ticket>(`/agent/tickets/${id}/triage`, change).then((r) => r.data),
  agents: () => http.get<Agent[]>('/agent/agents').then((r) => r.data),
  dashboard: () => http.get<AgentDashboard>('/agent/dashboard').then((r) => r.data),
}
