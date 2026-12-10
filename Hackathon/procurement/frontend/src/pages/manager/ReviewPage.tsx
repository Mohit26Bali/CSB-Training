import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { managerApi, requestApi } from '../../api/endpoints'
import type { Purchase, RequestStatus } from '../../api/types'
import { Pager, SearchBox } from '../../components/parts'
import { ManagerActions } from '../../components/RequestActions'
import { EmptyState, ErrorState, LoadingState, PageHeader, Segmented, SelectField, StatusBadge } from '../../components/ui'
import { amountOf, cleanFilter, countOf, formatDay, formatMoney, STATUSES, statusLabel } from '../../format'
import { useDebounced, useMediaQuery } from '../../hooks'

function OpenLink({ r }: { r: Purchase }) {
  return (
    <Link to={`/manager/requests/${r.id}`} className="link inline-flex min-h-11 items-center font-semibold" aria-label={`Open ${r.number}, ${r.itemName}`}>
      {r.number}
    </Link>
  )
}

export function ReviewPage() {
  const [params] = useSearchParams()
  const [status, setStatus] = useState<'' | RequestStatus>((params.get('status') as RequestStatus | 'all' | null) === 'all' ? '' : ((params.get('status') as RequestStatus | null) ?? 'PENDING'))
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const wide = useMediaQuery('(min-width: 1280px)')
  const roomy = useMediaQuery('(min-width: 640px)')
  const size = roomy ? 20 : 10
  const term = useDebounced(search.trim())

  const filter = cleanFilter({ status: status || undefined, category, search: term, page, size })
  const list = useQuery({ queryKey: ['review', filter], queryFn: () => managerApi.list(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: managerApi.dashboard, refetchInterval: 30_000 })
  const categories = useQuery({ queryKey: ['categories'], queryFn: requestApi.categories, staleTime: Infinity })

  const reset = (fn: () => void) => {
    fn()
    setPage(0)
  }
  const tabs = ([...STATUSES, ''] as const).map((s) => {
    const n = countOf(dashboard.data?.byStatus, s)
    return { value: s, label: `${s ? statusLabel(s) : 'Everything'}${n === undefined ? '' : ` (${n})`}` }
  })

  return (
    <>
      <PageHeader
        title="Review requests"
        subtitle={dashboard.data ? `${formatMoney(dashboard.data.remainingThisMonth)} of this month’s budget is still free.` : 'Approve, order and deliver.'}
      />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented label="Show" value={status} options={tabs} onChange={(v) => reset(() => setStatus(v))} />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchBox label="Search" value={search} placeholder="Item, person or PR-1042" onChange={(v) => reset(() => setSearch(v))} />
        </div>
        <SelectField label="Category" value={category} onChange={(e) => reset(() => setCategory(e.target.value))}>
          <option value="">Any category</option>
          {categories.data?.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </SelectField>
      </div>

      {list.isLoading && <LoadingState label="Loading requests…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title="Nothing here" hint="Try another tab or fewer filters." />}

      {list.data && list.data.length > 0 && wide && (
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">Request</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Amount</th>
                <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-b-0">
                  <td className="max-w-md px-4 py-2">
                    <OpenLink r={r} /> <span className="break-words font-medium">{r.itemName}</span>
                    <p className="text-sm text-muted">
                      {r.employeeName} · {r.categoryLabel} · {formatDay(r.submittedAt)}
                    </p>
                    <p className="line-clamp-1 text-sm">{r.justification}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <span className="font-semibold">{formatMoney(amountOf(r))}</span>
                    <p className="text-sm text-muted">qty {r.quantity}</p>
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex justify-end">
                      <ManagerActions request={r} inList />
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
          {list.data.map((r) => (
            <li key={r.id}>
              <article className="card space-y-2 p-4" aria-label={`${r.number}, ${r.itemName}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <OpenLink r={r} />
                  <StatusBadge status={r.status} />
                </div>
                <h2 className="break-words font-display text-lg font-semibold">{r.itemName}</h2>
                <p className="text-sm text-muted">
                  {r.employeeName} · {r.categoryLabel} · {formatDay(r.submittedAt)}
                </p>
                <p>
                  <strong>{formatMoney(amountOf(r))}</strong> <span className="text-sm text-muted">qty {r.quantity}</span>
                </p>
                <p className="line-clamp-2 text-sm">{r.justification}</p>
                <ManagerActions request={r} inList />
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={size} />}
    </>
  )
}
