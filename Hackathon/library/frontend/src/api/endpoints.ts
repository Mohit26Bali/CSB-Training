import { http } from './client'
import type { AuthResponse, Book, BookInput, Dashboard, Loan, LoanStatus, RegisterInput } from './types'

export const authApi = {
  login: (username: string, password: string) => http.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  register: (input: RegisterInput) => http.post<AuthResponse>('/auth/register', input).then((r) => r.data),
}

/** Page size for the "show more" lists (the server allows 1 to 100). */
export const PAGE_SIZE = 20

export const bookApi = {
  search: (search: string | undefined, category: string | undefined, availableOnly: boolean, page: number, size: number) =>
    http.get<Book[]>('/books', { params: { search, category, availableOnly, page, size } }).then((r) => r.data),
  categories: () => http.get<string[]>('/books/categories').then((r) => r.data),
}

export const loanApi = {
  reserve: (bookId: number) => http.post<Loan>('/loans', { bookId }).then((r) => r.data),
  mine: (scope: 'active' | 'history', page?: number, size?: number) => http.get<Loan[]>('/loans/my', { params: { scope, page, size } }).then((r) => r.data),
  cancel: (id: number) => http.delete<Loan>(`/loans/${id}`).then((r) => r.data),
}

const bookBody = (input: BookInput) => ({
  ...input,
  publishedYear: input.publishedYear === '' ? null : Number(input.publishedYear),
  totalCopies: input.totalCopies === '' ? null : Number(input.totalCopies),
})

export type DeskView = 'handover' | 'overdue' | 'onloan' | 'returned' | 'cancelled' | 'all'

export interface DeskQuery {
  view: DeskView
  search?: string
  page: number
  size: number
}

const deskParams = ({ view, search, page, size }: DeskQuery) => {
  const status: Record<DeskView, LoanStatus | undefined> = { handover: 'RESERVED', overdue: 'ISSUED', onloan: 'ISSUED', returned: 'RETURNED', cancelled: 'CANCELLED', all: undefined }
  return { status: status[view], overdueOnly: view === 'overdue' || undefined, oldestFirst: view === 'handover' || undefined, search: search || undefined, page, size }
}

export const librarianApi = {
  loans: (query: DeskQuery) => http.get<Loan[]>('/librarian/loans', { params: deskParams(query) }).then((r) => r.data),
  issue: (id: number) => http.put<Loan>(`/librarian/loans/${id}/issue`).then((r) => r.data),
  giveBack: (id: number) => http.put<Loan>(`/librarian/loans/${id}/return`).then((r) => r.data),
  cancel: (id: number, reason: string) => http.put<Loan>(`/librarian/loans/${id}/cancel`, { reason: reason || null }).then((r) => r.data),
  createBook: (input: BookInput) => http.post<Book>('/librarian/books', bookBody(input)).then((r) => r.data),
  updateBook: (id: number, input: BookInput) => http.put<Book>(`/librarian/books/${id}`, bookBody(input)).then((r) => r.data),
  dashboard: () => http.get<Dashboard>('/librarian/dashboard').then((r) => r.data),
}
