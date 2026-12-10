import { http } from './client'
import type {
  AuthResponse,
  Dashboard,
  Job,
  JobInput,
  ListFilter,
  Referral,
  ReferralDetail,
  ReferralInput,
  ReferralStatus,
  RegisterInput,
  StatusCount,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const jobApi = {
  open: (filter: ListFilter) => http.get<Job[]>('/jobs', { params: filter }).then((r) => r.data),
  skills: () => http.get<string[]>('/jobs/skills').then((r) => r.data),
}

export const referralApi = {
  refer: (input: ReferralInput) => http.post<Referral>('/referrals', input).then((r) => r.data),
  mine: (filter: ListFilter) => http.get<Referral[]>('/referrals/my', { params: filter }).then((r) => r.data),
  summary: () => http.get<StatusCount[]>('/referrals/my/summary').then((r) => r.data),
  detail: (id: number) => http.get<ReferralDetail>(`/referrals/${id}`).then((r) => r.data),
  withdraw: (id: number, reason: string) => http.post<Referral>(`/referrals/${id}/withdraw`, { reason: reason || null }).then((r) => r.data),
  upload: (id: number, file: File) =>
    http.post<Referral>(`/referrals/${id}/resume`, file, { params: { name: file.name }, headers: { 'Content-Type': 'application/octet-stream' } }).then((r) => r.data),
  resume: (id: number) => http.get<Blob>(`/referrals/${id}/resume`, { responseType: 'blob' }).then((r) => r.data),
}

export const recruiterApi = {
  referrals: (filter: ListFilter) => http.get<Referral[]>('/recruiter/referrals', { params: filter }).then((r) => r.data),
  detail: (id: number) => http.get<ReferralDetail>(`/recruiter/referrals/${id}`).then((r) => r.data),
  resume: (id: number) => http.get<Blob>(`/recruiter/referrals/${id}/resume`, { responseType: 'blob' }).then((r) => r.data),
  move: (id: number, status: ReferralStatus, note: string, privateNote: string) =>
    http.put<Referral>(`/recruiter/referrals/${id}/status`, { status, note: note || null, privateNote: privateNote || null }).then((r) => r.data),
  jobs: (filter: ListFilter) => http.get<Job[]>('/recruiter/jobs', { params: filter }).then((r) => r.data),
  create: (input: JobInput) => http.post<Job>('/recruiter/jobs', input).then((r) => r.data),
  update: (id: number, input: JobInput) => http.put<Job>(`/recruiter/jobs/${id}`, input).then((r) => r.data),
  publish: (id: number) => http.put<Job>(`/recruiter/jobs/${id}/publish`).then((r) => r.data),
  close: (id: number) => http.put<Job>(`/recruiter/jobs/${id}/close`).then((r) => r.data),
  dashboard: () => http.get<Dashboard>('/recruiter/dashboard').then((r) => r.data),
}
