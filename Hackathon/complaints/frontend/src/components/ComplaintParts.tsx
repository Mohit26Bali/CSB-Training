import type { Complaint, TimelineEvent } from '../api/types'
import { eventTitle, formatDateTime, targetText } from '../format'

/** The next promise in words; overdue is red and says so. */
export function Target({ complaint, forCustomer }: { complaint: Complaint; forCustomer?: boolean }) {
  const t = targetText(complaint, forCustomer)
  if (!t) return null
  const tone = t.tone === 'bad' ? 'text-bad font-semibold' : t.tone === 'warn' ? 'text-[var(--asked)] font-semibold' : 'text-muted'
  return <span className={`text-sm ${tone}`}>{t.text}</span>
}

const tones = {
  note: 'border-dashed border-line-strong bg-sunken',
  customer: 'border-accent bg-accent-soft',
  other: 'border-line bg-surface',
}

/** The whole conversation and every decision, oldest first. Internal notes only ever reach agents, and are marked. */
export function Timeline({ events }: { events: TimelineEvent[] }) {
  return (
    <ol className="space-y-3">
      {events.map((e) => {
        const tone = e.type === 'NOTE' ? tones.note : e.type === 'REPLY' && e.actorRole === 'CUSTOMER' ? tones.customer : tones.other
        return (
          <li key={e.id} className={`border p-3 sm:p-4 ${tone}`} style={{ borderRadius: 'var(--r-card)' }}>
            <p className="font-semibold">{eventTitle(e)}</p>
            <p className="text-sm text-muted">
              {e.actorName}
              {e.actorRole === 'SUPPORT_AGENT' && ' · support'} · {formatDateTime(e.createdAt)}
            </p>
            {e.note && e.type !== 'ASSIGNED' && <p className="mt-1 whitespace-pre-wrap break-words">{e.note}</p>}
          </li>
        )
      })}
    </ol>
  )
}
