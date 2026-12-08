import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { studentApi } from '../../api/endpoints'
import { Beds } from '../../components/parts'
import { EmptyState, ErrorState, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { plural, statusLabel } from '../../format'

export function RoomsPage() {
  const [type, setType] = useState('')
  const types = useQuery({ queryKey: ['room-types'], queryFn: studentApi.types })
  const rooms = useQuery({ queryKey: ['rooms', type], queryFn: () => studentApi.rooms(type || undefined), placeholderData: (previous) => previous })

  return (
    <>
      <PageHeader
        title="Available rooms"
        subtitle="Rooms with at least one free bed. You do not pick a room: send a request and the warden allocates one."
        actions={
          <Link to="/my-room" className="btn btn-primary">
            Request a room
          </Link>
        }
      />

      <div className="mb-6 border-b border-line">
        <Segmented
          label="Filter by room type"
          value={type}
          onChange={setType}
          options={[{ value: '', label: 'All types' }, ...(types.data ?? []).map((t) => ({ value: t, label: statusLabel(t) }))]}
          className="overflow-x-auto"
        />
      </div>

      {rooms.isPending ? (
        <LoadingState />
      ) : rooms.isError ? (
        <ErrorState message={errorMessage(rooms.error)} onRetry={() => rooms.refetch()} />
      ) : rooms.data.length === 0 ? (
        <EmptyState title="No free rooms of this type" hint="You can still send a request; it goes on the waiting list." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.data.map((r) => (
            <li key={r.id} className="card p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">Room {r.number}</h2>
                <span className="text-muted">Floor {r.floor}</span>
              </div>
              <p className="text-muted">{statusLabel(r.type)}</p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <Beds occupied={r.occupied} capacity={r.capacity} />
                <span className="text-sm text-muted">
                  {plural(r.bedsLeft, 'bed')} free of {r.capacity}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
