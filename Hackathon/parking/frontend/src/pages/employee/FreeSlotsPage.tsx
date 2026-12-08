import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { employeeApi } from '../../api/endpoints'
import { EmptyState, ErrorState, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { floorName } from '../../format'

export function FreeSlotsPage() {
  const [floor, setFloor] = useState('')
  const floors = useQuery({ queryKey: ['floors'], queryFn: employeeApi.floors })
  const slots = useQuery({
    queryKey: ['slots', floor],
    queryFn: () => employeeApi.freeSlots(floor === '' ? undefined : Number(floor)),
    placeholderData: (previous) => previous,
  })
  const floorsShown = [...new Set((slots.data ?? []).map((s) => s.floor))].sort((a, b) => a - b)

  return (
    <>
      <PageHeader
        title="Free slots"
        subtitle="Slots nobody holds. You do not pick one: send a request and the parking desk allocates a slot."
        actions={
          <Link to="/my-parking" className="btn btn-primary">
            Request a slot
          </Link>
        }
      />

      <div className="mb-6 border-b border-line">
        <Segmented
          label="Filter by floor"
          value={floor}
          onChange={setFloor}
          options={[{ value: '', label: 'All floors' }, ...(floors.data ?? []).map((f) => ({ value: String(f), label: floorName(f) }))]}
          className="min-w-0 max-w-full overflow-x-auto"
        />
      </div>

      {slots.isPending ? (
        <LoadingState />
      ) : slots.isError ? (
        <ErrorState message={errorMessage(slots.error)} onRetry={() => slots.refetch()} />
      ) : slots.data.length === 0 ? (
        <EmptyState title="No free slots on this floor" hint="You can still send a request; it goes into the queue." />
      ) : (
        <div className="space-y-8">
          {floorsShown.map((f) => (
            <section key={f} aria-labelledby={`floor-${f}`}>
              <h2 id={`floor-${f}`} className="mb-2 font-display text-xl font-medium">
                {floorName(f)}
              </h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {slots.data
                  .filter((s) => s.floor === f)
                  .map((s) => (
                    <li key={s.id} className="bay bay-free flex min-h-20 flex-col justify-between p-3">
                      <span className="font-semibold text-ink">{s.code}</span>
                      <span className="text-sm text-ink">Free</span>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  )
}
