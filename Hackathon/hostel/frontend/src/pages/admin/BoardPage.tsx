import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi, studentApi } from '../../api/endpoints'
import type { Allocation, Room } from '../../api/types'
import { Beds, Notice } from '../../components/parts'
import { LeaveModal, MoveModal } from '../../components/ResidentActions'
import { RoomFormModal } from '../../components/RoomForm'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { formatDay, plural, statusLabel, waited } from '../../format'
import { useNow } from '../../hooks'

type Action = { kind: 'move' | 'leave'; stay: Allocation } | { kind: 'edit'; room: Room } | null

/** The whole building at a glance: floors as rows, rooms as tiles, one square per bed. */
export function BoardPage() {
  const now = useNow()
  const [type, setType] = useState('')
  const [selected, setSelected] = useState<Room | null>(null)
  const [action, setAction] = useState<Action>(null)
  const types = useQuery({ queryKey: ['room-types'], queryFn: studentApi.types })
  const dash = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard, refetchInterval: 30_000 })
  const rooms = useQuery({ queryKey: ['admin', 'rooms', 'all'], queryFn: () => adminApi.rooms(), placeholderData: (previous) => previous })

  const shown = (rooms.data ?? []).filter((r) => !type || r.type === type)
  const floors = [...new Set(shown.map((r) => r.floor))].sort((a, b) => a - b)
  const d = dash.data

  return (
    <>
      <PageHeader title="Board" subtitle="Every room and every bed. Select a room to see who lives there." />

      {dash.isError ? (
        <ErrorState message={errorMessage(dash.error)} onRetry={() => dash.refetch()} />
      ) : (
        d && (
          <>
            {d.residentsInClosedRooms > 0 && (
              <div className="mb-4">
                <Notice>
                  {plural(d.residentsInClosedRooms, 'student')} still {d.residentsInClosedRooms === 1 ? 'lives' : 'live'} in a closed room. They are not counted in the beds
                  below. Find them on the Residents page and move them.
                </Notice>
              </div>
            )}
            <dl className="mb-8 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
              <Stat label="Occupancy" value={`${d.occupancyPercent}%`} note={`${d.occupied} of ${plural(d.beds, 'bed')} in open rooms`} />
              <Stat label="Beds free" value={String(d.free)} note={`${plural(d.fullRooms, 'room')} full`} />
              <div className="bg-surface p-4">
                <dt className="text-sm text-muted">Waiting for a room</dt>
                <dd className="mt-1 font-display text-3xl font-medium">{d.pendingRequests}</dd>
                <dd className="mt-1 text-sm text-muted">
                  {d.oldestPendingAt ? `Oldest has waited ${waited(d.oldestPendingAt, now)}. ` : 'Nobody is waiting. '}
                  {d.pendingRequests > 0 && (
                    <Link to="/admin/requests" className="link inline-flex min-h-11 items-center">
                      Open the requests
                    </Link>
                  )}
                </dd>
              </div>
              <Stat label="Closed rooms" value={String(d.closedRooms)} note={d.closedRooms === 0 ? 'Every room is open' : 'Under maintenance, not counted'} />
            </dl>
          </>
        )
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <Segmented
          label="Filter by room type"
          value={type}
          onChange={setType}
          options={[{ value: '', label: 'All types' }, ...(types.data ?? []).map((t) => ({ value: t, label: statusLabel(t) }))]}
          className="overflow-x-auto"
        />
        <p className="pb-2 text-sm text-muted">Filled square: a bed taken. Empty square: a free bed.</p>
      </div>

      {rooms.isPending ? (
        <LoadingState />
      ) : rooms.isError ? (
        <ErrorState message={errorMessage(rooms.error)} onRetry={() => rooms.refetch()} />
      ) : shown.length === 0 ? (
        <EmptyState title="No rooms to show" hint="Add rooms on the Rooms page." />
      ) : (
        <div className="space-y-8">
          {floors.map((floor) => (
            <section key={floor} aria-labelledby={`floor-${floor}`}>
              <h2 id={`floor-${floor}`} className="mb-2 font-display text-xl font-medium">
                Floor {floor}
              </h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {shown
                  .filter((r) => r.floor === floor)
                  .map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(r)}
                        className={`card flex min-h-28 w-full flex-col items-start justify-between gap-2 p-3 text-left transition-colors hover:border-accent ${r.active ? '' : 'room-closed'}`}
                      >
                        <span className="flex w-full items-baseline justify-between gap-2">
                          <span className="font-semibold text-ink">{r.number}</span>
                          <span className="text-sm text-muted">{statusLabel(r.type)}</span>
                        </span>
                        <Beds occupied={r.occupied} capacity={r.capacity} />
                        <span className="text-sm text-muted">
                          {!r.active ? 'Closed' : r.bedsLeft === 0 ? 'Full' : `${r.occupied}/${r.capacity} taken`}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {selected && (
        <RoomPanel
          room={rooms.data?.find((r) => r.id === selected.id) ?? selected}
          onClose={() => setSelected(null)}
          onAction={(next) => {
            setSelected(null)
            setAction(next)
          }}
        />
      )}
      {action?.kind === 'move' && <MoveModal stay={action.stay} onClose={() => setAction(null)} />}
      {action?.kind === 'leave' && <LeaveModal stay={action.stay} onClose={() => setAction(null)} />}
      {action?.kind === 'edit' && <RoomFormModal room={action.room} onClose={() => setAction(null)} />}
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-medium">{value}</dd>
      <dd className="mt-1 text-sm text-muted">{note}</dd>
    </div>
  )
}

/** One room: who lives there, with the actions that apply to each of them, and the room's own settings. */
function RoomPanel({ room, onClose, onAction }: { room: Room; onClose: () => void; onAction: (a: Exclude<Action, null>) => void }) {
  const stays = useQuery({
    queryKey: ['admin', 'allocations', 'room', room.id],
    queryFn: () => adminApi.allocations({ activeOnly: true, roomId: room.id }),
  })
  return (
    <Modal title={`Room ${room.number}`} onClose={onClose} dismissOnBackdrop>
      <div className="space-y-4">
        <p className="flex flex-wrap items-center gap-2 text-muted">
          {statusLabel(room.type)} room, floor {room.floor}, {plural(room.capacity, 'bed')}
          <StatusBadge status={room.active ? 'OPEN' : 'CLOSED'} />
        </p>
        <Beds occupied={room.occupied} capacity={room.capacity} />
        <h3 className="font-medium">Living here</h3>
        {stays.isPending ? (
          <LoadingState />
        ) : stays.isError ? (
          <ErrorState message={errorMessage(stays.error)} onRetry={() => stays.refetch()} />
        ) : stays.data.length === 0 ? (
          <p className="text-muted">Nobody lives here. {plural(room.capacity, 'bed')} free.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {stays.data.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">{s.studentName}</p>
                  <p className="text-sm text-muted">
                    Since {formatDay(s.allocatedAt)}
                    {s.movedFrom ? `, moved from ${s.movedFrom}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" compact onClick={() => onAction({ kind: 'move', stay: s })}>
                    Move
                  </Button>
                  <Button variant="secondary" compact onClick={() => onAction({ kind: 'leave', stay: s })}>
                    Left
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => onAction({ kind: 'edit', room })}>Edit room</Button>
        </div>
      </div>
    </Modal>
  )
}
