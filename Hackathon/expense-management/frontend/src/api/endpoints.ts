import { http } from './client'
import type { AuthResponse, CategoryOption, Expense, ExpenseFilter, ExpenseInput, HistoryEntry, ManagerDashboard, RegisterInput, StatusSummary } from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const expenseApi = {
  categories: () => http.get<CategoryOption[]>('/expenses/categories').then((r) => r.data),
  mine: (filter: ExpenseFilter) => http.get<Expense[]>('/expenses/my', { params: filter }).then((r) => r.data),
  summary: () => http.get<StatusSummary>('/expenses/my/summary').then((r) => r.data),
  submit: (input: ExpenseInput) => http.post<Expense>('/expenses', input).then((r) => r.data),
  edit: (id: number, input: ExpenseInput) => http.put<Expense>(`/expenses/${id}`, input).then((r) => r.data),
  withdraw: (id: number) => http.post<Expense>(`/expenses/${id}/withdraw`).then((r) => r.data),
  attach: (id: number, file: File) =>
    http.put<Expense>(`/expenses/${id}/receipt`, file, { params: { name: file.name }, headers: { 'Content-Type': file.type || 'application/octet-stream' } }).then((r) => r.data),
}

export const managerApi = {
  list: (filter: ExpenseFilter) => http.get<Expense[]>('/manager/expenses', { params: filter }).then((r) => r.data),
  approve: (id: number) => http.put<Expense>(`/manager/expenses/${id}/approve`).then((r) => r.data),
  reject: (id: number, reason: string) => http.put<Expense>(`/manager/expenses/${id}/reject`, { reason }).then((r) => r.data),
  sendBack: (id: number, note: string) => http.put<Expense>(`/manager/expenses/${id}/return`, { note }).then((r) => r.data),
  pay: (ids: number[], reference: string) => http.post<Expense[]>('/manager/payments', { ids, reference }).then((r) => r.data),
  dashboard: () => http.get<ManagerDashboard>('/manager/dashboard').then((r) => r.data),
  export: (from: string, to: string) => http.get<Blob>('/manager/expenses/export', { params: { from, to }, responseType: 'blob' }).then((r) => r.data),
}

/** A claim's file and history, for its owner or (asManager) any manager. */
export const claimApi = {
  receipt: (id: number, asManager: boolean) =>
    http.get<Blob>(`${asManager ? '/manager' : ''}/expenses/${id}/receipt`, { responseType: 'blob' }).then((r) => r.data),
  history: (id: number, asManager: boolean) => http.get<HistoryEntry[]>(`${asManager ? '/manager' : ''}/expenses/${id}/history`).then((r) => r.data),
}
