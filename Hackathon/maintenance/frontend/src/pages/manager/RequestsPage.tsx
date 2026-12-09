import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { managerApi, requestApi } from '../../api/endpoints'
import type { Aging, MaintenanceRequest, PriorityName, QueueFilter } from '../../api/types'
import { AssignDialog, RemarkDialog, ResolveDialog } from '../../components/Dialogs'
import { Confirm, Pager, SearchBox } from '../../components/parts'
import { RequestPanel } from '../../components/RequestPanel'
import { Button, Chip, EmptyState, ErrorState, LoadingState, PageHeader, PriorityBadge, SelectField, StatusBadge } from '../../components/ui'
import {
  ageChip,
  categoryLabel,
  cleanFilter,
  dueChip,
  priorityLabel,
  QUEUE_TABS,
  rowAction,
  rowActionLabel,
  tabFilter,
  type QueueTab,
  type RowAction,
} from '../../format'
import { useDebounced, useMediaQuery } from '../../hooks'

const PAGE = 20
const SORTS: { value: NonNullable<QueueFilter['sort']>; label: string }[] = [
  { value: 'urgency', label: 'Most urgent first' },
  { value: 'overdue', label: 'Most overdue first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'newest', label: 'Newest first' },
]

type Dialog = { kind: RowAction; request: MaintenanceRequest } | null

/** The word on a row's main button, with what it is about so a screen reader hears it in the list. */
function RowButton({ request, onAct }: { request: MaintenanceRequest; onAct: (kind: RowAction, r: MaintenanceRequest) => void }) {
  const action = rowAction(request.status)
  if (!action) return null
  return (
    <Button compact onClick={() => onAct(action, request)} aria-label={`${rowActionLabel[action]} ${request.number}, ${request.location}`}>
      {rowActionLabel[action]}
    </Button>
  )
}

function Facts({ r }: { r: MaintenanceRequest }) {
  const due = dueChip(r)
  const age = ageChip(r)
  return (
    <span className="flex flex-col gap-0.5">
      {due && <Chip {...due} />}
      {age && <Chip {...age} />}
      {!due && !age && <span className="text-sm text-muted">—</span>}
    </span>
  )
}

export function RequestsPage() {
  // the dashboard links here with a tab, an age or "overdue" already chosen, so the first values come from the address
  const [params] = useSearchParams()
  const [tab, setTab] = useState<QueueTab>((params.get('tab') as QueueTab | null) ?? 'attention')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [priority, setPriority] = useState<PriorityName | ''>((params.get('priority') as PriorityName | null) ?? '')
  const [technicianId, setTechnicianId] = useState('')
  const [aging, setAging] = useState<Aging | ''>((params.get('aging') as Aging | null) ?? '')
  const [overdue, setOverdue] = useState(params.get('overdue') === 'true')
  const [sort, setSort] = useState<NonNullable<QueueFilter['sort']>>('urgency')
  const [page, setPage] = useState(0)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const wide = useMediaQuery('(min-width: 1280px)')
  const roomy = useMediaQuery('(min-width: 640px)')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const pageSize = roomy ? PAGE : 10
  const term = useDebounced(search.trim())

  const filter = cleanFilter({
    ...tabFilter(tab),
    priority: priority || undefined,
    category,
    technicianId: technicianId ? Number(technicianId) : undefined,
    aging: aging || undefined,
    overdue,
    search: term,
    sort,
    page,
    size: pageSize,
  })
  const queue = useQuery({
    queryKey: ['queue', filter],
    queryFn: () => managerApi.queue(filter),
    placeholderData: (previous) => previous,
    refetchInterval: 30_000,
  })
  const counts = useQuery({
    queryKey: ['counts'],
    queryFn: managerApi.counts,
    refetchInterval: 30_000,
  })
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: managerApi.technicians,
  })
  const meta = useQuery({
    queryKey: ['meta'],
    queryFn: requestApi.meta,
    staleTime: Infinity,
  })

  const reset = (fn: () => void) => {
    fn()
    setPage(0)
  }
  const countFor = (id: QueueTab): number | undefined => {
    const c = counts.data
    if (!c) return undefined
    if (id === 'attention') return c.needsAttention
    if (id === 'all') return Object.values(c.byStatus).reduce((a, b) => a + b, 0)
    return c.byStatus[id]
  }
  const filtered = category !== '' || priority !== '' || technicianId !== '' || aging !== '' || overdue || term !== ''
  const act = (kind: RowAction, request: MaintenanceRequest) => setDialog({ kind, request })

  return (
    <>
      <PageHeader title="Requests" subtitle="Emergencies and anything overdue come first, then the longest waiting." />

      <div role="group" aria-label="Show" className="mb-4 flex max-w-full overflow-x-auto border-b border-line">
        {QUEUE_TABS.map((t) => {
          const n = countFor(t.id)
          return (
            <button key={t.id} type="button" className="tab" aria-pressed={tab === t.id} onClick={() => reset(() => setTab(t.id))}>
              {t.label}
              {n !== undefined && <span className="ml-1 text-muted"> ({n})</span>}
            </button>
          )
        })}
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="sm:col-span-2 lg:col-span-2">
          <SearchBox label="Search" value={search} placeholder="Place, problem, resident or MR-3042" onChange={(v) => reset(() => setSearch(v))} />
        </div>
        <div className="sm:hidden">
          <Button variant="secondary" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-controls="queue-filters">
            {filtersOpen ? 'Hide filters' : 'Filters and sorting'}
          </Button>
        </div>
        <div id="queue-filters" className={`${filtersOpen ? 'grid gap-3' : 'hidden'} sm:contents`}>
          <SelectField label="Kind" value={category} onChange={(e) => reset(() => setCategory(e.target.value))}>
            <option value="">Any kind</option>
            {meta.data?.categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Priority" value={priority} onChange={(e) => reset(() => setPriority(e.target.value as PriorityName | ''))}>
            <option value="">Any priority</option>
            {meta.data?.priorities.map((p) => (
              <option key={p} value={p}>
                {priorityLabel(p)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Technician" value={technicianId} onChange={(e) => reset(() => setTechnicianId(e.target.value))}>
            <option value="">Anyone</option>
            {technicians.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Sort by" value={sort} onChange={(e) => reset(() => setSort(e.target.value as NonNullable<QueueFilter['sort']>))}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Waiting" value={aging} onChange={(e) => reset(() => setAging(e.target.value as Aging | ''))}>
            <option value="">Any time</option>
            <option value="FRESH">Under 2 days</option>
            <option value="AGING">2 to 4 days</option>
            <option value="STALE">5 days or more</option>
          </SelectField>
          <div className="flex items-end">
            <Confirm checked={overdue} onChange={(v) => reset(() => setOverdue(v))}>
              Overdue only
            </Confirm>
          </div>
        </div>
      </div>

      {queue.isLoading && <LoadingState label="Loading requests…" />}
      {queue.isError && <ErrorState message={errorMessage(queue.error)} onRetry={() => void queue.refetch()} />}
      {queue.data && queue.data.length === 0 && (
        <EmptyState
          title={filtered ? 'No requests match' : 'Nothing here'}
          hint={filtered ? 'Try fewer filters.' : tab === 'attention' ? 'Every request has been dealt with.' : 'No requests in this list.'}
          action={
            filtered ? (
              <Button
                variant="secondary"
                onClick={() =>
                  reset(() => {
                    setSearch('')
                    setCategory('')
                    setPriority('')
                    setTechnicianId('')
                    setAging('')
                    setOverdue(false)
                  })
                }
              >
                Clear the filters
              </Button>
            ) : undefined
          }
        />
      )}

      {queue.data && queue.data.length > 0 && wide && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[56rem] border-collapse text-left">
            <caption className="sr-only">Maintenance requests</caption>
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">
                  Request
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Priority
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Status
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Target and wait
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Technician
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {queue.data.map((r) => (
                <tr key={r.id} className={`border-b border-line last:border-b-0 ${r.overdue ? 'bg-bad-soft/40' : ''}`}>
                  <td className="max-w-md px-4 py-3 align-top">
                    <button
                      type="button"
                      className="link inline-flex min-h-11 items-center text-left font-semibold"
                      onClick={() => setOpenId(r.id)}
                      aria-label={`Open ${r.number}, ${r.location}`}
                    >
                      {r.number}
                    </button>
                    <span className="text-muted"> · {categoryLabel(r.category)} · </span>
                    <span className="font-medium">{r.location}</span>
                    <p className="line-clamp-2 text-sm text-muted">{r.description}</p>
                    <p className="text-sm text-muted">
                      {r.residentName}
                      {r.reports > 1 && ` · ${r.reports} reports`}
                      {r.reopenCount > 0 && ` · sent back ${r.reopenCount}×`}
                    </p>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <PriorityBadge priority={r.priority} />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <Facts r={r} />
                  </td>
                  <td className="px-3 py-3 align-top text-sm">{r.technicianName ?? <span className="text-muted">Not assigned</span>}</td>
                  <td className="px-4 py-3 text-right align-top">
                    <RowButton request={r} onAct={act} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {queue.data && queue.data.length > 0 && !wide && (
        <ul className="space-y-3">
          {queue.data.map((r) => (
            <li key={r.id}>
              <article className={`card space-y-2 p-4 ${r.overdue ? 'border-bad' : ''}`} aria-label={`${r.number}, ${r.location}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted">
                    <button
                      type="button"
                      className="link inline-flex min-h-11 items-center font-semibold"
                      onClick={() => setOpenId(r.id)}
                      aria-label={`Open ${r.number}, ${r.location}`}
                    >
                      {r.number}
                    </button>{' '}
                    · {categoryLabel(r.category)}
                  </p>
                  <span className="flex gap-2">
                    <StatusBadge status={r.status} />
                    <PriorityBadge priority={r.priority} />
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold">{r.location}</h2>
                <p className="line-clamp-2 text-muted">{r.description}</p>
                <Facts r={r} />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-sm text-muted">{r.technicianName ? `With ${r.technicianName}` : 'Not assigned'}</span>
                  <RowButton request={r} onAct={act} />
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {queue.data && <Pager page={page} onPage={setPage} count={queue.data.length} size={pageSize} />}

      {dialog?.kind === 'assign' && <AssignDialog request={dialog.request} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'start' && <RemarkDialog request={dialog.request} kind="START" onClose={() => setDialog(null)} />}
      {dialog?.kind === 'resolve' && <ResolveDialog request={dialog.request} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'close' && <RemarkDialog request={dialog.request} kind="CLOSE" onClose={() => setDialog(null)} />}
      {openId !== null && <RequestPanel id={openId} mode="manager" onClose={() => setOpenId(null)} />}
    </>
  )
}
