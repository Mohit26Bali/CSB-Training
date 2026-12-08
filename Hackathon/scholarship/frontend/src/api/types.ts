export type Role = 'STUDENT' | 'SCHOLARSHIP_ADMIN'
export type ApplicationStatus = 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'

export interface Program {
  id: number
  name: string
  description: string | null
  amount: number
  deadline: string
  minGpa: number
  maxFamilyIncome: number
  active: boolean
  open: boolean
  applicationCount: number
  approvedCount: number
  /** how many awards can be given; null means no limit */
  awards: number | null
  awardsLeft: number | null
  /** from the first application on, the minimum CGPA and the income ceiling cannot change */
  criteriaLocked: boolean
  /** the signed-in student's own application */
  myStatus: ApplicationStatus | null
  myApplicationId: number | null
}

export interface ProgramInput {
  name: string
  description: string
  amount: number | ''
  deadline: string
  minGpa: number | ''
  maxFamilyIncome: number | ''
  active: boolean
  awards: number | ''
}

export interface Application {
  id: number
  programId: number
  programName: string
  programAmount: number
  studentUsername: string
  studentName: string
  gpa: number
  annualFamilyIncome: number
  course: string
  yearOfStudy: number
  statement: string
  eligibilityScore: number
  meetsCriteria: boolean
  status: ApplicationStatus
  submittedAt: string
  decidedBy: string | null
  decidedAt: string | null
  decisionReason: string | null
  /** approved although it did not meet the criteria */
  belowCriteria: boolean
  /** what was promised when it was approved */
  awardedAmount: number | null
  withdrawnAt: string | null
  withdrawReason: string | null
  withdrawals: number
}

/** A blank number is sent as null, so the server says it is required instead of reading it as zero. */
export interface ApplicationInput {
  programId: number
  gpa: number | null
  annualFamilyIncome: number | null
  course: string
  yearOfStudy: number | null
  statement: string
}

export interface ProgramStats {
  programId: number
  name: string
  total: number
  submitted: number
  approved: number
  rejected: number
  averageScore: number
  awardedAmount: number
  withdrawn: number
  awards: number | null
}

export interface Statistics {
  totalApplications: number
  submitted: number
  approved: number
  rejected: number
  approvalRate: number
  totalAwarded: number
  byProgram: ProgramStats[]
  withdrawn: number
  oldestWaitingAt: string | null
}

export type ApplicationSort = 'newest' | 'oldest' | 'score'

export interface ApplicationFilter {
  programId?: number
  status?: ApplicationStatus
  search?: string
  sort?: ApplicationSort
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
