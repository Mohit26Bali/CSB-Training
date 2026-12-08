import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { Allocation } from '../../api/types'
import { Pager, SearchBox } from '../../components/parts'
import { LeaveModal, MoveModal } from '../../components/ResidentActions'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { formatDay, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

type View = 'living' | 'history'

export function ResidentsPage() {
  const [view, setView] = useState<View>('living')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [action, setAction] = useState<{ kind: 'move' | 'leave'; stay: Allocation } | null>(null)
  const term = useDebounced(search.trim())

  const list = useQuery({
    queryKey: ['admin', 'allocations', view, term, page],
    queryFn: () => adminApi.allocations({ activeOnly: view === 'living', search: term || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const rows = list.data ?? []

  return (
    <>
      <PageHeader title="Residents" subtitle="Who lives where, and every stay that has ended." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <Segmented
          label="Show"
          value={view}
          onChange={(v) => {
            setView(v)
            setPage(0)
          }}
          options={[
            { value: 'living', label: 'Living here now' },
            { value: 'history', label: 'All stays' },
          ]}
        />
        <div className="w-full pb-3 sm:w-auto sm:min-w-72">
          <SearchBox
            label="Search by student or room"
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
        <EmptyState title={term ? 'Nobody matches that search' : 'No residents yet'} hint={term ? 'Try a name or a room number.' : undefined} />
      ) : (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">{a.studentName}</h2>
                  <StatusBadge status={a.active ? 'LIVING' : 'LEFT'} label={a.active ? 'Living here' : 'Left'} />
                </div>
                <p className="mt-1 text-muted">
                  Room {a.roomNumber} · {statusLabel(a.roomType)} · floor {a.floor}
                </p>
                <p className="text-muted">
                  Since {formatDay(a.allocatedAt)}, allocated by {a.allocatedBy}
                  {a.movedFrom ? `, moved from room ${a.movedFrom}` : ''}
                </p>
                {!a.active && (
                  <p className="text-muted">
                    Left {formatDay(a.vacatedAt)}
                    {a.vacatedBy ? ` (recorded by ${a.vacatedBy})` : ''}
                    {a.vacateReason ? `: ${a.vacateReason}` : ''}
                  </p>
                )}
              </div>
              {a.active && (
                <div className="flex gap-2">
                  <Button variant="secondary" compact onClick={() => setAction({ kind: 'move', stay: a })}>
                    Move
                  </Button>
                  <Button variant="secondary" compact onClick={() => setAction({ kind: 'leave', stay: a })}>
                    Mark as left
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {action?.kind === 'move' && <MoveModal stay={action.stay} onClose={() => setAction(null)} />}
      {action?.kind === 'leave' && <LeaveModal stay={action.stay} onClose={() => setAction(null)} />}
    </>
  )
}
