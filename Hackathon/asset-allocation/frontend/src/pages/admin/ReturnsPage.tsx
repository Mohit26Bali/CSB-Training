import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { Assignment } from '../../api/types'
import { AssetPanel } from '../../components/AssetPanel'
import { CheckInDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, CategoryIcon, Chip, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { cleanFilter, formatDay } from '../../format'
import { useDebounced } from '../../hooks'

type View = 'asked' | 'out' | 'overdue'
const SIZE = 10

const VIEWS: { value: View; label: string }[] = [
  { value: 'asked', label: 'Waiting to be checked in' },
  { value: 'out', label: 'Everything out' },
  { value: 'overdue', label: 'Overdue' },
]

export function ReturnsPage() {
  const [params] = useSearchParams()
  const [view, setView] = useState<View>((params.get('view') as View | null) ?? 'asked')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [checking, setChecking] = useState<Assignment | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: view === 'asked' ? 'RETURN_REQUESTED' : '', overdue: view === 'overdue', search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['queue', filter], queryFn: () => adminApi.assignments(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })

  return (
    <>
      <PageHeader title="Returns" subtitle="Requests first, then the longest waiting. You can check anything in, whether or not it was asked for." />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={view}
          options={VIEWS}
          onChange={(v) => {
            setView(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search"
          value={search}
          placeholder="Tag, name or employee"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && (
        <EmptyState title={term ? 'Nothing matches' : 'Nothing here'} hint={view === 'asked' ? 'No one is waiting to hand something back.' : 'No assets in this list.'} />
      )}
      {list.data && list.data.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.data.map((a) => (
            <li key={a.id}>
              <article className={`card h-full space-y-2 p-4 ${a.overdue ? 'border-bad' : ''}`} aria-label={`${a.assetTag}, ${a.employeeName}`}>
                <div className="flex items-start gap-3">
                  <CategoryIcon category={a.category} />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg font-semibold">{a.assetName}</h2>
                    <button type="button" className="link inline-flex min-h-11 items-center font-semibold" onClick={() => setOpenId(a.assetId)} aria-label={`Open ${a.assetTag}, ${a.assetName}`}>
                      {a.assetTag}
                    </button>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                <p>
                  {a.employeeName}
                  {!a.employeeActive && <span className="font-semibold text-bad"> (has left)</span>}
                </p>
                <p className="flex flex-wrap gap-x-4 text-sm text-muted">
                  <span>Since {formatDay(a.assignedAt)}</span>
                  {a.returnRequestedAt && <span>Asked {formatDay(a.returnRequestedAt)}</span>}
                  {a.dueDate && <Chip tone={a.overdue ? 'bad' : 'none'} text={`${a.overdue ? 'Overdue since' : 'Due'} ${formatDay(a.dueDate)}`} />}
                </p>
                {a.returnNote && <p className="text-sm">“{a.returnNote}”</p>}
                <Button compact onClick={() => setChecking(a)} aria-label={`Check in ${a.assetTag}`}>
                  Check in
                </Button>
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {checking && <CheckInDialog assignment={checking} onClose={() => setChecking(null)} />}
      {openId !== null && <AssetPanel assetId={openId} onClose={() => setOpenId(null)} />}
    </>
  )
}
