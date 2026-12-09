import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { managerApi, requestApi } from '../api/endpoints'
import type { MaintenanceRequest, RequestStatus } from '../api/types'
import { categoryLabel, statusLabel, technicianOptions, tradeMismatch } from '../format'
import { useRefreshAll } from '../queries'
import { Confirm, Notice } from './parts'
import { useToast } from './Toast'
import { Button, LoadingState, Modal, TextAreaField } from './ui'

/** The buttons of a dialog: the main action on the left, cancel beside it. */
function Actions({ busy, label, onClose, disabled }: { busy: boolean; label: string; onClose: () => void; disabled?: boolean }) {
  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <Button type="submit" loading={busy} disabled={disabled}>
        {label}
      </Button>
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
    </div>
  )
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <div className="mt-4">
      <Notice tone="bad">{message}</Notice>
    </div>
  ) : null
}

/* ------------------------------------------------------------------ manager */

/** Pick a technician. One of the wrong trade needs an explicit confirmation, which the server also insists on. */
export function AssignDialog({ request, onClose }: { request: MaintenanceRequest; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const technicians = useQuery({ queryKey: ['technicians'], queryFn: managerApi.technicians })
  const [chosen, setChosen] = useState<number | null>(request.technicianId)
  const [confirmed, setConfirmed] = useState(false)
  const options = technicianOptions(technicians.data ?? [], request.category)
  const picked = options.find((t) => t.id === chosen)
  const mismatch = picked ? tradeMismatch(picked.trade, request.category) : false
  const same = chosen === request.technicianId

  const assign = useMutation({
    mutationFn: () => managerApi.assign(request.id, chosen as number, mismatch && confirmed),
    onSuccess: (r) => {
      toast.success(`${r.number} assigned to ${r.technicianName}`)
      refresh()
      onClose()
    },
  })

  return (
    <Modal title={request.technicianId ? 'Reassign' : 'Assign a technician'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (chosen !== null) assign.mutate()
        }}
      >
        <p className="text-muted">
          {request.number} · {categoryLabel(request.category)} · {request.location}
        </p>
        {technicians.isLoading ? (
          <LoadingState label="Loading technicians…" />
        ) : (
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-medium text-ink">Technician</legend>
            <div className="space-y-2">
              {options.map((t) => (
                <label key={t.id} className={`flex min-h-12 cursor-pointer items-center gap-3 border p-3 ${chosen === t.id ? 'border-accent bg-accent-soft' : 'border-line'} ${!t.active ? 'cursor-not-allowed opacity-60' : ''}`}>
                  <input
                    type="radio"
                    name="technician"
                    className="size-4 accent-[var(--accent)]"
                    checked={chosen === t.id}
                    disabled={!t.active}
                    onChange={() => {
                      setChosen(t.id)
                      setConfirmed(false)
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">{t.name}</span>
                    <span className="block text-sm text-muted">
                      {categoryLabel(t.trade)} · {t.active ? `${t.activeJobs} active ${t.activeJobs === 1 ? 'job' : 'jobs'}` : 'Unavailable'}
                      {t.trade === request.category ? ' · right trade' : ''}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {mismatch && picked && (
          <div className="mt-4 space-y-2">
            <Notice>
              {picked.name} is a {categoryLabel(picked.trade).toLowerCase()} technician, and this is a {categoryLabel(request.category).toLowerCase()} request.
            </Notice>
            <Confirm checked={confirmed} onChange={setConfirmed}>
              Assign {picked.name} anyway
            </Confirm>
          </div>
        )}
        <FormError message={assign.isError ? errorMessage(assign.error) : null} />
        <Actions busy={assign.isPending} label={request.technicianId ? 'Reassign' : 'Assign'} onClose={onClose} disabled={chosen === null || same || (mismatch && !confirmed)} />
      </form>
    </Modal>
  )
}

const REMARK_TITLES: Record<string, { title: string; label: string; hint: string }> = {
  START: { title: 'Start work', label: 'Start work', hint: 'Optional. The resident sees this note.' },
  CLOSE: { title: 'Close the request', label: 'Close request', hint: 'Optional. A closed request is final.' },
  REWORK: { title: 'Send back for more work', label: 'Send back', hint: 'Say what still needs doing. The resident sees this note.' },
}

/** Start work, close, or send resolved work back: one move with an optional remark, which is kept in the history. */
export function RemarkDialog({ request, kind, onClose }: { request: MaintenanceRequest; kind: 'START' | 'CLOSE' | 'REWORK'; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [notes, setNotes] = useState('')
  const target: RequestStatus = kind === 'CLOSE' ? 'CLOSED' : 'IN_PROGRESS'
  const move = useMutation({
    mutationFn: () => managerApi.setStatus(request.id, target, notes.trim() || undefined),
    onSuccess: (r) => {
      toast.success(`${r.number} is now ${statusLabel(r.status).toLowerCase()}`)
      refresh()
      onClose()
    },
  })
  const text = REMARK_TITLES[kind]
  return (
    <Modal title={text.title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          move.mutate()
        }}
      >
        <p className="text-muted">
          {request.number} · {request.location}
        </p>
        <div className="mt-4">
          <TextAreaField label="Remark" hint={text.hint} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </div>
        <FormError message={move.isError ? errorMessage(move.error) : null} />
        <Actions busy={move.isPending} label={text.label} onClose={onClose} />
      </form>
    </Modal>
  )
}

/** Resolving needs notes on what was done, which the resident reads. */
export function ResolveDialog({ request, onClose }: { request: MaintenanceRequest; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const resolve = useMutation({
    mutationFn: () => managerApi.setStatus(request.id, 'RESOLVED', notes.trim()),
    onSuccess: (r) => {
      toast.success(`${r.number} resolved`)
      refresh()
      onClose()
    },
    onError: (e) => setError(errorMessage(e)),
  })
  return (
    <Modal title="Resolve the request" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!notes.trim()) return setError('Say what was done: the resident reads this.')
          setError(null)
          resolve.mutate()
        }}
        noValidate
      >
        <p className="text-muted">
          {request.number} · {request.location}
        </p>
        <div className="mt-4">
          <TextAreaField label="What was done" hint="The resident reads this." value={notes} onChange={(e) => setNotes(e.target.value)} error={error ?? undefined} maxLength={1000} autoFocus />
        </div>
        <Actions busy={resolve.isPending} label="Mark resolved" onClose={onClose} />
      </form>
    </Modal>
  )
}

/** Close this request as a repeat of another one that is still being dealt with. */
export function DuplicateDialog({ request, onClose }: { request: MaintenanceRequest; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [original, setOriginal] = useState<number | null>(null)
  const candidates = useQuery({ queryKey: ['queue', 'duplicates', request.id], queryFn: () => managerApi.queue({ active: true, category: request.category, size: 50 }) })
  const options = (candidates.data ?? []).filter((r) => r.id !== request.id)
  const link = useMutation({
    mutationFn: () => managerApi.duplicateOf(request.id, original as number),
    onSuccess: (r) => {
      toast.success(`${r.number} closed as a duplicate of ${r.duplicateOf}`)
      refresh()
      onClose()
    },
  })
  return (
    <Modal title="Mark as a duplicate" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (original !== null) link.mutate()
        }}
      >
        <p className="text-muted">
          {request.number} will be closed, and its report counted on the request you pick.
        </p>
        {candidates.isLoading ? (
          <LoadingState label="Finding similar requests…" />
        ) : options.length === 0 ? (
          <p className="mt-4">
            <Notice tone="info">There is no other active {categoryLabel(request.category).toLowerCase()} request to link this to.</Notice>
          </p>
        ) : (
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-medium text-ink">The original request</legend>
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {options.map((r) => (
                <label key={r.id} className={`flex min-h-12 cursor-pointer items-start gap-3 border p-3 ${original === r.id ? 'border-accent bg-accent-soft' : 'border-line'}`}>
                  <input type="radio" name="original" className="mt-1 size-4 accent-[var(--accent)]" checked={original === r.id} onChange={() => setOriginal(r.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">
                      {r.number} · {r.location}
                    </span>
                    <span className="block text-sm text-muted">
                      {statusLabel(r.status)} · {r.description.length > 90 ? r.description.slice(0, 87) + '…' : r.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <FormError message={link.isError ? errorMessage(link.error) : null} />
        <Actions busy={link.isPending} label="Mark as duplicate" onClose={onClose} disabled={original === null} />
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ resident */

export function CancelDialog({ request, onClose }: { request: MaintenanceRequest; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [reason, setReason] = useState('')
  const cancel = useMutation({
    mutationFn: () => requestApi.cancel(request.id, reason.trim() || undefined),
    onSuccess: (r) => {
      toast.success(`${r.number} cancelled`)
      refresh()
      onClose()
    },
  })
  return (
    <Modal title="Cancel this request?" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          cancel.mutate()
        }}
      >
        <p className="text-muted">
          {request.number} · {request.location}. A cancelled request is final.
        </p>
        <div className="mt-4">
          <TextAreaField label="Why (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
        </div>
        <FormError message={cancel.isError ? errorMessage(cancel.error) : null} />
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="submit" variant="danger" loading={cancel.isPending}>
            Cancel the request
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function ReopenDialog({ request, onClose }: { request: MaintenanceRequest; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reopen = useMutation({
    mutationFn: () => requestApi.reopen(request.id, reason.trim()),
    onSuccess: (r) => {
      toast.success(`${r.number} sent back to the team`)
      refresh()
      onClose()
    },
    onError: (e) => setError(errorMessage(e)),
  })
  return (
    <Modal title="It is not fixed" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!reason.trim()) return setError('Say what is still wrong.')
          setError(null)
          reopen.mutate()
        }}
        noValidate
      >
        <p className="text-muted">
          {request.number} goes back to the team, with what you write here.
        </p>
        <div className="mt-4">
          <TextAreaField label="What is still wrong" value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} maxLength={1000} autoFocus />
        </div>
        <Actions busy={reopen.isPending} label="Send it back" onClose={onClose} />
      </form>
    </Modal>
  )
}
