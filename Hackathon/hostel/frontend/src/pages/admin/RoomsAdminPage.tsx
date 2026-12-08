import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE, studentApi } from '../../api/endpoints'
import type { Room } from '../../api/types'
import { Beds, Pager, SearchBox } from '../../components/parts'
import { RoomFormModal } from '../../components/RoomForm'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { nameList, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

type Open = '' | 'open' | 'closed'

export function RoomsAdminPage() {
  const [type, setType] = useState('')
  const [open, setOpen] = useState<Open>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Room | 'new' | null>(null)
  const term = useDebounced(search.trim())

  const types = useQuery({ queryKey: ['room-types'], queryFn: studentApi.types })
  const rooms = useQuery({
    queryKey: ['admin', 'rooms', 'list', type, open, term, page],
    queryFn: () => adminApi.rooms({ type: type || undefined, open: open === '' ? undefined : open === 'open', search: term || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const rows = rooms.data ?? []

  return (
    <>
      <PageHeader title="Rooms" subtitle="Every room, with its beds and who lives in it." actions={<Button onClick={() => setEditing('new')}>New room</Button>} />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <div className="flex min-w-0 max-w-full flex-wrap gap-x-4">
          <Segmented
            label="Filter by room type"
            value={type}
            onChange={(v) => {
              setType(v)
              setPage(0)
            }}
            options={[{ value: '', label: 'All types' }, ...(types.data ?? []).map((t) => ({ value: t, label: statusLabel(t) }))]}
            className="min-w-0 max-w-full overflow-x-auto"
          />
          <Segmented
            label="Filter by open or closed"
            value={open}
            onChange={(v) => {
              setOpen(v)
              setPage(0)
            }}
            options={[
              { value: '', label: 'Any state' },
              { value: 'open', label: 'Open' },
              { value: 'closed', label: 'Closed' },
            ]}
          />
        </div>
        <div className="w-full pb-3 sm:w-auto sm:min-w-64">
          <SearchBox
            label="Search by room number"
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
          />
        </div>
      </div>

      {rooms.isPending ? (
        <LoadingState />
      ) : rooms.isError ? (
        <ErrorState message={errorMessage(rooms.error)} onRetry={() => rooms.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title="No rooms here" action={<Button onClick={() => setEditing('new')}>Add a room</Button>} />
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className={`card flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4 ${r.active ? '' : 'room-closed'}`}>
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">Room {r.number}</h2>
                  <StatusBadge status={r.active ? 'OPEN' : 'CLOSED'} />
                </div>
                <p className="mt-1 text-muted">
                  {statusLabel(r.type)} · floor {r.floor} · {r.occupied} of {r.capacity} beds taken
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Beds occupied={r.occupied} capacity={r.capacity} />
                  {r.occupants.length > 0 && <span className="text-sm text-muted">{nameList(r.occupants, 3)}</span>}
                </div>
              </div>
              <Button variant="secondary" compact onClick={() => setEditing(r)}>
                Edit<span className="sr-only"> room {r.number}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {editing && <RoomFormModal room={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
