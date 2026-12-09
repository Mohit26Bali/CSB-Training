import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { requestApi } from '../api/endpoints'
import type { MaintenanceRequest, RequestStatus } from '../api/types'
import { ageChip, categoryLabel, dueChip, formatDateTime, statusLabel } from '../format'
import { useRefreshAll } from '../queries'
import { ReopenDialog } from './Dialogs'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Chip, PriorityBadge, StatusBadge } from './ui'

const STEPS: RequestStatus[] = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const STEP_LABEL: Record<string, string> = { OPEN: 'Reported', ASSIGNED: 'Assigned', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' }

/** The five steps a request goes through. The one it is at is marked with a word as well as a colour. A cancelled request has no journey. */
export function Journey({ status }: { status: RequestStatus }) {
  if (status === 'CANCELLED') return <p className="text-sm font-medium text-muted">Cancelled: this request was withdrawn.</p>
  const at = STEPS.indexOf(status)
  return (
    <ol aria-label="Progress" className="grid grid-cols-5 gap-1">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined} className="min-w-0">
          <span className={`block h-1.5 ${i <= at ? 'bg-accent' : 'bg-line-strong'}`} aria-hidden="true" />
          <span className={`mt-1 block truncate text-xs sm:text-sm ${i === at ? 'font-semibold text-ink' : 'text-muted'}`}>
            {STEP_LABEL[s]}
            {i === at && <span className="sr-only"> (now)</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** A resolved request asks the resident whether it really is fixed: yes closes it, no sends it back with a reason. */
function FixedPrompt({ request }: { request: MaintenanceRequest }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [reopening, setReopening] = useState(false)
  const confirm = useMutation({
    mutationFn: () => requestApi.confirm(request.id),
    onSuccess: (r) => {
      toast.success(`${r.number} closed. Thank you.`)
      refresh()
    },
  })
  return (
    <div className="space-y-3 border-t border-line pt-3">
      <Notice tone="info">The team says this is fixed. Is it?</Notice>
      {confirm.isError && <Notice tone="bad">{errorMessage(confirm.error)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button compact loading={confirm.isPending} onClick={() => confirm.mutate()}>
          Yes, it is fixed
        </Button>
        {request.residentActions.includes('REOPEN') && (
          <Button compact variant="secondary" onClick={() => setReopening(true)}>
            It is not fixed
          </Button>
        )}
      </div>
      {reopening && <ReopenDialog request={request} onClose={() => setReopening(false)} />}
    </div>
  )
}

/** A resident's request as a card: what, where, how it stands, and what to do next. */
export function RequestCard({ request: r, onOpen }: { request: MaintenanceRequest; onOpen: () => void }) {
  const due = dueChip(r)
  const age = ageChip(r)
  return (
    <article className="card space-y-3 p-4 sm:p-5" aria-label={`${r.number}, ${categoryLabel(r.category)}, ${r.location}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm text-muted">
            {r.number} · {categoryLabel(r.category)} · reported {formatDateTime(r.createdAt)}
          </p>
          <h2 className="font-display text-lg font-semibold text-ink">{r.location}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={r.status} />
          <PriorityBadge priority={r.priority} />
        </div>
      </div>
      <p className="line-clamp-2 text-ink">{r.description}</p>
      <Journey status={r.status} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="text-muted">{r.technicianName ? `Handled by ${r.technicianName}` : r.status === 'OPEN' ? 'Waiting to be assigned' : statusLabel(r.status)}</span>
          {due && <Chip {...due} />}
          {age && !due?.tone && <Chip {...age} />}
          {r.reports > 1 && <span className="text-muted">{r.reports} residents reported this</span>}
          {r.reopenCount > 0 && <span className="text-muted">Sent back {r.reopenCount === 1 ? 'once' : `${r.reopenCount} times`}</span>}
        </p>
        <Button variant="secondary" compact onClick={onOpen} aria-label={`Open ${r.number}, ${r.location}`}>
          Open
        </Button>
      </div>
      {r.status === 'RESOLVED' && r.residentActions.includes('CONFIRM') && <FixedPrompt request={r} />}
    </article>
  )
}
