export type Role = 'EMPLOYEE' | 'EVENT_ADMIN'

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

export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED'
export type RegistrationStatus = 'CONFIRMED' | 'WAITLISTED' | 'CANCELLED'

export interface EventItem {
  id: number
  title: string
  category: string
  venue: string
  description: string
  startsAt: string
  endsAt: string
  capacity: number
  status: EventStatus
  confirmed: number
  waitlisted: number
  spotsLeft: number
  past: boolean
  myStatus: RegistrationStatus | null
  myRegistrationId: number | null
  /** titles of other events the caller holds a seat at that overlap this one */
  clashesWith: string[]
  cancelReason: string | null
  /** where and when a moved event used to be */
  previousStartsAt: string | null
  previousVenue: string | null
  changedAt: string | null
}

export interface EventInput {
  title: string
  category: string
  venue: string
  description: string
  startsAt: string
  endsAt: string
  capacity: number | ''
}

export interface Registration {
  id: number
  eventId: number
  eventTitle: string
  eventCategory: string
  venue: string
  startsAt: string
  endsAt: string
  eventStatus: EventStatus
  username: string
  fullname: string
  status: RegistrationStatus
  waitlistPosition: number | null
  registeredAt: string
  /** when a seat came from the waitlist */
  promotedAt: string | null
  cancelledBy: string | null
  cancelReason: string | null
  cancelledAt: string | null
  /** an admin ended it: the event was cancelled, or the person was removed */
  cancelledByOrganiser: boolean
  eventCancelReason: string | null
  previousStartsAt: string | null
  previousVenue: string | null
  changedAt: string | null
}

export interface EventStats {
  id: number
  title: string
  category: string
  startsAt: string
  status: EventStatus
  capacity: number
  confirmed: number
  waitlisted: number
  fillPercent: number
}

export interface Dashboard {
  totalEvents: number
  upcomingPublished: number
  confirmedSeats: number
  waitlisted: number
  events: EventStats[]
  fullEvents: number
  drafts: number
  startingThisWeek: number
}
