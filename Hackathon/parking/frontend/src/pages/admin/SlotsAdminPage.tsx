import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { adminApi, employeeApi, PAGE_SIZE } from '../../api/endpoints'
import type { Slot } from '../../api/types'
import { Pager, SearchBox } from '../../components/parts'
import { SlotFormModal } from '../../components/SlotForm'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { floorName, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

export function SlotsAdminPage() {
  const [floor, setFloor] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Slot | 'new' | null>(null)
  const term = useDebounced(search.trim())

  const floors = useQuery({ queryKey: ['floors'], queryFn: employeeApi.floors })
  const slots = useQuery({
    queryKey: ['admin', 'slots', 'list', floor, status, term, page],
    queryFn: () => adminApi.slots({ floor: floor === '' ? undefined : Number(floor), status: status || undefined, search: term || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const rows = slots.data ?? []

  return (
    <>
      <PageHeader title="Slots" subtitle="Every bay, with its floor, status and who is parked in it." actions={<Button onClick={() => setEditing('new')}>New slot</Button>} />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <div className="flex min-w-0 max-w-full flex-wrap gap-x-4">
          <Segmented
            label="Filter by floor"
            value={floor}
            onChange={(v) => {
              setFloor(v)
              setPage(0)
            }}
            options={[{ value: '', label: 'All floors' }, ...(floors.data ?? []).map((f) => ({ value: String(f), label: floorName(f) }))]}
            className="min-w-0 max-w-full overflow-x-auto"
          />
          <Segmented
            label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v)
              setPage(0)
            }}
            options={[
              { value: '', label: 'Any status' },
              { value: 'AVAILABLE', label: 'Available' },
              { value: 'RESERVED', label: 'Reserved' },
              { value: 'MAINTENANCE', label: 'Closed' },
            ]}
            className="min-w-0 max-w-full overflow-x-auto"
          />
        </div>
        <div className="w-full pb-3 sm:w-auto sm:min-w-64">
          <SearchBox
            label="Search by slot code"
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
          />
        </div>
      </div>

      {slots.isPending ? (
        <LoadingState />
      ) : slots.isError ? (
        <ErrorState message={errorMessage(slots.error)} onRetry={() => slots.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title="No slots here" action={<Button onClick={() => setEditing('new')}>Add a slot</Button>} />
      ) : (
        <ul className="space-y-2">
          {rows.map((s) => (
            <li key={s.id} className="card flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">Slot {s.code}</h2>
                  <StatusBadge status={s.status} label={statusLabel(s.status)} />
                </div>
                <p className="mt-1 text-muted">
                  {floorName(s.floor)}
                  {s.occupied ? ` · ${s.occupantName} (${s.occupantVehicle}) is parked here` : s.status === 'AVAILABLE' ? ' · free' : ''}
                </p>
              </div>
              <Button variant="secondary" compact onClick={() => setEditing(s)}>
                Edit<span className="sr-only"> slot {s.code}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {editing && <SlotFormModal slot={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
