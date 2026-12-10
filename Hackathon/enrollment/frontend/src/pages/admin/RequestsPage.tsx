import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { Enrollment, EnrollmentStatus } from '../../api/types'
import { HistoryDialog, RequestActions, RequestReason } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { cleanFilter, formatDay } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
const TABS: { value: '' | EnrollmentStatus; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'WAITLISTED', label: 'Waiting list' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'ABSENT', label: 'Absent' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: '', label: 'Everything' },
]

export function RequestsPage() {
  const [params] = useSearchParams()
  const [status, setStatus] = useState<'' | EnrollmentStatus>((params.get('status') as EnrollmentStatus | null) ?? 'PENDING')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [asking, setAsking] = useState<{ kind: 'reject' | 'remove'; enrollment: Enrollment } | null>(null)
  const [history, setHistory] = useState<Enrollment | null>(null)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['enrollments', filter], queryFn: () => adminApi.enrollments(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })
  return (
    <>
      <PageHeader title="Requests" subtitle="Newest first. Approving never goes past a course's seats." />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={status}
          options={TABS}
          onChange={(v) => {
            setStatus(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search"
          value={search}
          placeholder="Employee or course"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading requests…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title="Nothing here" hint="No requests in this list." />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((e) => (
            <li key={e.id}>
              <article className="card flex flex-wrap items-center gap-3 p-4" aria-label={`${e.employeeName}, ${e.courseTitle}`}>
                <div className="min-w-0 flex-1 basis-60">
                  <h2 className="font-semibold">{e.employeeName}</h2>
                  <p>{e.courseTitle}</p>
                  <p className="text-sm text-muted">
                    Asked {formatDay(e.requestedAt)}
                    {e.waitlistPosition && ` · number ${e.waitlistPosition} in line`}
                  </p>
                  {e.reason && <p className="text-sm">Reason: {e.reason}</p>}
                </div>
                <StatusBadge status={e.status} />
                <div className="flex flex-wrap gap-2">
                  <RequestActions enrollment={e} onAsk={setAsking} />
                  <Button variant="secondary" compact onClick={() => setHistory(e)} aria-label={`History: ${e.employeeName}, ${e.courseTitle}`}>
                    History
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {asking && <RequestReason asking={asking} onClose={() => setAsking(null)} />}
      {history && <HistoryDialog enrollment={history} admin onClose={() => setHistory(null)} />}
    </>
  )
}
