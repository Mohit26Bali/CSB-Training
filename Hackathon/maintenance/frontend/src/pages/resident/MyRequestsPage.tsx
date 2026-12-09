import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { requestApi } from '../../api/endpoints'
import type { RequestStatus } from '../../api/types'
import { Pager, SearchBox } from '../../components/parts'
import { ReportDialog } from '../../components/ReportDialog'
import { RequestCard } from '../../components/RequestCard'
import { RequestPanel } from '../../components/RequestPanel'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

const PAGE = 10
const TABS: { value: RequestStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  ...(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'CANCELLED'] as RequestStatus[]).map((s) => ({ value: s, label: statusLabel(s) })),
]

export function MyRequestsPage() {
  const [status, setStatus] = useState<RequestStatus | ''>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [reporting, setReporting] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)
  const term = useDebounced(search.trim())

  const list = useQuery({
    queryKey: ['mine', status, term, page],
    queryFn: () => requestApi.mine({ status: status || undefined, search: term || undefined, page, size: PAGE }),
    placeholderData: (previous) => previous,
  })

  const filtered = status !== '' || term !== ''
  return (
    <>
      <PageHeader
        title="My requests"
        subtitle="What you reported, who is on it, and what was done."
        actions={<Button onClick={() => setReporting(true)}>Report a problem</Button>}
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-full overflow-x-auto">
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
        <SearchBox
          label="Search your requests"
          value={search}
          placeholder="Place, problem or MR-3042"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>

      {list.isLoading && <LoadingState label="Loading your requests…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && (
        <EmptyState
          title={filtered ? 'Nothing matches' : 'You have not reported anything yet'}
          hint={filtered ? 'Try another status or search.' : 'A leak, a flickering light, a stuck lift: report it in a minute and follow it here.'}
          action={!filtered ? <Button onClick={() => setReporting(true)}>Report a problem</Button> : undefined}
        />
      )}
      {list.data && list.data.length > 0 && (
        <>
          <ul className="space-y-4">
            {list.data.map((r) => (
              <li key={r.id}>
                <RequestCard request={r} onOpen={() => setOpenId(r.id)} />
              </li>
            ))}
          </ul>
          <Pager page={page} onPage={setPage} count={list.data.length} size={PAGE} />
        </>
      )}

      {reporting && (
        <ReportDialog
          onClose={() => setReporting(false)}
          onReported={(id) => {
            setReporting(false)
            setStatus('')
            setSearch('')
            setPage(0)
            setOpenId(id)
          }}
        />
      )}
      {openId !== null && <RequestPanel id={openId} mode="resident" onClose={() => setOpenId(null)} />}
    </>
  )
}
