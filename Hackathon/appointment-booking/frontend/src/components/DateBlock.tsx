import { parseDay } from '../dates'

/** A small square calendar tile: month, day number and weekday. */
export function DateBlock({ start, muted }: { start: string; muted?: boolean }) {
  const d = parseDay(start)
  return (
    <div className={`flex w-16 shrink-0 flex-col items-center justify-center self-start py-2 text-center ${muted ? 'bg-sunken text-muted' : 'bg-accent text-accent-ink'}`} aria-hidden="true">
      <span className="text-[0.8125rem] font-medium">{new Intl.DateTimeFormat(undefined, { month: 'short' }).format(d)}</span>
      <span className="font-display text-3xl font-medium leading-none">{d.getDate()}</span>
      <span className="text-[0.8125rem]">{new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(d)}</span>
    </div>
  )
}
