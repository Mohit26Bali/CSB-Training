export type Role = 'EMPLOYEE' | 'SUPPORT_AGENT'
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_EMPLOYEE' | 'RESOLVED' | 'CLOSED' | 'CANCELLED'
export type PriorityName = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type SlaState = 'ON_TRACK' | 'AT_RISK' | 'BREACHED' | 'PAUSED' | 'MET' | 'MISSED'
export type EmployeeAction = 'CANCEL' | 'CONFIRM' | 'REOPEN'

export interface Ticket {
  id: number
  number: string
  title: string
  description: string
  category: string
  priority: PriorityName
  status: TicketStatus
  requesterUsername: string
  requesterName: string
  assigneeUsername: string | null
  assigneeName: string | null
  createdAt: string
  updatedAt: string | null
  dueAt: string
  resolvedAt: string | null
  closedAt: string | null
  resolution: string | null
  slaState: SlaState
  hoursLeft: number
  allowedNext: TicketStatus[]
  commentCount: number
  reopenUntil: string | null
  employeeActions: EmployeeAction[]
}

export interface Comment {
  id: number
  authorUsername: string
  authorName: string
  authorRole: Role
  body: string
  internal: boolean
  createdAt: string
}

export interface TicketEvent {
  id: number
  type: string
  actorName: string
  actorRole: Role
  note: string | null
  at: string
}

export interface Attachment {
  id: number
  fileName: string
  contentType: string
  size: number
  addedBy: string
  addedAt: string
}

export interface TicketDetail {
  ticket: Ticket
  comments: Comment[]
  events: TicketEvent[]
  attachments: Attachment[]
}

export interface TicketInput {
  title: string
  description: string
  category: string
  priority: string
}

export interface Meta {
  categories: string[]
  priorities: { name: PriorityName; slaHours: number }[]
}

export interface Agent {
  username: string
  fullname: string
  activeTickets: number
}

export interface Similar {
  count: number
  items: Ticket[]
}

export interface QueueCounts {
  byStatus: Partial<Record<TicketStatus, number>>
  total: number
  active: number
  overdue: number
  mine: number
  unassigned: number
}

export interface Count {
  name: string
  count: number
}

export interface AgentDashboard {
  open: number
  inProgress: number
  resolved: number
  closed: number
  unassigned: number
  mine: number
  breached: number
  atRisk: number
  averageResolutionHours: number
  activeByPriority: Count[]
  byCategory: Count[]
}

export interface AuthResponse {
  token: string
  expiresIn: number
  username: string
  fullname: string
  role: Role
}

export interface RegisterInput {
  username: string
  password: string
  fullname: string
}

export interface QueueFilter {
  status?: TicketStatus
  active?: boolean
  priority?: PriorityName
  assignee?: string
  overdue?: boolean
  search?: string
  page?: number
  size?: number
}

export interface MineFilter {
  status?: TicketStatus
  search?: string
  page?: number
  size?: number
}
