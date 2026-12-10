export type Role = 'EMPLOYEE' | 'RECRUITER'
export type JobStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED'
export type ReferralStatus = 'SUBMITTED' | 'SCREENING' | 'INTERVIEW' | 'SELECTED' | 'REJECTED' | 'WITHDRAWN'

export interface Job {
  id: number
  title: string
  department: string
  location: string
  description: string
  skills: string[]
  status: JobStatus
  createdBy: string
  createdAt: string
  publishedAt: string | null
  referralCount: number
  openings: number
  hired: number
}

export interface JobInput {
  title: string
  department: string
  location: string
  description: string
  skills: string[]
  openings: number
}

export interface Referral {
  id: number
  number: string
  jobId: number
  jobTitle: string
  jobDepartment: string
  referrerUsername: string
  referrerName: string
  candidateName: string
  candidateEmail: string
  candidatePhone: string | null
  resumeUrl: string | null
  resumeFile: string | null
  notes: string | null
  status: ReferralStatus
  allowedNext: ReferralStatus[]
  submittedAt: string
  consentAt: string | null
  updatedAt: string | null
  statusNote: string | null
}

export interface ReferralEvent {
  id: number
  status: ReferralStatus
  actorName: string
  message: string | null
  privateNote: string | null
  at: string
}

export interface OtherReferral {
  id: number
  number: string
  jobTitle: string
  status: ReferralStatus
}

export interface ReferralDetail {
  referral: Referral
  events: ReferralEvent[]
  otherReferrals: OtherReferral[]
}

export interface ReferralInput {
  jobId: number
  candidateName: string
  candidateEmail: string
  candidatePhone: string
  resumeUrl: string
  notes: string
  candidateConsent: boolean
}

export interface StatusCount {
  status: ReferralStatus
  count: number
}

export interface JobStats {
  jobId: number
  title: string
  department: string
  jobStatus: JobStatus
  total: number
  inProgress: number
  selected: number
  rejected: number
}

export interface Dashboard {
  openJobs: number
  totalReferrals: number
  hires: number
  byStatus: StatusCount[]
  byJob: JobStats[]
}

export interface ListFilter {
  status?: string
  jobId?: number
  skill?: string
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
