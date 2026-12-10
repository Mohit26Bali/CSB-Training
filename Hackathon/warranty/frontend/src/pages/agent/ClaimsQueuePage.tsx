import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { agentApi } from '../../api/endpoints'
import type { Claim, ClaimPriority, ClaimStatus } from '../../api/types'
import { AgentActions } from '../../components/AgentActions'
import { Pager, SearchBox } from '../../components/parts'
import { EmptyState, ErrorState, LoadingState, PageHeader, PriorityBadge, Segmented, SelectField, StatusBadge } from '../../components/ui'
import { cleanFilter, countOf, formatDay, STATUSES, statusLabel } from '../../format'
import { useDebounced, useMediaQuery } from '../../hooks'

function OpenLink({ c }: { c: Claim }) {
  return (
    <Link to={`/agent/claims/${c.id}`} className="link inline-flex min-h-11 items-center font-semibold" aria-label={`Open ${c.number}, ${c.productName}`}>
      {c.number}
    </Link>
  )
}

function NoReceipt({ c }: { c: Claim }) {
  return !c.receiptFile && c.status === 'PENDING' ? <p className="text-sm font-semibold text-[var(--asked)]">No proof of purchase</p> : null
}

export function ClaimsQueuePage() {
  const [params] = useSearchParams()
  const [status, setStatus] = useState<'' | ClaimStatus>((params.get('status') as ClaimStatus | null) ?? 'PENDING')
  const [priority, setPriority] = useState<ClaimPriority | ''>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const wide = useMediaQuery('(min-width: 1280px)')
  const roomy = useMediaQuery('(min-width: 640px)')
  const size = roomy ? 20 : 10
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, priority: priority || undefined, search: term, page, size })
  const list = useQuery({ queryKey: ['queue', filter], queryFn: () => agentApi.queue(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })
  const counts = useQuery({ queryKey: ['counts'], queryFn: agentApi.summary, refetchInterval: 30_000 })
  const reset = (fn: () => void) => {
    fn()
    setPage(0)
  }
  const tabs = ([...STATUSES, ''] as const).map((s) => {
    const n = countOf(counts.data, s)
    return { value: s, label: `${s ? statusLabel(s) : 'Everything'}${n === undefined ? '' : ` (${n})`}` }
  })

  return (
    <>
      <PageHeader title="Claims queue" subtitle="Pending claims: high priority first, then longest waiting." />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented label="Show" value={status} options={tabs} onChange={(v) => reset(() => setStatus(v))} />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SearchBox label="Search" value={search} placeholder="Product, serial, customer or WC-1042" onChange={(v) => reset(() => setSearch(v))} />
        <SelectField label="Priority" value={priority} onChange={(e) => reset(() => setPriority(e.target.value as ClaimPriority | ''))}>
          <option value="">Any priority</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </SelectField>
      </div>

      {list.isLoading && <LoadingState label="Loading claims…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title="Nothing here" hint="Try another tab or fewer filters." />}

      {list.data && list.data.length > 0 && wide && (
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">Claim</th>
                <th scope="col" className="px-3 py-3 font-semibold">Priority</th>
                <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-b-0">
                  <td className="max-w-lg px-4 py-2">
                    <OpenLink c={c} />{' '}
                    <span className="break-words font-medium">
                      {c.brand} {c.productName}
                    </span>
                    <p className="text-sm text-muted">
                      {c.customerName} · {formatDay(c.createdAt)}
                    </p>
                    <p className="line-clamp-1 text-sm">{c.issueDescription}</p>
                    <NoReceipt c={c} />
                  </td>
                  <td className="px-3 py-2">
                    <PriorityBadge priority={c.priority} />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={c.status} label={statusLabel(c.status)} />
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex justify-end">
                      <AgentActions claim={c} inList />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {list.data && list.data.length > 0 && !wide && (
        <ul className="space-y-3">
          {list.data.map((c) => (
            <li key={c.id}>
              <article className="card space-y-2 p-4" aria-label={`${c.number}, ${c.productName}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <OpenLink c={c} />
                  <StatusBadge status={c.status} label={statusLabel(c.status)} />
                  <PriorityBadge priority={c.priority} />
                </div>
                <h2 className="break-words font-display text-lg font-semibold">
                  {c.brand} {c.productName}
                </h2>
                <p className="text-sm text-muted">
                  {c.customerName} · {formatDay(c.createdAt)}
                </p>
                <p className="line-clamp-2 text-sm">{c.issueDescription}</p>
                <NoReceipt c={c} />
                <AgentActions claim={c} inList />
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={size} />}
    </>
  )
}
