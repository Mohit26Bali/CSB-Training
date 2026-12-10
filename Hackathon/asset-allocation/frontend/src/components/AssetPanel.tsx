import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { adminApi } from '../api/endpoints'
import type { Asset, Assignment } from '../api/types'
import { EVENT_TITLES, formatDateTime, formatDay, formatMoney, outcomeText, statusLabel } from '../format'
import { AssetForm, AssignDialog, CheckInDialog, DueDialog, NoteDialog, StatusDialog, TransferDialog, type NoteKind } from './Dialogs'
import { Button, CategoryIcon, Chip, ConditionBadge, ErrorState, LoadingState, Modal, Segmented, StatusBadge } from './ui'

type Open =
  | { kind: 'assign' | 'edit' }
  | { kind: 'checkin' | 'transfer' | 'due'; assignment: Assignment }
  | { kind: 'note'; note: NoteKind }
  | { kind: 'status'; to: 'IN_REPAIR' | 'AVAILABLE' | 'RETIRED' }
  | null

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}

/** What can be done with the asset right now. */
function Actions({ asset, current, onOpen }: { asset: Asset; current: Assignment | undefined; onOpen: (o: Open) => void }) {
  const held = asset.status === 'ASSIGNED' || asset.status === 'RETURN_REQUESTED'
  return (
    <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
      {asset.status === 'AVAILABLE' && <Button onClick={() => onOpen({ kind: 'assign' })}>Assign</Button>}
      {held && current && (
        <>
          <Button onClick={() => onOpen({ kind: 'checkin', assignment: current })}>Check in</Button>
          <Button variant="secondary" onClick={() => onOpen({ kind: 'transfer', assignment: current })}>
            Transfer
          </Button>
          <Button variant="secondary" onClick={() => onOpen({ kind: 'due', assignment: current })}>
            Due date
          </Button>
          {current.canCancel && (
            <Button variant="secondary" onClick={() => onOpen({ kind: 'note', note: 'cancel' })}>
              Cancel hand-over
            </Button>
          )}
        </>
      )}
      {asset.status === 'AVAILABLE' && (
        <Button variant="secondary" onClick={() => onOpen({ kind: 'status', to: 'IN_REPAIR' })}>
          Send to repair
        </Button>
      )}
      {asset.status === 'IN_REPAIR' && <Button onClick={() => onOpen({ kind: 'status', to: 'AVAILABLE' })}>Repaired</Button>}
      {asset.status === 'LOST' && <Button onClick={() => onOpen({ kind: 'note', note: 'found' })}>Found</Button>}
      {asset.status !== 'RETIRED' && (
        <Button variant="secondary" onClick={() => onOpen({ kind: 'edit' })}>
          Edit
        </Button>
      )}
      {asset.status !== 'LOST' && asset.status !== 'RETIRED' && (
        <Button variant="secondary" onClick={() => onOpen({ kind: 'note', note: 'lost' })}>
          Mark as lost
        </Button>
      )}
      {(asset.status === 'AVAILABLE' || asset.status === 'IN_REPAIR' || asset.status === 'LOST') && (
        <Button variant="secondary" onClick={() => onOpen({ kind: 'status', to: 'RETIRED' })}>
          Retire
        </Button>
      )}
    </div>
  )
}

/** A drawer with the asset's facts, what can be done with it, who has had it, and every change made to it. */
export function AssetPanel({ assetId, onClose }: { assetId: number; onClose: () => void }) {
  const [open, setOpen] = useState<Open>(null)
  const [tab, setTab] = useState<'history' | 'log'>('history')
  const asset = useQuery({ queryKey: ['asset', assetId], queryFn: () => adminApi.asset(assetId) })
  const history = useQuery({ queryKey: ['history', assetId], queryFn: () => adminApi.history(assetId) })
  const events = useQuery({ queryKey: ['events', assetId], queryFn: () => adminApi.events(assetId) })

  const a = asset.data
  const current = history.data?.find((h) => h.status === 'ASSIGNED' || h.status === 'RETURN_REQUESTED')
  const close = () => setOpen(null)

  // an action dialog replaces the drawer while it is open, so there is never a dialog on top of a dialog
  if (a && open) {
    if (open.kind === 'assign') return <AssignDialog asset={a} onClose={close} />
    if (open.kind === 'edit') return <AssetForm asset={a} onClose={close} />
    if (open.kind === 'checkin') return <CheckInDialog assignment={open.assignment} onClose={close} />
    if (open.kind === 'transfer') return <TransferDialog assignment={open.assignment} onClose={close} />
    if (open.kind === 'due') return <DueDialog assignment={open.assignment} onClose={close} />
    if (open.kind === 'note') return <NoteDialog kind={open.note} asset={a} assignmentId={current?.id} onClose={close} />
    if (open.kind === 'status') return <StatusDialog asset={a} to={open.to} onClose={close} />
  }

  return (
    <Modal variant="drawer" title={a ? `${a.assetTag}: ${a.name}` : 'Asset'} onClose={onClose} dismissOnBackdrop>
      {asset.isLoading && <LoadingState label="Loading the asset…" />}
      {asset.isError && <ErrorState message={errorMessage(asset.error)} onRetry={() => void asset.refetch()} />}
      {a && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <CategoryIcon category={a.category} />
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={a.status} />
              <ConditionBadge condition={a.condition} />
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <Fact label="Category" value={statusLabel(a.category)} />
            <Fact label="Serial number" value={a.serialNumber} />
            <Fact label="Brand and model" value={[a.brand, a.model].filter(Boolean).join(' ') || '—'} />
            <Fact label="Bought" value={formatDay(a.purchaseDate)} />
            <Fact label="Price" value={formatMoney(a.purchasePrice)} />
            <Fact label="With" value={a.holderName ?? 'Nobody'} />
            {current?.dueDate && <Fact label="Due back" value={formatDay(current.dueDate)} />}
          </dl>
          {current?.overdue && <Chip tone="bad" text="Past its due date" />}
          {a.notes && <p className="text-muted">{a.notes}</p>}
          <Actions asset={a} current={current} onOpen={setOpen} />

          <div className="border-t border-line pt-4">
            <Segmented
              label="Past"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'history', label: 'Who had it' },
                { value: 'log', label: 'Change log' },
              ]}
            />
            {tab === 'history' && (
              <section aria-label="Who had it" className="mt-3">
                {history.data?.length === 0 && <p className="text-muted">It has never been handed out.</p>}
                <ol className="divide-y divide-line">
                  {history.data?.map((h) => (
                    <li key={h.id} className="py-3">
                      <p className="font-medium">
                        {h.employeeName} · {outcomeText(h.status)}
                      </p>
                      <p className="text-sm text-muted">
                        {formatDay(h.assignedAt)} to {h.returnedAt ? formatDay(h.returnedAt) : 'now'}
                        {h.conditionIn && ` · came back ${h.conditionIn.toLowerCase()}`}
                        {h.directCheckIn && ' · without a return request'}
                      </p>
                      {(h.receiveNote ?? h.note) && <p className="text-sm">{h.receiveNote ?? h.note}</p>}
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {tab === 'log' && (
              <section aria-label="Change log" className="mt-3">
                <ol className="divide-y divide-line">
                  {events.data?.map((e) => (
                    <li key={e.id} className="py-3">
                      <p className="font-medium">{EVENT_TITLES[e.type] ?? statusLabel(e.type)}</p>
                      <p className="text-sm text-muted">
                        {formatDateTime(e.at)} · {e.actor}
                      </p>
                      {e.detail && <p className="text-sm">{e.detail}</p>}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      )}
    </Modal>
  )
}
