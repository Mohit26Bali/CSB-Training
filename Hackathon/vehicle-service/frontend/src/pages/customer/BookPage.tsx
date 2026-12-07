import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { customerApi } from '../../api/endpoints'
import type { BookingInput, DayLoad } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Plate, SelectField, TextAreaField } from '../../components/ui'
import { fits, formatDay, formatMoney, isoDay, parseDay, plural } from '../../format'

/** The server answers availability for at most 60 days at a time. */
const DAYS = 60
const PAGE = 14

export function BookPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const [form, setForm] = useState<BookingInput>({ vehicleId: Number(params.get('vehicle')) || '', serviceTypeId: '', serviceDate: '', notes: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)

  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: customerApi.vehicles })
  const vehicle = vehicles.data?.find((v) => v.id === form.vehicleId)
  const services = useQuery({ queryKey: ['catalog', vehicle?.type ?? 'CAR'], queryFn: () => customerApi.services(vehicle?.type) })
  const [from] = useState(() => isoDay(new Date()))
  const availability = useQuery({ queryKey: ['availability', from], queryFn: () => customerApi.availability(from, DAYS) })
  const service = services.data?.find((s) => s.id === form.serviceTypeId)
  const days = availability.data ?? []
  const span = service?.durationDays ?? 1

  const book = useMutation({
    mutationFn: () => customerApi.book(form),
    onSuccess: (b) => {
      toast.success(`${b.number} booked for ${formatDay(b.startDate)}`)
      queryClient.invalidateQueries()
      navigate('/services')
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors)
        setFormError(null)
      } else {
        setFieldErrors({})
        setFormError(errorMessage(err))
        queryClient.invalidateQueries({ queryKey: ['availability'] })
      }
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    book.mutate()
  }

  if (vehicles.isPending) return <LoadingState />
  if (vehicles.isError) return <ErrorState message={errorMessage(vehicles.error)} onRetry={() => vehicles.refetch()} />
  if (vehicles.data.length === 0) {
    return (
      <>
        <PageHeader title="Book a service" />
        <EmptyState
          title="Add a vehicle first"
          hint="You need a registered vehicle to book a service."
          action={
            <Link to="/vehicles" className="btn btn-primary">
              Add a vehicle
            </Link>
          }
        />
      </>
    )
  }

  const estimate = service?.estimatedCost != null ? formatMoney(service.estimatedCost) : '—'
  const shown = days.slice(offset, offset + PAGE)

  return (
    <>
      <PageHeader title="Book a service" subtitle="Choose the vehicle, the work and a day when a bay is free." />
      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          {formError && (
            <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
              {formError}
            </p>
          )}
          <section className="card p-5">
            <h2 className="mb-3 font-display text-2xl font-medium">1. Vehicle</h2>
            <SelectField label="Which vehicle?" value={form.vehicleId} onChange={(e) => setForm((f) => ({ ...f, vehicleId: Number(e.target.value) || '', serviceDate: '' }))} error={fieldErrors.vehicleId}>
              <option value="">Choose…</option>
              {vehicles.data.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.number} · {v.make} {v.model}
                </option>
              ))}
            </SelectField>
          </section>

          <section className="card p-5" aria-labelledby="step-service">
            <h2 id="step-service" className="mb-3 font-display text-2xl font-medium">
              2. Service
            </h2>
            {services.isPending ? (
              <LoadingState />
            ) : services.isError ? (
              <ErrorState message={errorMessage(services.error)} />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {services.data.map((s) => {
                  const on = form.serviceTypeId === s.id
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setForm((f) => ({ ...f, serviceTypeId: s.id, serviceDate: '' }))}
                        className={`relative flex h-full w-full flex-col border p-3 text-left transition-colors ${on ? 'border-accent bg-accent-soft outline-2 -outline-offset-2 outline-accent' : 'border-line bg-surface hover:border-line-strong'}`}
                        style={{ borderRadius: 'var(--r-ctl)' }}
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold">{s.name}</span>
                          <span className="font-semibold">{formatMoney(s.estimatedCost ?? s.basePrice)}</span>
                        </span>
                        <span className="mt-1 text-sm text-muted">{s.description}</span>
                        <span className="mt-2 text-sm font-medium">{plural(s.durationDays, 'day')}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {fieldErrors.serviceTypeId && <p className="mt-2 text-sm font-medium text-bad">{fieldErrors.serviceTypeId}</p>}
          </section>

          <section className="card p-5" aria-labelledby="step-day">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 id="step-day" className="font-display text-2xl font-medium">
                3. Day
              </h2>
              <div className="flex gap-2">
                <Button variant="secondary" compact disabled={offset === 0} onClick={() => setOffset(offset - PAGE)}>
                  Earlier days
                </Button>
                <Button variant="secondary" compact disabled={offset + PAGE >= days.length} onClick={() => setOffset(offset + PAGE)}>
                  Later days
                </Button>
              </div>
            </div>
            <p className="mb-3 text-muted">
              Each day shows the bays still free.{span > 1 && ` This service takes ${span} days, so all of them need a free bay.`}
            </p>
            {availability.isPending ? (
              <LoadingState />
            ) : availability.isError ? (
              <ErrorState message={errorMessage(availability.error)} onRetry={() => availability.refetch()} />
            ) : (
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7" aria-label="Service day">
                {shown.map((d, i) => (
                  <DayButton key={d.date} day={d} enabled={fits(days, offset + i, span)} selected={form.serviceDate === d.date} onPick={() => setForm((f) => ({ ...f, serviceDate: d.date }))} />
                ))}
              </ul>
            )}
            {fieldErrors.serviceDate && <p className="mt-2 text-sm font-medium text-bad">{fieldErrors.serviceDate}</p>}
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-display text-2xl font-medium">4. Anything we should know?</h2>
            <TextAreaField label="Notes (optional)" rows={2} maxLength={300} placeholder="A noise, a warning light, a pick-up time…" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} error={fieldErrors.notes} />
          </section>
        </div>

        {/* one summary: beside the steps on a wide screen, pinned to the bottom of a phone */}
        <aside aria-label="Your booking" className="card sticky bottom-0 z-20 h-fit space-y-3 p-4 lg:top-6 lg:bottom-auto lg:p-5">
          <h2 className="hidden font-display text-2xl font-medium lg:block">Your booking</h2>
          <dl className="hidden space-y-2 lg:block">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Vehicle</dt>
              <dd className="text-right">{vehicle ? <Plate number={vehicle.number} /> : '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Service</dt>
              <dd className="text-right font-medium">{service?.name ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Day</dt>
              <dd className="text-right font-medium">{form.serviceDate ? formatDay(form.serviceDate) : '—'}</dd>
            </div>
          </dl>
          <p className="flex items-baseline justify-between gap-3 lg:border-t lg:border-line lg:pt-2">
            <span className="text-muted">
              Estimate<span className="lg:hidden">{form.serviceDate ? `, ${formatDay(form.serviceDate)}` : ''}</span>
            </span>
            <span className="font-display text-2xl font-medium">{estimate}</span>
          </p>
          <p className="hidden text-sm text-muted lg:block">The final bill is set by the workshop when the work is done.</p>
          <Button type="submit" loading={book.isPending} block>
            Book this service
          </Button>
        </aside>
      </form>
    </>
  )
}

function DayButton({ day, enabled, selected, onPick }: { day: DayLoad; enabled: boolean; selected: boolean; onPick: () => void }) {
  const date = parseDay(day.date)
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date)
  const month = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(date)
  const free = day.free === 0 ? 'Full' : `${day.free} free`
  return (
    <li>
      <button
        type="button"
        disabled={!enabled}
        aria-pressed={selected}
        onClick={onPick}
        className={`flex min-h-20 w-full flex-col items-center justify-center border px-1 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted ${selected ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong bg-surface hover:border-accent'}`}
        style={{ borderRadius: 'var(--r-ctl)' }}
      >
        <span className="text-[0.8125rem]">{weekday}</span>
        <span className="font-display text-2xl font-medium leading-tight">{date.getDate()}</span>
        <span className="text-[0.8125rem]">{month}</span>
        <span className="text-[0.8125rem] font-semibold">{free}</span>
      </button>
    </li>
  )
}
