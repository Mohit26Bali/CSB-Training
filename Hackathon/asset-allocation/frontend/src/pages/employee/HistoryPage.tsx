import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { employeeApi } from '../../api/endpoints'
import { Pager } from '../../components/parts'
import { CategoryIcon, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { formatDay, outcomeText } from '../../format'

const SIZE = 10

export function HistoryPage() {
  const [page, setPage] = useState(0)
  const list = useQuery({ queryKey: ['myHistory', page], queryFn: () => employeeApi.history(page, SIZE), placeholderData: (previous) => previous })
  return (
    <>
      <PageHeader title="History" subtitle="Equipment you no longer hold." />
      {list.isLoading && <LoadingState label="Loading your history…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && <EmptyState title="Nothing yet" hint="Items you have handed back will be listed here." />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a.id}>
              <article className="card flex items-start gap-3 p-4" aria-label={`${a.assetName}, ${a.assetTag}`}>
                <CategoryIcon category={a.category} />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="font-display text-lg font-semibold">{a.assetName}</h2>
                  <p className="text-sm text-muted">
                    {a.assetTag} · {formatDay(a.assignedAt)} to {formatDay(a.returnedAt)}
                  </p>
                  <StatusBadge status={a.status} label={outcomeText(a.status)} />
                  {a.receiveNote && <p className="text-sm">{a.receiveNote}</p>}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
    </>
  )
}
