import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { Allocation, Slot } from '../../api/types'
import { MoveModal, ReleaseModal } from '../../components/AllocationActions'
import { BayFace, Notice } from '../../components/parts'
import { SlotFormModal } from '../../components/SlotForm'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { bayClass, bayState, bayWord, floorName, formatDay, plural, statusLabel, waited } from '../../format'
import { useNow } from '../../hooks'

type View = '' | 'free' | 'used' | 'reserved' | 'closed'
type Action = { kind: 'move' | 'release'; stay: Allocation } | { kind: 'edit'; slot: Slot } | null

/** The whole lot at a glance: floors as rows, bays as tiles, each with its state in words. */
export function LotPage() {
  const now = useNow()
  const [view, setView] = useState<View>('')
  const [selected, setSelected] = useState<Slot | null>(null)
  const [action, setAction] = useState<Action>(null)
  const dash = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard, refetchInterval: 30_000 })
  const slots = useQuery({ queryKey: ['admin', 'slots', 'all'], queryFn: () => adminApi.slots(), placeholderData: (previous) => previous })

  const shown = (slots.data ?? []).filter((s) => !view || bayState(s) === view)
  const floors = [...new Set(shown.map((s) => s.floor))].sort((a, b) => a - b)
  const d = dash.data

  return (
    <>
      <PageHeader title="Lot" subtitle="Every floor and every bay. Select a bay to see who is parked there." />

      {dash.isError ? (
        <ErrorState message={errorMessage(dash.error)} onRetry={() => dash.refetch()} />
      ) : (
        d && (
          <dl className="mb-8 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
            <Stat label="Occupancy" value={`${d.occupancyPercent}%`} note={`${d.occupied} of ${plural(d.occupied + d.free, 'usable slot')}`} />
            <Stat label="Free slots" value={String(d.free)} note={d.free === 0 ? 'The lot is full' : 'Ready to allocate'} />
            <div className="bg-surface p-4">
              <dt className="text-sm text-muted">Waiting for a slot</dt>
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
            <Stat
              label="Reserved and closed"
              value={`${d.reserved} / ${d.maintenance}`}
              note={d.reservedInUse > 0 ? `${plural(d.reservedInUse, 'reserved bay')} in use besides` : 'Reserved bays are not counted'}
            />
          </dl>
        )
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <Segmented
          label="Show bays"
          value={view}
          onChange={setView}
          options={[
            { value: '', label: 'All bays' },
            { value: 'free', label: 'Free' },
            { value: 'used', label: 'In use' },
            { value: 'reserved', label: 'Reserved' },
            { value: 'closed', label: 'Closed' },
          ]}
          className="min-w-0 max-w-full overflow-x-auto"
        />
      </div>

      {slots.isPending ? (
        <LoadingState />
      ) : slots.isError ? (
        <ErrorState message={errorMessage(slots.error)} onRetry={() => slots.refetch()} />
      ) : shown.length === 0 ? (
        <EmptyState title="No bays to show" hint={view ? 'Try another filter.' : 'Add slots on the Slots page.'} />
      ) : (
        <div className="space-y-8">
          {floors.map((floor) => (
            <section key={floor} aria-labelledby={`floor-${floor}`}>
              <h2 id={`floor-${floor}`} className="mb-2 font-display text-xl font-medium">
                {floorName(floor)}
              </h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
                {shown
                  .filter((s) => s.floor === floor)
                  .map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => setSelected(s)} className={`${bayClass(s)} flex min-h-24 w-full flex-col items-start justify-between gap-1 p-3 text-left hover:border-accent`}>
                        <BayFace slot={s} showVehicle />
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {selected && (
        <BayPanel
          slot={slots.data?.find((s) => s.id === selected.id) ?? selected}
          onClose={() => setSelected(null)}
          onAction={(next) => {
            setSelected(null)
            setAction(next)
          }}
        />
      )}
      {action?.kind === 'move' && <MoveModal stay={action.stay} onClose={() => setAction(null)} />}
      {action?.kind === 'release' && <ReleaseModal stay={action.stay} onClose={() => setAction(null)} />}
      {action?.kind === 'edit' && <SlotFormModal slot={action.slot} onClose={() => setAction(null)} />}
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

/** One bay: who is parked there, with the actions that apply, and the bay's own settings. */
function BayPanel({ slot, onClose, onAction }: { slot: Slot; onClose: () => void; onAction: (a: Exclude<Action, null>) => void }) {
  const stays = useQuery({
    queryKey: ['admin', 'allocations', 'slot', slot.id],
    queryFn: () => adminApi.allocations({ activeOnly: true, slotId: slot.id }),
  })
  return (
    <Modal title={`Slot ${slot.code}`} onClose={onClose} dismissOnBackdrop>
      <div className="space-y-4">
        <p className="flex flex-wrap items-center gap-2 text-muted">
          {floorName(slot.floor)}
          <StatusBadge status={slot.status} label={statusLabel(slot.status)} />
          <span>{bayWord[bayState(slot)]}</span>
        </p>
        {slot.status === 'RESERVED' && <Notice tone="info">A reserved bay. Giving it to someone needs your confirmation.</Notice>}
        <h3 className="font-medium">Parked here</h3>
        {stays.isPending ? (
          <LoadingState />
        ) : stays.isError ? (
          <ErrorState message={errorMessage(stays.error)} onRetry={() => stays.refetch()} />
        ) : stays.data.length === 0 ? (
          <p className="text-muted">{slot.status === 'MAINTENANCE' ? 'Closed for maintenance.' : 'Nobody is parked here.'}</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {stays.data.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">{s.employeeName}</p>
                  <p className="text-sm text-muted">
                    {s.vehicleNumber} · since {formatDay(s.allocatedAt)}
                    {s.movedFrom ? `, moved from ${s.movedFrom}` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" compact onClick={() => onAction({ kind: 'move', stay: s })}>
                    Move
                  </Button>
                  <Button variant="secondary" compact onClick={() => onAction({ kind: 'release', stay: s })}>
                    Release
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
          <Button onClick={() => onAction({ kind: 'edit', slot })}>Edit slot</Button>
        </div>
      </div>
    </Modal>
  )
}
