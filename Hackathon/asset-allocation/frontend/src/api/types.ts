export type Role = 'EMPLOYEE' | 'ASSET_ADMIN'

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

export type Category = 'LAPTOP' | 'MONITOR' | 'PHONE' | 'TABLET' | 'ACCESSORY' | 'OTHER'
export type Condition = 'NEW' | 'GOOD' | 'FAIR' | 'POOR'
export type AssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'RETURN_REQUESTED' | 'IN_REPAIR' | 'RETIRED' | 'LOST'
export type AssignmentStatus = 'ASSIGNED' | 'RETURN_REQUESTED' | 'RETURNED' | 'TRANSFERRED' | 'CANCELLED' | 'LOST'

export interface Asset {
  id: number
  assetTag: string
  serialNumber: string
  name: string
  category: Category
  brand: string | null
  model: string | null
  purchaseDate: string | null
  purchasePrice: number | null
  condition: Condition
  status: AssetStatus
  notes: string | null
  assignmentId: number | null
  holderName: string | null
  holderUsername: string | null
  heldSince: string | null
}

export interface AssetInput {
  assetTag: string
  serialNumber: string
  name: string
  category: string
  brand: string
  model: string
  purchaseDate: string
  purchasePrice: string
  condition: string
  notes: string
}

export interface Assignment {
  id: number
  assetId: number
  assetTag: string
  assetName: string
  category: Category
  serialNumber: string
  employeeName: string
  employeeUsername: string
  assignedAt: string
  assignedBy: string
  dueDate: string | null
  conditionOut: Condition
  note: string | null
  status: AssignmentStatus
  returnRequestedAt: string | null
  returnNote: string | null
  returnedAt: string | null
  receivedBy: string | null
  conditionIn: Condition | null
  receiveNote: string | null
  overdue: boolean
  canRequestReturn: boolean
  canWithdrawReturn: boolean
  canCancel: boolean
  directCheckIn: boolean
  employeeActive: boolean
}

export interface AssetEvent {
  id: number
  type: string
  actor: string
  at: string
  detail: string | null
}

export interface Employee {
  id: number
  username: string
  fullname: string
  activeAssets: number
  enabled: boolean
}

export interface AssetCounts {
  total: number
  byStatus: Partial<Record<AssetStatus, number>>
}

export interface Dashboard {
  totalAssets: number
  available: number
  assigned: number
  returnRequests: number
  inRepair: number
  retired: number
  overdue: number
  poorCondition: number
  assetValue: number
  byCategory: { key: string; count: number }[]
  byStatus: { key: string; count: number }[]
  oldestRequests: Assignment[]
  lost: number
  leaversHolding: number
}

export interface Meta {
  categories: Category[]
  conditions: Condition[]
}

export interface AssetFilter {
  status?: string
  category?: string
  search?: string
  sort?: string
  page?: number
  size?: number
}

export interface AssignmentFilter {
  status?: string
  overdue?: boolean
  search?: string
  page?: number
  size?: number
}
