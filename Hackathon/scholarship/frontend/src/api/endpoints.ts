import { http } from './client'
import type { Application, ApplicationFilter, ApplicationInput, AuthResponse, Program, ProgramInput, RegisterInput, Statistics } from './types'

export const authApi = {
  login: (username: string, password: string) =>
    http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

/** The size every paged list asks for. The server accepts 1 to 100. */
export const PAGE_SIZE = 20

export const programApi = {
  list: () => http.get<Program[]>('/programs').then((r) => r.data),
}

export const applicationApi = {
  apply: (input: ApplicationInput) => http.post<Application>('/applications', input).then((r) => r.data),
  mine: () => http.get<Application[]>('/applications/my').then((r) => r.data),
  withdraw: (id: number, reason: string) =>
    http.post<Application>(`/applications/${id}/withdraw`, { reason: reason.trim() || null }).then((r) => r.data),
}

const programBody = (input: ProgramInput) => ({
  ...input,
  amount: input.amount === '' ? null : Number(input.amount),
  minGpa: input.minGpa === '' ? null : Number(input.minGpa),
  maxFamilyIncome: input.maxFamilyIncome === '' ? null : Number(input.maxFamilyIncome),
  awards: input.awards === '' ? null : Number(input.awards),
})

export const adminApi = {
  programs: () => http.get<Program[]>('/admin/programs').then((r) => r.data),
  createProgram: (input: ProgramInput) => http.post<Program>('/admin/programs', programBody(input)).then((r) => r.data),
  updateProgram: (id: number, input: ProgramInput) => http.put<Program>(`/admin/programs/${id}`, programBody(input)).then((r) => r.data),
  applications: (filter: ApplicationFilter) => http.get<Application[]>('/admin/applications', { params: filter }).then((r) => r.data),
  approve: (id: number, reason: string) =>
    http.put<Application>(`/admin/applications/${id}/approve`, { reason }).then((r) => r.data),
  reject: (id: number, reason: string) =>
    http.put<Application>(`/admin/applications/${id}/reject`, { reason }).then((r) => r.data),
  statistics: () => http.get<Statistics>('/admin/statistics').then((r) => r.data),
}
