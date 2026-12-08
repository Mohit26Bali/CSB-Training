import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { Allocation } from '../../api/types'
import { MoveModal, ReleaseModal } from '../../components/AllocationActions'
import { Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { floorName, formatDay } from '../../format'
import { useDebounced } from '../../hooks'

type View = 'now' | 'history'

export function AllocationsPage() {
  const [view, setView] = useState<View>('now')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [action, setAction] = useState<{ kind: 'move' | 'release'; stay: Allocation } | null>(null)
  const term = useDebounced(search.trim())

  const list = useQuery({
    queryKey: ['admin', 'allocations', view, term, page],
    queryFn: () => adminApi.allocations({ activeOnly: view === 'now', search: term || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const rows = list.data ?? []

  return (
    <>
      <PageHeader title="Allocations" subtitle="Who holds which slot, and every allocation that has ended." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <Segmented
          label="Show"
          value={view}
          onChange={(v) => {
            setView(v)
            setPage(0)
          }}
          options={[
            { value: 'now', label: 'Parked now' },
            { value: 'history', label: 'All allocations' },
          ]}
        />
        <div className="w-full pb-3 sm:w-auto sm:min-w-72">
          <SearchBox
            label="Search by employee, vehicle or slot"
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
          />
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={term ? 'Nothing matches that search' : 'No allocations yet'} hint={term ? 'Try a name, a vehicle number or a slot code.' : undefined} />
      ) : (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">{a.employeeName}</h2>
                  <StatusBadge status={a.active ? 'PARKED' : 'ENDED'} label={a.active ? 'Parked now' : 'Ended'} />
                </div>
                <p className="mt-1 text-muted">
                  Slot {a.slotCode} · {floorName(a.floor).toLowerCase()} · vehicle {a.vehicleNumber}
                </p>
                <p className="text-muted">
                  Since {formatDay(a.allocatedAt)}, allocated by {a.allocatedBy}
                  {a.movedFrom ? `, moved from slot ${a.movedFrom}` : ''}
                </p>
                {!a.active && (
                  <p className="text-muted">
                    Ended {formatDay(a.releasedAt)}
                    {a.releasedBy ? ` (recorded by ${a.releasedBy})` : ''}
                    {a.releaseReason ? `: ${a.releaseReason}` : ''}
                  </p>
                )}
              </div>
              {a.active && (
                <div className="flex gap-2">
                  <Button variant="secondary" compact onClick={() => setAction({ kind: 'move', stay: a })}>
                    Move
                  </Button>
                  <Button variant="secondary" compact onClick={() => setAction({ kind: 'release', stay: a })}>
                    Release
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {action?.kind === 'move' && <MoveModal stay={action.stay} onClose={() => setAction(null)} />}
      {action?.kind === 'release' && <ReleaseModal stay={action.stay} onClose={() => setAction(null)} />}
    </>
  )
}
