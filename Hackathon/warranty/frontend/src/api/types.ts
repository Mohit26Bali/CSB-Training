export type Role = 'CUSTOMER' | 'SERVICE_AGENT'
export type ClaimStatus = 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'IN_REPAIR' | 'COMPLETED' | 'REJECTED' | 'WITHDRAWN'
export type ClaimPriority = 'LOW' | 'MEDIUM' | 'HIGH'
export type RepairOutcome = 'REPAIRED' | 'REPLACED' | 'NO_FAULT_FOUND'

export interface Product {
  id: number
  name: string
  brand: string
  category: string
  categoryLabel: string
  serialNumber: string
  purchaseDate: string
  warrantyMonths: number
  warrantyEnd: string
  warrantyActive: boolean
  daysLeft: number
  expiringSoon: boolean
  hasActiveClaim: boolean
  receiptFile: string | null
  editable: boolean
}

export interface ProductInput {
  name: string
  brand: string
  category: string
  serialNumber: string
  purchaseDate: string
  warrantyMonths: number
}

export interface Claim {
  id: number
  number: string
  productId: number
  productName: string
  brand: string
  category: string
  categoryLabel: string
  serialNumber: string
  purchaseDate: string
  warrantyMonths: number
  warrantyEnd: string
  receiptFile: string | null
  customerName: string
  issueDescription: string
  priority: ClaimPriority
  status: ClaimStatus
  createdAt: string
  decidedByName: string | null
  rejectionReason: string | null
  outcome: RepairOutcome | null
  resolutionNote: string | null
}

export interface ClaimEvent {
  id: number
  type: string
  actorName: string
  byAgent: boolean
  message: string | null
  at: string
}

export interface ClaimDetail {
  claim: Claim
  events: ClaimEvent[]
  earlierClaims: Claim[]
}

export interface SerialHolder {
  id: number
  name: string
  brand: string
  serialNumber: string
  ownerName: string
  removable: boolean
}

export interface CategoryOption {
  value: string
  label: string
}

export interface StatusCount {
  status: ClaimStatus
  count: number
}

export interface ListFilter {
  status?: ClaimStatus
  priority?: ClaimPriority
  search?: string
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
