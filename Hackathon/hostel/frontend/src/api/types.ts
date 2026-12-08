export type Role = 'STUDENT' | 'HOSTEL_ADMIN'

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

export type RoomType = 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'DORMITORY'
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export interface Room {
  id: number
  number: string
  floor: number
  type: RoomType
  capacity: number
  occupied: number
  bedsLeft: number
  active: boolean
  /** names, for the warden only */
  occupants: string[]
}

export interface RoomInput {
  number: string
  floor: number | ''
  type: string
  capacity: number | ''
  /** left out of an edit that does not touch it, so a closed room stays closed */
  active?: boolean
}

export interface RoomRequest {
  id: number
  studentUsername: string
  studentName: string
  preferredType: RoomType | null
  note: string | null
  status: RequestStatus
  /** 1-based place on the waiting list, only while pending */
  queuePosition: number | null
  createdAt: string
  /** the warden who decided, or the student who cancelled */
  decidedBy: string | null
  decidedAt: string | null
  decisionReason: string | null
  roomNumber: string | null
  roomType: RoomType | null
  /** how many earlier requests were passed over when this one was approved */
  skippedAhead: number
  /** the room given is not the type the student asked for */
  typeDiffers: boolean
}

export interface Allocation {
  id: number
  roomId: number
  roomNumber: string
  floor: number
  roomType: RoomType
  studentUsername: string
  studentName: string
  allocatedAt: string
  allocatedBy: string
  vacatedAt: string | null
  active: boolean
  vacatedBy: string | null
  vacateReason: string | null
  /** the room number the student came from, when this stay began with a move */
  movedFrom: string | null
}

export interface TypeOccupancy {
  type: RoomType
  rooms: number
  beds: number
  occupied: number
}

export interface Dashboard {
  rooms: number
  beds: number
  occupied: number
  free: number
  occupancyPercent: number
  pendingRequests: number
  fullRooms: number
  byType: TypeOccupancy[]
  closedRooms: number
  residentsInClosedRooms: number
  oldestPendingAt: string | null
}
