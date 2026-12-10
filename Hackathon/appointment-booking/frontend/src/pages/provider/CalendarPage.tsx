import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { providerApi } from '../../api/endpoints'
import type { Slot } from '../../api/types'
import { AddSlotsModal } from '../../components/AddSlotsModal'
import { useToast } from '../../components/Toast'
import { Button, ErrorState, LoadingState, Modal, PageHeader, StatusBadge } from '../../components/ui'
import { addDays, formatTime, isoDay, longDay, parseDay, weekday } from '../../dates'
import { statusLabel, timeRange } from '../../format'
import { CancelModal, type CancelTarget } from './CancelModal'
import { useConfirm } from './useConfirm'

const tone: Record<Slot['status'], string> = {
  AVAILABLE: 'border-line-strong bg-surface',
  PENDING: 'border-[var(--preparing)] bg-[var(--preparing-soft)]',
  CONFIRMED: 'border-[var(--ready)] bg-[var(--ready-soft)]',
  COMPLETED: 'border-line bg-sunken',
  NO_SHOW: 'border-[var(--bad)] bg-[var(--bad-soft)]',
}

const word: Record<Slot['status'], string> = { AVAILABLE: 'Open', PENDING: 'Pending', CONFIRMED: 'Confirmed', COMPLETED: 'Attended', NO_SHOW: 'No-show' }

export function CalendarPage() {
  const [today] = useState(() => isoDay(new Date()))
  const [from, setFrom] = useState(today)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<Slot | null>(null)
  const slots = useQuery({ queryKey: ['provider', 'slots', from], queryFn: () => providerApi.slots(from, 7), placeholderData: (previous) => previous })
  const dates = Array.from({ length: 7 }, (_, i) => addDays(from, i))

  return (
    <>
      <PageHeader title="Calendar" subtitle="Open times, requests waiting for you and confirmed visits." actions={<Button onClick={() => setAdding(true)}>Add times</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" compact onClick={() => setFrom(addDays(from, -7))}>
          Previous week
        </Button>
        <Button variant="secondary" compact disabled={from === today} onClick={() => setFrom(today)}>
          Today
        </Button>
        <Button variant="secondary" compact onClick={() => setFrom(addDays(from, 7))}>
          Next week
        </Button>
        <span className="ml-2 text-muted" aria-live="polite">
          {longDay(dates[0])} to {longDay(dates[6])}
        </span>
      </div>
      <ul className="mb-4 flex flex-wrap gap-3" aria-label="Colours">
        <li>
          <StatusBadge status="AVAILABLE" label="Open" />
        </li>
        <li>
          <StatusBadge status="PENDING" label="Waiting for you" />
        </li>
        <li>
          <StatusBadge status="CONFIRMED" />
        </li>
      </ul>
      {slots.isPending ? (
        <LoadingState />
      ) : slots.isError ? (
        <ErrorState message={errorMessage(slots.error)} onRetry={() => slots.refetch()} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
          {dates.map((d) => {
            const list = slots.data.filter((s) => s.start.slice(0, 10) === d)
            return (
              <section key={d} aria-label={longDay(d)} className={`card p-2 ${d === today ? 'border-accent' : ''}`}>
                <h2 className="mb-2 text-center">
                  <span className="block text-[0.8125rem] text-muted">{weekday(d)}</span>
                  <span className="font-display text-2xl font-medium">{parseDay(d).getDate()}</span>
                </h2>
                {list.length === 0 ? (
                  <p className="py-4 text-center text-muted">No times</p>
                ) : (
                  <ul className="space-y-2">
                    {list.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => setOpen(s)}
                          className={`relative block min-h-14 w-full border px-2 py-1.5 text-left transition-colors hover:border-accent ${tone[s.status]}`}
                          style={{ borderRadius: 'var(--r-ctl)' }}
                        >
                          <span className="block font-semibold">{formatTime(s.start)}</span>
                          <span className="block truncate text-[0.8125rem]">{s.customerName ?? word[s.status]}</span>
                          {s.customerName && <span className="sr-only">, {word[s.status]}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}
      {adding && <AddSlotsModal defaultDate={from < today ? today : from} onClose={() => setAdding(false)} />}
      {open && <SlotModal slot={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function SlotModal({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [cancelling, setCancelling] = useState<CancelTarget | null>(null)
  const close = useMutation({
    mutationFn: () => providerApi.closeSlot(slot.id),
    onSuccess: () => {
      toast.success('Time withdrawn')
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  if (cancelling) return <CancelModal appointment={cancelling} onClose={onClose} />

  return (
    <Modal title={`${longDay(slot.start)}, ${timeRange(slot.start, slot.end)}`} onClose={onClose} dismissOnBackdrop>
      <div className="space-y-4">
        {slot.status === 'AVAILABLE' ? (
          <>
            <p className="text-muted">This time is open for booking ({slot.minutes} minutes). Withdraw it if you are not available.</p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              <Button variant="danger" loading={close.isPending} onClick={() => close.mutate()}>
                Withdraw this time
              </Button>
            </div>
          </>
        ) : (
          <>
            <dl className="divide-y divide-line">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted">Customer</dt>
                <dd className="font-semibold">{slot.customerName}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted">Status</dt>
                <dd className="font-semibold">{slot.status === 'PENDING' ? 'Waiting for you' : statusLabel(slot.status)}</dd>
              </div>
              {slot.reason && (
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted">About</dt>
                  <dd className="text-right">{slot.reason}</dd>
                </div>
              )}
            </dl>
            {(slot.status === 'PENDING' || slot.status === 'CONFIRMED') && (
            <div className="flex flex-wrap justify-end gap-3">
                <Button
                  variant="secondary"
                  onClick={() => slot.appointmentId && setCancelling({ id: slot.appointmentId, number: 'this appointment', customerName: slot.customerName ?? '', start: slot.start })}
                >
                  Cancel appointment
                </Button>
                {slot.status === 'PENDING' && slot.appointmentId && (
                  <Button loading={confirm.isPending} onClick={() => confirm.mutate(slot.appointmentId as number, { onSuccess: onClose })}>
                    Confirm
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
