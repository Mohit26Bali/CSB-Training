export type Role = 'EMPLOYEE' | 'SECURITY_ADMIN'
export type VisitStatus = 'EXPECTED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'REFUSED'
export type IdType = 'AADHAAR' | 'PAN' | 'PASSPORT' | 'DRIVING_LICENCE' | 'VOTER_ID' | 'OTHER'

export interface Visit {
  id: number
  passCode: string
  visitorName: string
  phone: string
  company: string | null
  purpose: string
  expectedDate: string
  expectedTime: string | null
  status: VisitStatus
  hostUsername: string
  hostName: string
  checkedInAt: string | null
  checkedOutAt: string | null
  lapsed: boolean
  dueToday: boolean
  canCheckIn: boolean
  canCheckOut: boolean
  canCancel: boolean
  minutesInside: number | null
  walkIn: boolean
  closeReason: string | null
  idType: IdType | null
  idLast4: string | null
  overstayed: boolean
}

export interface VisitEvent {
  id: number
  type: string
  actorName: string
  note: string | null
  at: string
}

export interface VisitDetail {
  visit: Visit
  events: VisitEvent[]
}

export interface VisitInput {
  visitorName: string
  phone: string
  company: string
  purpose: string
  expectedDate: string
  expectedTime: string | null
}

export interface WalkInInput {
  visitorName: string
  phone: string
  company: string
  purpose: string
  hostUsername: string
  idType: IdType | null
  idLast4: string
}

export interface HostOption {
  username: string
  fullname: string
}

export interface MySummary {
  upcoming: number
  today: number
  history: number
  all: number
  inside: number
}

export interface Stats {
  date: string
  expectedToday: number
  notYetArrived: number
  insideNow: number
  checkedOutToday: number
  cancelledToday: number
  upcomingNextSevenDays: number
  noShowsYesterday: number
  averageVisitMinutes: number
  lastSevenDays: { date: string; expected: number; arrived: number }[]
  busiestHostsToday: { host: string; visitors: number }[]
  overstayed: number
  refusedToday: number
}

export interface ListFilter {
  status?: VisitStatus
  search?: string
  date?: string
  when?: string
  page?: number
  size?: number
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
