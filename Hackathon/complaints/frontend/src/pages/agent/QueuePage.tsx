import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { agentApi, complaintApi } from '../../api/endpoints'
import type { Complaint, PriorityName } from '../../api/types'
import { Target } from '../../components/ComplaintParts'
import { Confirm, Pager, SearchBox } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, PriorityBadge, SelectField, StatusBadge } from '../../components/ui'
import { cleanFilter, formatDay, QUEUE_TABS, statusLabel, tabFilter } from '../../format'
import { useDebounced, useMediaQuery } from '../../hooks'
import { useRefreshAll } from '../../queries'

function StartButton({ c }: { c: Complaint }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const start = useMutation({
    mutationFn: () => agentApi.setStatus(c.id, 'IN_PROGRESS', ''),
    onSuccess: () => {
      toast.success(`${c.number} is yours`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  if (c.status !== 'OPEN') return null
  return (
    <Button compact loading={start.isPending} onClick={() => start.mutate()} aria-label={`Start work on ${c.number}`}>
      Start work
    </Button>
  )
}

function OpenLink({ c }: { c: Complaint }) {
  return (
    <Link to={`/complaints/${c.id}`} className="link inline-flex min-h-11 items-center font-semibold" aria-label={`Open ${c.number}, ${c.subject}`}>
      {c.number}
    </Link>
  )
}

export function QueuePage() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') ?? 'active')
  const [priority, setPriority] = useState<PriorityName | ''>((params.get('priority') as PriorityName | null) ?? '')
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [assignee, setAssignee] = useState(params.get('assignee') ?? '')
  const [overdue, setOverdue] = useState(params.get('overdue') === 'true')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const wide = useMediaQuery('(min-width: 1280px)')
  const roomy = useMediaQuery('(min-width: 640px)')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const size = roomy ? 20 : 10
  const term = useDebounced(search.trim())

  const filter = cleanFilter({ ...tabFilter(tab), priority: priority || undefined, category, assignee, overdue, search: term, page, size })
  const list = useQuery({ queryKey: ['queue', filter], queryFn: () => agentApi.queue(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })
  const counts = useQuery({ queryKey: ['counts'], queryFn: agentApi.counts, refetchInterval: 30_000 })
  const agents = useQuery({ queryKey: ['agents'], queryFn: agentApi.agents })
  const meta = useQuery({ queryKey: ['meta'], queryFn: complaintApi.meta, staleTime: Infinity })

  const reset = (fn: () => void) => {
    fn()
    setPage(0)
  }
  const countFor = (id: string): number | undefined => {
    const c = counts.data
    if (!c) return undefined
    if (id === 'active') return c.active
    if (id === 'all') return c.total
    return c.byStatus[id as Complaint['status']] ?? 0
  }

  return (
    <>
      <PageHeader title="Queue" subtitle="Most urgent first, then the longest waiting." />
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

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2">
          <SearchBox label="Search" value={search} placeholder="Subject, words, customer or CMP-2042" onChange={(v) => reset(() => setSearch(v))} />
        </div>
        <div className="sm:hidden">
          <Button variant="secondary" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-controls="queue-filters">
            {filtersOpen ? 'Hide filters' : 'Filters'}
          </Button>
        </div>
        <div id="queue-filters" className={`${filtersOpen ? 'grid gap-3' : 'hidden'} sm:contents`}>
          <SelectField label="Priority" value={priority} onChange={(e) => reset(() => setPriority(e.target.value as PriorityName | ''))}>
            <option value="">Any priority</option>
            {meta.data?.priorities.map((p) => (
              <option key={p} value={p}>
                {statusLabel(p)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Category" value={category} onChange={(e) => reset(() => setCategory(e.target.value))}>
            <option value="">Any category</option>
            {meta.data?.categories.map((c) => (
              <option key={c} value={c}>
                {statusLabel(c)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Assigned to" value={assignee} onChange={(e) => reset(() => setAssignee(e.target.value))}>
            <option value="">Anyone</option>
            <option value="me">Me</option>
            <option value="unassigned">Nobody</option>
            {agents.data?.map((a) => (
              <option key={a.username} value={a.username}>
                {a.fullname}
              </option>
            ))}
          </SelectField>
          <Confirm checked={overdue} onChange={(v) => reset(() => setOverdue(v))}>
            Overdue only{counts.data ? ` (${counts.data.overdue})` : ''}
          </Confirm>
        </div>
      </div>

      {list.isLoading && <LoadingState label="Loading the queue…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && <EmptyState title="Nothing here" hint="Try another tab or fewer filters." />}

      {list.data && list.data.length > 0 && wide && (
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">Complaint</th>
                <th scope="col" className="px-3 py-3 font-semibold">Priority</th>
                <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                <th scope="col" className="px-3 py-3 font-semibold">Assigned to</th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((c) => (
                <tr key={c.id} className={`border-b border-line last:border-b-0 ${c.overdue ? 'bg-bad-soft/40' : ''}`}>
                  <td className="max-w-xl px-4 py-2">
                    <OpenLink c={c} /> <span className="font-medium">{c.subject}</span>
                    <p className="text-sm text-muted">
                      {c.customerName} · {statusLabel(c.category)} · {formatDay(c.createdAt)}
                    </p>
                    <p>
                      <Target complaint={c} />
                    </p>
                  </td>
                  <td className="px-3 py-2">
                    <PriorityBadge priority={c.priority} />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-3 py-2 text-sm">{c.assigneeName ?? <span className="text-muted">Nobody</span>}</td>
                  <td className="px-4 py-2 text-right">
                    <StartButton c={c} />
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
              <article className={`card space-y-2 p-4 ${c.overdue ? 'border-bad' : ''}`} aria-label={`${c.number}, ${c.subject}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <OpenLink c={c} />
                  <StatusBadge status={c.status} />
                  <PriorityBadge priority={c.priority} />
                </div>
                <h2 className="font-display text-lg font-semibold">{c.subject}</h2>
                <p className="text-sm text-muted">
                  {c.customerName} · {statusLabel(c.category)} · {c.assigneeName ? `With ${c.assigneeName}` : 'Unassigned'}
                </p>
                <p>
                  <Target complaint={c} />
                </p>
                <StartButton c={c} />
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={size} />}
    </>
  )
}
