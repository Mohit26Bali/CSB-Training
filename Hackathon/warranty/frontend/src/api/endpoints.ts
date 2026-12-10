import { http } from './client'
import type {
  AuthResponse,
  CategoryOption,
  Claim,
  ClaimDetail,
  ClaimPriority,
  ListFilter,
  Product,
  ProductInput,
  RegisterInput,
  RepairOutcome,
  SerialHolder,
  StatusCount,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const productApi = {
  categories: () => http.get<CategoryOption[]>('/products/categories').then((r) => r.data),
  mine: (filter: ListFilter) => http.get<Product[]>('/products/my', { params: filter }).then((r) => r.data),
  register: (input: ProductInput) => http.post<Product>('/products', input).then((r) => r.data),
  update: (id: number, input: ProductInput) => http.put<Product>(`/products/${id}`, input).then((r) => r.data),
  remove: (id: number) => http.delete(`/products/${id}`).then(() => undefined),
  upload: (id: number, file: File) =>
    http.post<Product>(`/products/${id}/receipt`, file, { params: { name: file.name }, headers: { 'Content-Type': 'application/octet-stream' } }).then((r) => r.data),
  receipt: (id: number) => http.get<Blob>(`/products/${id}/receipt`, { responseType: 'blob' }).then((r) => r.data),
}

export const claimApi = {
  file: (productId: number, issueDescription: string, priority: ClaimPriority) =>
    http.post<Claim>('/claims', { productId, issueDescription, priority }).then((r) => r.data),
  mine: (filter: ListFilter) => http.get<Claim[]>('/claims/my', { params: filter }).then((r) => r.data),
  summary: () => http.get<StatusCount[]>('/claims/my/summary').then((r) => r.data),
  detail: (id: number) => http.get<ClaimDetail>(`/claims/${id}`).then((r) => r.data),
  withdraw: (id: number, reason: string) => http.post<Claim>(`/claims/${id}/withdraw`, { reason: reason || null }).then((r) => r.data),
  message: (id: number, text: string) => http.post<Claim>(`/claims/${id}/messages`, { text }).then((r) => r.data),
}

export const agentApi = {
  queue: (filter: ListFilter) => http.get<Claim[]>('/agent/claims', { params: filter }).then((r) => r.data),
  summary: () => http.get<StatusCount[]>('/agent/summary').then((r) => r.data),
  detail: (id: number) => http.get<ClaimDetail>(`/agent/claims/${id}`).then((r) => r.data),
  approve: (id: number) => http.put<Claim>(`/agent/claims/${id}/approve`).then((r) => r.data),
  reject: (id: number, reason: string) => http.put<Claim>(`/agent/claims/${id}/reject`, { reason }).then((r) => r.data),
  requestInfo: (id: number, text: string) => http.put<Claim>(`/agent/claims/${id}/request-info`, { text }).then((r) => r.data),
  message: (id: number, text: string) => http.post<Claim>(`/agent/claims/${id}/messages`, { text }).then((r) => r.data),
  priority: (id: number, priority: string) => http.put<Claim>(`/agent/claims/${id}/priority`, { priority }).then((r) => r.data),
  warranty: (id: number, purchaseDate: string, warrantyMonths: number, note: string) =>
    http.put<Claim>(`/agent/claims/${id}/warranty`, { purchaseDate, warrantyMonths, note }).then((r) => r.data),
  startRepair: (id: number) => http.put<Claim>(`/agent/claims/${id}/start-repair`).then((r) => r.data),
  complete: (id: number, outcome: RepairOutcome | '', resolutionNote: string) =>
    http.put<Claim>(`/agent/claims/${id}/complete`, { outcome: outcome || null, resolutionNote }).then((r) => r.data),
  bySerial: (serial: string) => http.get<SerialHolder>('/agent/products', { params: { serial } }).then((r) => r.data),
  release: (id: number) => http.delete(`/agent/products/${id}`).then(() => undefined),
  receipt: (productId: number) => http.get<Blob>(`/agent/products/${productId}/receipt`, { responseType: 'blob' }).then((r) => r.data),
}
