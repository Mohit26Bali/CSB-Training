import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { customerApi } from '../../api/endpoints'
import type { Slot } from '../../api/types'
import { ProviderPhoto } from '../../components/ProviderPhoto'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, TextAreaField } from '../../components/ui'
import { addDays, formatTime, isoDay, longDay, parseDay, weekday } from '../../dates'
import { cancelDeadline, plural, timeRange } from '../../format'

const WINDOW = 7

export function ProviderPage() {
  const id = Number(useParams().id)
  const [today] = useState(() => isoDay(new Date()))
  const [from, setFrom] = useState(today)
  const [day, setDay] = useState<string | null>(null)
  const [picked, setPicked] = useState<Slot | null>(null)

  const providers = useQuery({ queryKey: ['providers', ''], queryFn: () => customerApi.providers() })
  const provider = providers.data?.find((p) => p.id === id)
  const slots = useQuery({ queryKey: ['slots', id, from], queryFn: () => customerApi.slots(id, from, WINDOW), placeholderData: (previous) => previous })

  const dates = Array.from({ length: WINDOW }, (_, i) => addDays(from, i))
  const byDay = (d: string) => (slots.data ?? []).filter((s) => s.start.slice(0, 10) === d)
  const openOn = (d: string) => byDay(d).filter((s) => s.status === 'AVAILABLE')
  const selected = day && dates.includes(day) ? day : (dates.find((d) => openOn(d).length > 0) ?? dates[0])
  const nextWithOpenings = dates.find((d) => d > selected && openOn(d).length > 0)
  const move = (days: number) => {
    const next = addDays(from, days)
    setFrom(next < today ? today : next)
    setDay(null)
  }

  if (providers.isError) return <ErrorState message={errorMessage(providers.error)} onRetry={() => providers.refetch()} />
  if (!providers.isPending && !provider) {
    return (
      <EmptyState
        title="That provider does not exist"
        action={
          <Link to="/providers" className="btn btn-secondary">
            Back to providers
          </Link>
        }
      />
    )
  }

  const open = openOn(selected)
  const taken = byDay(selected).length - open.length

  return (
    <>
      <p className="mb-3">
        <Link to="/providers" className="link">
          All providers
        </Link>
      </p>
      {provider && (
        <header className="card flex flex-wrap items-center gap-5 p-5 sm:p-6">
          <ProviderPhoto name={provider.name} title={provider.title} className="size-24 text-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-3xl font-medium tracking-tight">{provider.name}</h1>
            <p className="font-medium text-accent">{provider.title}</p>
            {provider.location && <p className="text-muted">{provider.location}</p>}
            {provider.description && <p className="mt-1 max-w-[62ch]">{provider.description}</p>}
          </div>
        </header>
      )}

      <section aria-labelledby="pick" className="card mt-6 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="pick" className="font-display text-2xl font-medium">
            Pick a time
          </h2>
          <div className="flex gap-2">
            <Button variant="secondary" compact disabled={from <= today} onClick={() => move(-WINDOW)}>
              Earlier week
            </Button>
            <Button variant="secondary" compact onClick={() => move(WINDOW)}>
              Later week
            </Button>
          </div>
        </div>

        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7" aria-label="Days">
          {dates.map((d) => {
            const count = openOn(d).length
            const on = selected === d
            return (
              <li key={d}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDay(d)}
                  className={`flex min-h-20 w-full flex-col items-center justify-center border px-1 py-2 transition-colors ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:border-line-strong'}`}
                  style={{ borderRadius: 'var(--r-ctl)' }}
                >
                  <span className={`text-[0.8125rem] ${on ? '' : 'text-muted'}`}>{weekday(d)}</span>
                  <span className="font-display text-2xl font-medium leading-tight">{parseDay(d).getDate()}</span>
                  <span className={`text-[0.8125rem] font-medium ${on ? '' : count > 0 ? 'text-ready' : 'text-muted'}`}>{count > 0 ? `${count} open` : 'none'}</span>
                </button>
              </li>
            )
          })}
        </ul>

        <div className="mt-6" aria-live="polite">
          <h3 className="mb-3 font-semibold">{longDay(selected)}</h3>
          {slots.isPending ? (
            <LoadingState />
          ) : slots.isError ? (
            <ErrorState message={errorMessage(slots.error)} onRetry={() => slots.refetch()} />
          ) : open.length > 0 ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {open.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(s)}
                    className="relative flex min-h-14 w-full flex-col items-center justify-center border border-accent bg-accent-soft px-2 py-1.5 font-semibold text-ink transition-colors hover:bg-accent hover:text-accent-ink"
                    style={{ borderRadius: 'var(--r-ctl)' }}
                  >
                    <span>
                      <span className="sr-only">Book </span>
                      {formatTime(s.start)}
                    </span>
                    <span className="text-[0.8125rem] font-normal">{s.minutes} min</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No open times on this day.</p>
          )}
          {!slots.isPending && !slots.isError && taken > 0 && <p className="mt-3 text-muted">{plural(taken, 'other time')} on this day {taken === 1 ? 'is' : 'are'} already taken.</p>}
          {!slots.isPending && !slots.isError && open.length === 0 && (
            <div className="mt-3">
              {nextWithOpenings ? (
                <Button variant="secondary" compact onClick={() => setDay(nextWithOpenings)}>
                  Show {longDay(nextWithOpenings)}
                </Button>
              ) : (
                <Button variant="secondary" compact onClick={() => move(WINDOW)}>
                  Look in the following week
                </Button>
              )}
            </div>
          )}
        </div>
      </section>
      {picked && provider && <BookModal slot={picked} providerName={provider.name} noticeHours={provider.noticeHours} onClose={() => setPicked(null)} />}
    </>
  )
}

function BookModal({ slot, providerName, noticeHours, onClose }: { slot: Slot; providerName: string; noticeHours: number; onClose: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const book = useMutation({
    mutationFn: () => customerApi.book(slot.id, reason),
    onSuccess: (a) => {
      toast.success(`${a.number} requested for ${longDay(a.start)}, ${formatTime(a.start)}`)
      queryClient.invalidateQueries()
      navigate('/appointments')
    },
    onError: (err) => {
      setError(err instanceof ApiError && err.fieldErrors.slotId ? err.fieldErrors.slotId : errorMessage(err))
      queryClient.invalidateQueries({ queryKey: ['slots'] })
    },
  })

  return (
    <Modal title="Request this appointment" onClose={onClose}>
      <div className="space-y-4">
        <div className="border-l-2 border-accent bg-accent-soft p-3">
          <p className="font-semibold">{providerName}</p>
          <p>
            {longDay(slot.start)}, {timeRange(slot.start, slot.end)} ({slot.minutes} minutes)
          </p>
        </div>
        {error && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {error}
          </p>
        )}
        <TextAreaField label="What is it about? (optional)" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} hint="Only this provider reads it. It may hold health information, and is erased 90 days after the appointment." />
        <p className="text-muted">The provider confirms your request. You can cancel until {cancelDeadline(slot.start, noticeHours)}; after that it is recorded as late.</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={book.isPending}>
            Back
          </Button>
          <Button loading={book.isPending} onClick={() => book.mutate()}>
            Request this time
          </Button>
        </div>
      </div>
    </Modal>
  )
}
