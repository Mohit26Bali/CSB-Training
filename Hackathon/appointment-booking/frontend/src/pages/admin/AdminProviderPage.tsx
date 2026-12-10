import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import { AddSlotsModal } from '../../components/AddSlotsModal'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { addDays, isoDay, longDay } from '../../dates'
import { timeRange } from '../../format'

/** One provider's times for a week. Who booked a time is not shown to the administrator. */
export function AdminProviderPage() {
  const id = Number(useParams().id)
  const toast = useToast()
  const queryClient = useQueryClient()
  const [today] = useState(() => isoDay(new Date()))
  const [from, setFrom] = useState(today)
  const [adding, setAdding] = useState(false)
  const providers = useQuery({ queryKey: ['admin', 'providers'], queryFn: adminApi.providers })
  const slots = useQuery({ queryKey: ['admin', 'slots', id, from], queryFn: () => adminApi.slots(id, from, 7), placeholderData: (previous) => previous })
  const close = useMutation({
    mutationFn: (slotId: number) => adminApi.closeSlot(id, slotId),
    onSuccess: () => toast.success('Time withdrawn'),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => queryClient.invalidateQueries(),
  })
  const provider = providers.data?.find((p) => p.id === id)
  return (
    <>
      <p className="mb-3">
        <Link to="/admin" className="link inline-flex min-h-11 items-center">
          All providers
        </Link>
      </p>
      <PageHeader title={provider ? provider.name : 'Times'} subtitle={provider?.title} actions={<Button onClick={() => setAdding(true)}>Add times</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" compact disabled={from <= today} onClick={() => setFrom(addDays(from, -7) < today ? today : addDays(from, -7))}>
          Earlier week
        </Button>
        <Button variant="secondary" compact onClick={() => setFrom(addDays(from, 7))}>
          Later week
        </Button>
        <span className="ml-2 text-muted" aria-live="polite">
          {longDay(from)} to {longDay(addDays(from, 6))}
        </span>
      </div>
      {slots.isPending ? (
        <LoadingState />
      ) : slots.isError ? (
        <ErrorState message={errorMessage(slots.error)} onRetry={() => slots.refetch()} />
      ) : slots.data.length === 0 ? (
        <EmptyState title="No times this week" hint="Add some, or look at another week." />
      ) : (
        <ul className="card divide-y divide-line">
          {slots.data.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
              <span>
                <strong>{longDay(s.start)}</strong>, {timeRange(s.start, s.end)}
              </span>
              <span className="flex items-center gap-3">
                <StatusBadge status={s.status} label={s.status === 'AVAILABLE' ? 'Open' : 'Booked'} />
                {s.status === 'AVAILABLE' && (
                  <Button variant="secondary" compact onClick={() => close.mutate(s.id)} aria-label={`Withdraw ${longDay(s.start)} ${timeRange(s.start, s.end)}`}>
                    Withdraw
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {adding && <AddSlotsModal defaultDate={from} onClose={() => setAdding(false)} createSlot={(i) => adminApi.createSlot(id, i)} createBulk={(i) => adminApi.createBulk(id, i)} />}
    </>
  )
}
