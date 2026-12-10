import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Visit } from '../api/types'
import { duration, expected, formatDateTime } from '../format'
import { useMutation } from '@tanstack/react-query'
import { errorMessage } from '../api/client'
import { gateApi } from '../api/endpoints'
import { useRefreshAll } from '../queries'
import { CheckInDialog, GateDialog } from './Dialogs'
import { useToast } from './Toast'
import { Button, StatusBadge } from './ui'

export function Tags({ v }: { v: Visit }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status={v.status} label={v.lapsed ? 'Did not come' : undefined} />
      {v.walkIn && <span className="rounded-sm bg-accent-soft px-2.5 py-1 text-[0.8125rem] font-semibold leading-none text-accent">Walk-in</span>}
      {v.overstayed && <span className="rounded-sm bg-bad-soft px-2.5 py-1 text-[0.8125rem] font-semibold leading-none text-bad">Not checked out</span>}
      <span className="font-mono text-sm text-muted">{v.passCode}</span>
    </div>
  )
}

export function Times({ v }: { v: Visit }) {
  return (
    <p className="text-sm text-muted">
      {expected(v)}
      {v.checkedInAt && ` · in ${formatDateTime(v.checkedInAt)}`}
      {v.checkedOutAt && ` · out ${formatDateTime(v.checkedOutAt)}`}
      {v.minutesInside !== null && ` · inside ${duration(v.minutesInside)}`}
    </p>
  )
}

/** What security can do with a visit, given where it stands. In a list, buttons carry the visitor's name. */
export function GateActions({ visit: v, inList, canUndo }: { visit: Visit; inList?: boolean; canUndo?: boolean }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [dialog, setDialog] = useState<'in' | 'refuse' | 'close' | 'undo' | null>(null)
  const out = useMutation({
    mutationFn: () => gateApi.checkOut(v.id, ''),
    onSuccess: (done) => {
      toast.success(`${done.visitorName} is checked out`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const named = (label: string) => (inList ? `${label} ${v.visitorName}` : undefined)
  if (!v.canCheckIn && !v.canCheckOut) return null
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={inList ? `Actions for ${v.visitorName}` : 'Actions'}>
      {v.canCheckIn && (
        <>
          <Button compact={inList} onClick={() => setDialog('in')} aria-label={named('Check in')}>
            Check in
          </Button>
          <Button variant="secondary" compact={inList} onClick={() => setDialog('refuse')} aria-label={named('Refuse')}>
            Refuse
          </Button>
        </>
      )}
      {v.canCheckOut && (
        <Button compact={inList} loading={out.isPending} onClick={() => (v.overstayed ? setDialog('close') : out.mutate())} aria-label={named('Check out')}>
          Check out
        </Button>
      )}
      {v.canCheckOut && canUndo && (
        <Button variant="secondary" compact={inList} onClick={() => setDialog('undo')}>
          Undo check-in
        </Button>
      )}
      {dialog === 'in' && <CheckInDialog visit={v} onClose={() => setDialog(null)} />}
      {dialog && dialog !== 'in' && <GateDialog visit={v} kind={dialog} onClose={() => setDialog(null)} />}
    </div>
  )
}

export function VisitCard({ v, gate, extra }: { v: Visit; gate?: boolean; extra?: React.ReactNode }) {
  return (
    <article className={`card space-y-2 p-4 ${v.overstayed ? 'border-bad' : ''}`} aria-label={`${v.visitorName}, ${v.passCode}`}>
      <Tags v={v} />
      <h2 className="break-words font-display text-xl">{v.visitorName}</h2>
      <p className="break-words">
        {v.company ? `${v.company} · ` : ''}
        {v.purpose}
        {gate && <span className="text-muted"> · to see {v.hostName}</span>}
      </p>
      <Times v={v} />
      {v.closeReason && <p className="line-clamp-2 text-sm">{v.closeReason}</p>}
      <div className="flex flex-wrap gap-2">
        <Link to={`${gate ? '/gate' : '/invitations'}/${v.id}`} className="btn btn-secondary btn-compact" aria-label={`Open ${v.visitorName}, ${v.passCode}`}>
          Open
        </Link>
        {extra}
      </div>
    </article>
  )
}
