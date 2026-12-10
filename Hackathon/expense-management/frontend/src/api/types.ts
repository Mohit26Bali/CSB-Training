export type Role = 'MANAGER' | 'EMPLOYEE'
export type ExpenseStatus = 'PENDING' | 'AWAITING_SECOND' | 'RETURNED' | 'APPROVED' | 'REJECTED' | 'PAID' | 'WITHDRAWN'

export interface Expense {
  id: number
  employeeUsername: string
  employeeName: string
  expenseDate: string
  category: string
  categoryLabel: string
  amount: number
  description: string
  status: ExpenseStatus
  submittedAt: string
  decidedBy: string | null
  decidedAt: string | null
  rejectionReason: string | null
  managerNote: string | null
  firstApprovedBy: string | null
  paidBy: string | null
  paidAt: string | null
  paymentReference: string | null
  hasReceipt: boolean
  receiptRequired: boolean
  possibleDuplicate: boolean
  canEdit: boolean
}

export interface ExpenseInput {
  expenseDate: string
  category: string
  amount: number | null
  description: string
  allowDuplicate: boolean
}

export interface CategoryOption {
  value: string
  label: string
}

export interface StatusSummary {
  pendingCount: number
  pendingAmount: number
  approvedCount: number
  approvedAmount: number
  rejectedCount: number
  rejectedAmount: number
  paidCount: number
  paidAmount: number
  returnedCount: number
}

export interface CategoryTotal {
  category: string
  categoryLabel: string
  count: number
  amount: number
}

export interface ManagerDashboard {
  summary: StatusSummary
  approvedByCategory: CategoryTotal[]
  oldestPendingAt: string | null
  toPayCount: number
  toPayAmount: number
  awaitingSecondCount: number
}

export interface HistoryEntry {
  status: ExpenseStatus
  actor: string
  note: string | null
  at: string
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

export interface ExpenseFilter {
  status?: ExpenseStatus
  category?: string
  search?: string
  page?: number
  size?: number
}
