import type { BookingStatus } from '../api/types'

const steps = [
  { key: 'BOOKED', label: 'Booked' },
  { key: 'IN_SERVICE', label: 'In service' },
  { key: 'COMPLETED', label: 'Completed' },
] as const

/** Booked, in service, completed, with the steps reached filled in. Nothing is shown for a cancelled booking (its badge says so). */
export function Progress({ status }: { status: BookingStatus }) {
  if (status === 'CANCELLED') return null
  const current = steps.findIndex((s) => s.key === status)
  return (
    <ol className="flex max-w-sm gap-1" aria-label="Service progress">
      {steps.map((s, i) => (
        <li key={s.key} className="flex-1" aria-current={i === current ? 'step' : undefined}>
          <span aria-hidden="true" className={`block h-1.5 ${i <= current ? 'bg-accent' : 'bg-sunken'}`} />
          <span className={`text-[0.8125rem] ${i === current ? 'font-semibold' : 'text-muted'}`}>{s.label}</span>
        </li>
      ))}
    </ol>
  )
}
