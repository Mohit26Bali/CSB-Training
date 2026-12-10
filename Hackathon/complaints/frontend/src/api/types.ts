export type Role = 'CUSTOMER' | 'SUPPORT_AGENT'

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

export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_CUSTOMER' | 'RESOLVED' | 'CLOSED' | 'WITHDRAWN'
export type PriorityName = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
export type CustomerAction = 'REPLY' | 'WITHDRAW' | 'CONFIRM' | 'REOPEN' | 'RATE'

export interface Complaint {
  id: number
  number: string
  subject: string
  description: string
  category: string
  priority: PriorityName
  status: ComplaintStatus
  customerUsername: string
  customerName: string
  assigneeUsername: string | null
  assigneeName: string | null
  createdAt: string
  updatedAt: string | null
  resolvedAt: string | null
  closedAt: string | null
  resolution: string | null
  rating: number | null
  feedback: string | null
  ageDays: number
  allowedNext: ComplaintStatus[]
  canRate: boolean
  responseDueAt: string | null
  resolutionDueAt: string | null
  firstRespondedAt: string | null
  overdue: boolean
  reopenUntil: string | null
  customerActions: CustomerAction[]
}

export interface TimelineEvent {
  id: number
  type: 'FILED' | 'ASSIGNED' | 'STATUS_CHANGED' | 'FEEDBACK' | 'REPLY' | 'NOTE' | 'TRIAGED'
  status: ComplaintStatus | null
  note: string | null
  actorName: string
  actorRole: Role
  createdAt: string
}

export interface ComplaintDetail {
  complaint: Complaint
  timeline: TimelineEvent[]
}

export interface ComplaintInput {
  subject: string
  description: string
  category: string
  priority: string
}

export interface Meta {
  categories: string[]
  priorities: PriorityName[]
}

export interface Agent {
  username: string
  fullname: string
  activeComplaints: number
}

export interface Similar {
  count: number
  items: Complaint[]
}

export interface QueueCounts {
  byStatus: Partial<Record<ComplaintStatus, number>>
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

export interface DayCount {
  date: string
  filed: number
  resolved: number
}

export interface Statistics {
  total: number
  open: number
  inProgress: number
  resolved: number
  closed: number
  unassigned: number
  mine: number
  waitingOverThreeDays: number
  resolutionRatePercent: number
  averageResolutionHours: number
  averageRating: number
  ratings: number
  byCategory: Count[]
  activeByPriority: Count[]
  lastSevenDays: DayCount[]
  waitingOnCustomer: number
  withdrawn: number
  overdue: number
}

export interface QueueFilter {
  status?: ComplaintStatus
  active?: boolean
  priority?: PriorityName
  category?: string
  assignee?: string
  overdue?: boolean
  search?: string
  page?: number
  size?: number
}

export interface MineFilter {
  status?: ComplaintStatus
  search?: string
  page?: number
  size?: number
}
