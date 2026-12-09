import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { managerApi, requestApi } from '../api/endpoints'
import type { MaintenanceRequest } from '../api/types'
import { categoryLabel, rowAction } from '../format'
import { useRefreshAll } from '../queries'
import { AssignDialog, CancelDialog, DuplicateDialog, RemarkDialog, ReopenDialog, ResolveDialog } from './Dialogs'
import { Confirm, Notice } from './parts'
import { RequestFacts, Timeline } from './RequestParts'
import { useToast } from './Toast'
import { Button, ErrorState, LoadingState, Modal, PriorityBadge, StatusBadge, TextAreaField } from './ui'

type DialogKind = 'assign' | 'start' | 'resolve' | 'close' | 'rework' | 'duplicate' | 'cancel' | 'reopen'

/**
 * One request, opened from a list: what it is, the actions that are open to this person, a note box, and the history. A manager and a
 * resident see the same panel with different actions (and the resident never gets internal notes). While a dialog is open the panel steps
 * aside, so only one layer ever holds the keyboard.
 */
export function RequestPanel({ id, mode, onClose }: { id: number; mode: 'manager' | 'resident'; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const manager = mode === 'manager'
  const request = useQuery({ queryKey: ['request', id], queryFn: () => requestApi.get(id) })
  const events = useQuery({ queryKey: ['events', id], queryFn: () => requestApi.events(id) })
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [note, setNote] = useState('')
  const [internal, setInternal] = useState(false)

  const send = useMutation({
    mutationFn: () => (manager ? managerApi.note(id, note.trim(), internal) : requestApi.note(id, note.trim())),
    onSuccess: () => {
      toast.success(internal ? 'Internal note added' : 'Note added')
      setNote('')
      refresh()
    },
  })
  const confirm = useMutation({
    mutationFn: () => requestApi.confirm(id),
    onSuccess: (r) => {
      toast.success(`${r.number} closed. Thank you.`)
      refresh()
    },
  })

  const r = request.data
  const close = () => setDialog(null)
  if (r && dialog) {
    if (dialog === 'assign') return <AssignDialog request={r} onClose={close} />
    if (dialog === 'start') return <RemarkDialog request={r} kind="START" onClose={close} />
    if (dialog === 'close') return <RemarkDialog request={r} kind="CLOSE" onClose={close} />
    if (dialog === 'rework') return <RemarkDialog request={r} kind="REWORK" onClose={close} />
    if (dialog === 'resolve') return <ResolveDialog request={r} onClose={close} />
    if (dialog === 'duplicate') return <DuplicateDialog request={r} onClose={close} />
    if (dialog === 'cancel') return <CancelDialog request={r} onClose={close} />
    if (dialog === 'reopen') return <ReopenDialog request={r} onClose={close} />
  }

  const canNote = manager || r?.residentActions.includes('NOTE')
  return (
    <Modal title={r ? `${r.number}: ${categoryLabel(r.category)}` : 'Request'} onClose={onClose} variant="drawer" dismissOnBackdrop>
      {request.isLoading && <LoadingState label="Loading the request…" />}
      {request.isError && <ErrorState message={errorMessage(request.error)} onRetry={() => void request.refetch()} />}
      {r && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            <PriorityBadge priority={r.priority} />
            {r.overdue && <span className="text-sm font-semibold text-bad">Overdue</span>}
          </div>

          {manager && r.tradeMismatch && <Notice>The technician on this request is not of this trade. The assignment was confirmed.</Notice>}
          {!manager && r.status === 'RESOLVED' && <Notice tone="info">The team says this is fixed. Is it?</Notice>}

          <RequestFacts request={r} manager={manager} />

          <section aria-label="What was reported">
            <h3 className="font-display text-lg font-semibold">What was reported</h3>
            <p className="mt-1 whitespace-pre-line">{r.description}</p>
          </section>

          {r.resolutionNotes && (
            <section aria-label="What was done">
              <h3 className="font-display text-lg font-semibold">What was done</h3>
              <p className="mt-1 whitespace-pre-line">{r.resolutionNotes}</p>
            </section>
          )}

          <Actions request={r} manager={manager} busy={confirm.isPending} onDialog={setDialog} onConfirm={() => confirm.mutate()} />
          {confirm.isError && <Notice tone="bad">{errorMessage(confirm.error)}</Notice>}

          {canNote && (
            <form
              className="border-t border-line pt-5"
              onSubmit={(e) => {
                e.preventDefault()
                if (note.trim()) send.mutate()
              }}
            >
              <TextAreaField label={manager ? 'Add a note' : 'Add a detail'} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
              {manager && (
                <Confirm checked={internal} onChange={setInternal}>
                  Internal: the resident will not see it
                </Confirm>
              )}
              {send.isError && <p className="mb-2 text-sm font-medium text-bad">{errorMessage(send.error)}</p>}
              <Button type="submit" variant="secondary" compact loading={send.isPending} disabled={!note.trim()}>
                Add note
              </Button>
            </form>
          )}

          <section aria-label="History" className="border-t border-line pt-5">
            <h3 className="mb-3 font-display text-lg font-semibold">History</h3>
            <Timeline events={events.data} loading={events.isLoading} />
          </section>
        </div>
      )}
      <div className="mt-6 border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose}>
          Close panel
        </Button>
      </div>
    </Modal>
  )
}

/** The buttons for what this person can do next with this request. One filled button, the others quiet. */
function Actions({ request: r, manager, busy, onDialog, onConfirm }: { request: MaintenanceRequest; manager: boolean; busy: boolean; onDialog: (k: DialogKind) => void; onConfirm: () => void }) {
  if (manager) {
    const next = rowAction(r.status)
    const active = r.status === 'OPEN' || r.status === 'ASSIGNED' || r.status === 'IN_PROGRESS'
    return (
      <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
        {next === 'assign' && <Button onClick={() => onDialog('assign')}>Assign a technician</Button>}
        {next === 'start' && <Button onClick={() => onDialog('start')}>Start work</Button>}
        {next === 'resolve' && <Button onClick={() => onDialog('resolve')}>Resolve</Button>}
        {next === 'close' && <Button onClick={() => onDialog('close')}>Close request</Button>}
        {r.status === 'RESOLVED' && (
          <Button variant="secondary" onClick={() => onDialog('rework')}>
            Send back for more work
          </Button>
        )}
        {(r.status === 'ASSIGNED' || r.status === 'IN_PROGRESS') && (
          <Button variant="secondary" onClick={() => onDialog('assign')}>
            Reassign
          </Button>
        )}
        {active && (
          <Button variant="secondary" onClick={() => onDialog('duplicate')}>
            Mark as duplicate
          </Button>
        )}
      </div>
    )
  }
  if (r.residentActions.length === 0 || r.residentActions.every((a) => a === 'NOTE')) return null
  return (
    <div className="flex flex-wrap gap-3" role="group" aria-label="Actions">
      {r.residentActions.includes('CONFIRM') && (
        <Button loading={busy} onClick={onConfirm}>
          Yes, it is fixed
        </Button>
      )}
      {r.residentActions.includes('REOPEN') && (
        <Button variant="secondary" onClick={() => onDialog('reopen')}>
          It is not fixed
        </Button>
      )}
      {r.residentActions.includes('CANCEL') && (
        <Button variant="secondary" onClick={() => onDialog('cancel')}>
          Cancel this request
        </Button>
      )}
    </div>
  )
}
