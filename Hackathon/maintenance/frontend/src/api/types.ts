export type Role = 'RESIDENT' | 'FACILITY_MANAGER'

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

export type RequestStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'CANCELLED'
export type PriorityName = 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY'
export type Aging = 'FRESH' | 'AGING' | 'STALE'
/** What the signed-in resident may do next with a request. */
export type ResidentAction = 'CANCEL' | 'NOTE' | 'CONFIRM' | 'REOPEN'

export interface MaintenanceRequest {
  id: number
  number: string
  category: string
  description: string
  location: string
  priority: PriorityName
  status: RequestStatus
  residentUsername: string
  residentName: string
  technicianId: number | null
  technicianName: string | null
  createdAt: string
  assignedAt: string | null
  startedAt: string | null
  resolvedAt: string | null
  closedAt: string | null
  resolutionNotes: string | null
  ageDays: number
  aging: Aging | null
  allowedNext: RequestStatus[]
  dueAt: string | null
  overdue: boolean
  overdueHours: number
  /** How many residents reported this problem: 1, plus the duplicates linked to it. */
  reports: number
  duplicateOf: string | null
  reopenCount: number
  /** Manager only: the technician's trade differs from the request's category and it was confirmed. */
  tradeMismatch: boolean
  /** Only filled on the response to reporting: how many active requests already covered the same problem there. */
  similarOpen: number
  residentActions: ResidentAction[]
}

export interface RequestInput {
  category: string
  description: string
  location: string
  priority: string
}

export type EventType =
  | 'REPORTED'
  | 'ASSIGNED'
  | 'REASSIGNED'
  | 'STARTED'
  | 'RESOLVED'
  | 'REOPENED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'NOTE'
  | 'DUPLICATE_OF'
  | 'DUPLICATE_FOUND'

export interface RequestEvent {
  id: number
  type: EventType
  at: string
  actorName: string
  actorRole: string
  fromStatus: RequestStatus | null
  toStatus: RequestStatus | null
  fromTechnician: string | null
  toTechnician: string | null
  note: string | null
  internal: boolean
}

export interface Meta {
  categories: string[]
  priorities: PriorityName[]
  statuses: RequestStatus[]
  /** Hours each priority is allowed to take. */
  targetHours: Record<PriorityName, number>
  reopenDays: number
}

export interface SimilarItem {
  number: string
  status: RequestStatus
  description: string
  reports: number
  ageDays: number
}

export interface Similar {
  count: number
  items: SimilarItem[]
}

export interface QueueCounts {
  byStatus: Record<RequestStatus, number>
  needsAttention: number
  overdue: number
}

/** The queue's filters, sort and page: exactly the query parameters the API takes. Anything left out is not sent. */
export interface QueueFilter {
  status?: RequestStatus
  /** true: still being dealt with (open, assigned, in progress); false: finished. */
  active?: boolean
  priority?: PriorityName
  category?: string
  technicianId?: number
  aging?: Aging
  overdue?: boolean
  search?: string
  sort?: 'urgency' | 'oldest' | 'newest' | 'overdue'
  page?: number
  size?: number
}

export interface Technician {
  id: number
  name: string
  trade: string
  phone: string | null
  active: boolean
  activeJobs: number
}

export interface TechnicianInput {
  name: string
  trade: string
  phone: string
}

export interface CategoryStats {
  category: string
  total: number
  active: number
  resolved: number
}

export interface Dashboard {
  open: number
  assigned: number
  inProgress: number
  resolved: number
  closed: number
  cancelled: number
  fresh: number
  aging: number
  stale: number
  emergencies: number
  overdue: number
  averageResolutionHours: number
  byCategory: CategoryStats[]
  technicianLoad: Technician[]
}

/** The error body every endpoint answers with. */
export interface ApiError {
  status: number
  error: string
  message: string
  fieldErrors: Record<string, string>
}
