import type { Visit } from '../api/types'
import { expected, passPattern } from '../format'

export function QrLike({ code }: { code: string }) {
  return (
    <svg viewBox="0 0 11 11" className="size-28 shrink-0 rounded bg-white p-1 text-black" role="img" aria-label={`Pass pattern for ${code}`} shapeRendering="crispEdges">
      {passPattern(code).map((row, r) => row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="currentColor" /> : null)))}
    </svg>
  )
}

/** The visitor's pass, ready to show on a phone or print. */
export function PassCard({ visit }: { visit: Visit }) {
  return (
    <section aria-label="Visitor pass" className="card overflow-hidden">
      <div className="border-b border-line bg-accent-soft px-4 py-3">
        <p className="text-sm text-muted">Visitor pass</p>
        <p className="font-mono text-2xl font-bold tracking-wider">{visit.passCode}</p>
      </div>
      <div className="flex flex-wrap items-center gap-4 p-4">
        <QrLike code={visit.passCode} />
        <div className="min-w-0">
          <p className="break-words font-semibold">{visit.visitorName}</p>
          <p className="text-sm">{expected(visit)}</p>
          <p className="text-sm text-muted">Meeting {visit.hostName}</p>
        </div>
      </div>
      <p className="border-t border-dashed border-line px-4 py-2 text-sm text-muted">Show this code at the security desk.</p>
    </section>
  )
}
