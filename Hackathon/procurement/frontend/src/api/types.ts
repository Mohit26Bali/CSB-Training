export type Role = 'EMPLOYEE' | 'PROCUREMENT_MANAGER'
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ORDERED' | 'DELIVERED' | 'WITHDRAWN' | 'CANCELLED'

export interface Purchase {
  id: number
  number: string
  employeeUsername: string
  employeeName: string
  itemName: string
  category: string
  categoryLabel: string
  quantity: number
  estimatedUnitCost: number
  estimatedTotal: number
  actualTotal: number | null
  justification: string
  status: RequestStatus
  submittedAt: string
  decidedBy: string | null
  decidedAt: string | null
  rejectionReason: string | null
  closeReason: string | null
  orderReference: string | null
  orderedAt: string | null
  deliveredAt: string | null
}

export interface RequestEvent {
  id: number
  type: string
  actorName: string
  note: string | null
  at: string
}

export interface RequestDetail {
  request: Purchase
  events: RequestEvent[]
}

export interface PurchaseInput {
  itemName: string
  category: string
  quantity: number
  estimatedUnitCost: number
  justification: string
}

export interface CategoryOption {
  value: string
  label: string
}

export interface StatusTotal {
  status: RequestStatus
  count: number
  amount: number
}

export interface CategoryTotal {
  category: string
  categoryLabel: string
  count: number
  amount: number
}

export interface Dashboard {
  byStatus: StatusTotal[]
  monthlyBudget: number
  spentThisMonth: number
  remainingThisMonth: number
  spendByCategory: CategoryTotal[]
  oldestPendingAt: string | null
}

export interface Similar {
  count: number
  items: Purchase[]
}

export interface RequestFilter {
  status?: RequestStatus
  category?: string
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
