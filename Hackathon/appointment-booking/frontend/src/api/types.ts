export type Role = 'CUSTOMER' | 'SERVICE_PROVIDER' | 'ADMIN'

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

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED' | 'NO_SHOW'

export interface Provider {
  id: number
  name: string
  title: string
  description: string | null
  location: string | null
  freeSlots: number
  nextFree: string | null
  noticeHours: number
}

export interface ProfileInput {
  title: string
  description: string
  location: string
  noticeHours: string | number
}

/** status is AVAILABLE or the status of the live appointment holding the slot. */
export interface Slot {
  id: number
  providerId: number
  providerName: string
  start: string
  end: string
  minutes: number
  status: 'AVAILABLE' | 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW'
  appointmentId: number | null
  customerName: string | null
  reason: string | null
}

export interface SlotInput {
  date: string
  startTime: string
  minutes: string | number
}

export interface BulkInput {
  date: string
  fromTime: string
  toTime: string
  minutes: string | number
}

export interface Appointment {
  id: number
  number: string
  slotId: number
  providerId: number
  providerName: string
  providerTitle: string
  location: string | null
  customerName: string
  customerUsername: string
  start: string
  end: string
  minutes: number
  status: AppointmentStatus
  reason: string | null
  createdAt: string
  confirmedAt: string | null
  confirmedBy: string | null
  cancelledAt: string | null
  cancelledBy: string | null
  cancelReason: string | null
  phase: 'UPCOMING' | 'NOW' | 'PAST'
  canCancel: boolean
  canConfirm: boolean
  expiresAt: string | null
  /** the provider proposed a new time and the customer has not answered */
  awaitingCustomer: boolean
  lateCancel: boolean
  noticeHours: number
  cancelIsLate: boolean
  canReschedule: boolean
  canAccept: boolean
  canRecordOutcome: boolean
}

export interface NoticeList {
  unread: number
  items: { id: number; message: string; appointmentId: number | null; createdAt: string; read: boolean }[]
}

export interface Hour {
  dayOfWeek: number
  fromTime: string
  toTime: string
  minutes: number
}

export interface BlockedDay {
  id: number
  date: string
  reason: string
  cancelled: number
}

export interface AdminProvider {
  id: number
  username: string
  name: string
  title: string
  location: string | null
  enabled: boolean
  upcoming: number
}

export interface NewProvider {
  username: string
  fullname: string
  password: string
  title: string
  location: string
}

export interface Dashboard {
  todayAppointments: number
  pending: number
  upcomingConfirmed: number
  freeSlotsWeek: number
  bookedSlotsWeek: number
  utilisationPercent: number
  days: { date: string; slots: number; booked: number }[]
  next: Appointment[]
}
