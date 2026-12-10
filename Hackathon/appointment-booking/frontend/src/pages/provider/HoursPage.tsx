import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { providerApi } from '../../api/endpoints'
import type { BlockedDay, Hour } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, ErrorState, Field, LoadingState, Modal, PageHeader, SelectField } from '../../components/ui'
import { isoDay, longDay } from '../../dates'
import { plural } from '../../format'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function fieldOrMessage(err: unknown, field: string): string {
  return err instanceof ApiError && err.fieldErrors[field] ? err.fieldErrors[field] : errorMessage(err)
}

function Week({ saved }: { saved: Hour[] }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(() => saved.map((h, key) => ({ ...h, key, fromTime: h.fromTime.slice(0, 5), toTime: h.toTime.slice(0, 5) })))
  const [next, setNext] = useState(saved.length)
  const [weeks, setWeeks] = useState('4')
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: () => providerApi.saveHours(rows.map(({ dayOfWeek, fromTime, toTime, minutes }) => ({ dayOfWeek, fromTime, toTime, minutes }))),
    onSuccess: () => {
      setError(null)
      toast.success('Weekly hours saved')
      void queryClient.invalidateQueries({ queryKey: ['provider', 'hours'] })
    },
    onError: (err) => setError(fieldOrMessage(err, 'hours')),
  })
  const generate = useMutation({
    mutationFn: () => providerApi.generate(Number(weeks)),
    onSuccess: (r) => {
      toast.success(`${plural(r.created, 'time')} added`)
      void queryClient.invalidateQueries()
    },
    onError: (err) => toast.error(fieldOrMessage(err, 'weeks')),
  })
  const change = (key: number, patch: Partial<Hour>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  return (
    <section aria-labelledby="week" className="card space-y-4 p-5">
      <h2 id="week" className="font-display text-2xl font-medium">
        Your usual week
      </h2>
      {rows.length === 0 && <p className="text-muted">No hours yet. Add the times you usually work.</p>}
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.key} className="grid grid-cols-2 items-end gap-3 border-b border-line pb-3 sm:grid-cols-5" aria-label={`Block ${i + 1}`}>
            <SelectField label="Day" value={r.dayOfWeek} onChange={(e) => change(r.key, { dayOfWeek: Number(e.target.value) })}>
              {DAYS.map((d, n) => (
                <option key={d} value={n + 1}>
                  {d}
                </option>
              ))}
            </SelectField>
            <Field label="From" type="time" value={r.fromTime} onChange={(e) => change(r.key, { fromTime: e.target.value })} />
            <Field label="To" type="time" value={r.toTime} onChange={(e) => change(r.key, { toTime: e.target.value })} />
            <Field label="Each (minutes)" type="number" min={15} max={180} step={5} value={r.minutes} onChange={(e) => change(r.key, { minutes: Number(e.target.value) })} />
            <Button variant="secondary" compact onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))} aria-label={`Remove block ${i + 1}`}>
              Remove
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          compact
          onClick={() => {
            setRows((all) => [...all, { key: next, dayOfWeek: 1, fromTime: '09:00', toTime: '12:00', minutes: 30 }])
            setNext(next + 1)
          }}
        >
          Add a block
        </Button>
        <Button compact loading={save.isPending} onClick={() => save.mutate()}>
          Save week
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <div className="w-40">
          <SelectField label="Fill ahead" value={weeks} onChange={(e) => setWeeks(e.target.value)}>
            {[1, 2, 4, 8].map((n) => (
              <option key={n} value={n}>
                {plural(n, 'week')}
              </option>
            ))}
          </SelectField>
        </div>
        <Button variant="secondary" loading={generate.isPending} onClick={() => generate.mutate()}>
          Make the times
        </Button>
        <p className="basis-full text-muted">Uses the saved week. Times that already exist and blocked days are left alone.</p>
      </div>
    </section>
  )
}

function Blocked({ days }: { days: BlockedDay[] }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [today] = useState(() => isoDay(new Date()))
  const [date, setDate] = useState('')
  const [reason, setReason] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [asking, setAsking] = useState(false)
  const block = useMutation({
    mutationFn: () => providerApi.block(date, reason),
    onSuccess: (r) => {
      toast.success(r.cancelled ? `Day blocked, ${plural(r.cancelled, 'appointment')} cancelled` : 'Day blocked')
      setDate('')
      setReason('')
      setFieldErrors({})
      void queryClient.invalidateQueries()
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) setFieldErrors(err.fieldErrors)
      else toast.error(errorMessage(err))
    },
  })
  const unblock = useMutation({
    mutationFn: (id: number) => providerApi.unblock(id),
    onSuccess: () => toast.success('Day unblocked'),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(),
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setAsking(true)
  }
  return (
    <section aria-labelledby="away" className="card space-y-4 p-5">
      <h2 id="away" className="font-display text-2xl font-medium">
        Days you are away
      </h2>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Day" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} error={fieldErrors.date} />
        <Field label="Reason" hint="Anyone booked that day is told this" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={fieldErrors.reason} />
        <Button type="submit" variant="secondary" loading={block.isPending}>
          Block the day
        </Button>
      </form>
      <ul className="divide-y divide-line" aria-label="Blocked days">
        {days.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span>
              <strong>{longDay(d.date)}</strong> <span className="text-muted">{d.reason}</span>
            </span>
            <Button variant="secondary" compact onClick={() => unblock.mutate(d.id)} aria-label={`Unblock ${longDay(d.date)}`}>
              Unblock
            </Button>
          </li>
        ))}
      </ul>
      {asking && (
        <Modal title="Block this day?" onClose={() => setAsking(false)}>
          <p>Open times on that day are withdrawn, and every appointment on it is cancelled. The customers are told why.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Back
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setAsking(false)
                block.mutate()
              }}
            >
              Block and cancel
            </Button>
          </div>
        </Modal>
      )}
    </section>
  )
}

export function HoursPage() {
  const hours = useQuery({ queryKey: ['provider', 'hours'], queryFn: providerApi.hours })
  const blocked = useQuery({ queryKey: ['provider', 'blocked'], queryFn: providerApi.blocked })
  if (hours.isPending || blocked.isPending) return <LoadingState />
  if (hours.isError || blocked.isError) return <ErrorState message={errorMessage(hours.error ?? blocked.error)} onRetry={() => void hours.refetch()} />
  return (
    <>
      <PageHeader title="Hours" subtitle="Your usual week, and the days you are away." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Week saved={hours.data} />
        <Blocked days={blocked.data} />
      </div>
    </>
  )
}
