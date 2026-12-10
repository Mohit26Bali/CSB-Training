import { http } from './client'
import type {
  Asset,
  AssetCounts,
  AssetEvent,
  AssetFilter,
  AssetInput,
  AssetStatus,
  Assignment,
  AssignmentFilter,
  AuthResponse,
  Dashboard,
  Employee,
  Meta,
  RegisterInput,
} from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

export const metaApi = {
  meta: () => http.get<Meta>('/assets/meta').then((r) => r.data),
}

export const employeeApi = {
  mine: () => http.get<Assignment[]>('/my/assets').then((r) => r.data),
  history: (page: number, size: number) => http.get<Assignment[]>('/my/history', { params: { page, size } }).then((r) => r.data),
  requestReturn: (id: number, note: string) => http.post<Assignment>(`/my/assignments/${id}/return`, { note: note || null }).then((r) => r.data),
  withdraw: (id: number) => http.post<Assignment>(`/my/assignments/${id}/withdraw`).then((r) => r.data),
}

const assetBody = (input: AssetInput) => ({
  ...input,
  category: input.category || null,
  condition: input.condition || null,
  brand: input.brand || null,
  model: input.model || null,
  notes: input.notes || null,
  purchaseDate: input.purchaseDate || null,
  purchasePrice: input.purchasePrice === '' ? null : Number(input.purchasePrice),
})

const noteBody = (note: string) => ({ note: note.trim() || null })

export const adminApi = {
  assets: (filter: AssetFilter) => http.get<Asset[]>('/admin/assets', { params: filter }).then((r) => r.data),
  asset: (id: number) => http.get<Asset>(`/admin/assets/${id}`).then((r) => r.data),
  counts: () => http.get<AssetCounts>('/admin/assets/counts').then((r) => r.data),
  createAsset: (input: AssetInput) => http.post<Asset>('/admin/assets', assetBody(input)).then((r) => r.data),
  updateAsset: (id: number, input: AssetInput) => http.put<Asset>(`/admin/assets/${id}`, assetBody(input)).then((r) => r.data),
  setStatus: (id: number, status: AssetStatus) => http.put<Asset>(`/admin/assets/${id}/status`, { status }).then((r) => r.data),
  lost: (id: number, note: string) => http.post<Asset>(`/admin/assets/${id}/lost`, noteBody(note)).then((r) => r.data),
  found: (id: number, note: string) => http.post<Asset>(`/admin/assets/${id}/found`, noteBody(note)).then((r) => r.data),
  assign: (id: number, body: { employeeUsername: string; dueDate: string; note: string; allowPoor: boolean }) =>
    http
      .post<Assignment>(`/admin/assets/${id}/assign`, {
        employeeUsername: body.employeeUsername || null,
        dueDate: body.dueDate || null,
        note: body.note || null,
        allowPoor: body.allowPoor,
      })
      .then((r) => r.data),
  history: (id: number) => http.get<Assignment[]>(`/admin/assets/${id}/history`).then((r) => r.data),
  events: (id: number) => http.get<AssetEvent[]>(`/admin/assets/${id}/events`).then((r) => r.data),
  assignments: (filter: AssignmentFilter) => http.get<Assignment[]>('/admin/assignments', { params: filter }).then((r) => r.data),
  accept: (id: number, condition: string, note: string, sendToRepair: boolean) =>
    http.put<Assignment>(`/admin/assignments/${id}/accept`, { condition: condition || null, note: note || null, sendToRepair }).then((r) => r.data),
  transfer: (id: number, employeeUsername: string, dueDate: string, note: string) =>
    http
      .post<Assignment>(`/admin/assignments/${id}/transfer`, { employeeUsername: employeeUsername || null, dueDate: dueDate || null, note: note || null })
      .then((r) => r.data),
  cancel: (id: number, note: string) => http.post<Assignment>(`/admin/assignments/${id}/cancel`, noteBody(note)).then((r) => r.data),
  changeDue: (id: number, dueDate: string) => http.put<Assignment>(`/admin/assignments/${id}/due`, { dueDate: dueDate || null }).then((r) => r.data),
  employees: (params: { view?: string; search?: string; page?: number; size?: number }) =>
    http.get<Employee[]>('/admin/employees', { params }).then((r) => r.data),
  setEmployeeActive: (id: number, value: boolean) => http.put<Employee>(`/admin/employees/${id}/active`, null, { params: { value } }).then((r) => r.data),
  collect: (id: number) => http.post<Assignment[]>(`/admin/employees/${id}/collect`).then((r) => r.data),
  dashboard: () => http.get<Dashboard>('/admin/dashboard').then((r) => r.data),
}
