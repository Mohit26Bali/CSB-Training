import type { ReactNode } from 'react'
import type { MaintenanceRequest, RequestEvent } from '../api/types'
import { ageChip, categoryLabel, dueChip, eventSentence, formatDateTime, plural } from '../format'
import { Chip, PriorityBadge } from './ui'

/** The history of a request, oldest first, one plain sentence per line with who and when. */
export function Timeline({ events, loading }: { events: RequestEvent[] | undefined; loading?: boolean }) {
  if (loading || !events) return <p className="text-muted">Loading the history…</p>
  return (
    <ol aria-label="History" className="space-y-0">
      {events.map((e, i) => (
        <li key={e.id} className="flex gap-3">
          <span className="flex flex-col items-center">
            <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${e.internal ? 'border-2 border-line-strong bg-surface' : 'bg-accent'}`} aria-hidden="true" />
            {i < events.length - 1 && <span className="w-px flex-1 bg-line-strong" aria-hidden="true" />}
          </span>
          <div className="min-w-0 pb-4">
            <p className="font-semibold text-ink">{eventSentence(e)}</p>
            <p className="text-sm text-muted">
              {e.actorName} · {formatDateTime(e.at)}
            </p>
            {e.internal && <p className="mt-0.5 text-sm font-medium text-muted">Not visible to the resident</p>}
            {e.note && <p className="mt-1 whitespace-pre-line border-l-2 border-line-strong pl-3 text-ink">{e.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium text-ink">{children}</dd>
    </div>
  )
}

/** The facts about a request, for the panel. The manager also sees who reported it. */
export function RequestFacts({ request: r, manager }: { request: MaintenanceRequest; manager: boolean }) {
  const due = dueChip(r)
  const age = ageChip(r)
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      <Fact label="Kind of problem">{categoryLabel(r.category)}</Fact>
      <Fact label="Where">{r.location}</Fact>
      <Fact label="Priority">
        <PriorityBadge priority={r.priority} />
      </Fact>
      {manager && <Fact label="Reported by">{r.residentName}</Fact>}
      <Fact label="Reported">{formatDateTime(r.createdAt)}</Fact>
      {due && (
        <Fact label="Target">
          <Chip {...due} />
        </Fact>
      )}
      {age && (
        <Fact label="Waiting">
          <Chip {...age} />
        </Fact>
      )}
      <Fact label="Technician">{r.technicianName ?? 'Not assigned yet'}</Fact>
      {r.reports > 1 && <Fact label="Reports">{plural(r.reports, 'resident')} reported this</Fact>}
      {r.reopenCount > 0 && <Fact label="Sent back">{plural(r.reopenCount, 'time')}</Fact>}
      {r.duplicateOf && <Fact label="Duplicate of">{r.duplicateOf}</Fact>}
    </dl>
  )
}
