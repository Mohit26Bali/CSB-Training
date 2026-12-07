import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { Vehicle } from '../../api/types'
import { HistoryModal } from '../../components/HistoryModal'
import { Button, EmptyState, ErrorState, Field, LoadingState, PageHeader, Plate } from '../../components/ui'
import { VehiclePhoto } from '../../components/VehiclePhoto'
import { formatDay, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

export function VehiclesAdminPage() {
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [viewing, setViewing] = useState<Vehicle | null>(null)
  const list = useInfiniteQuery({
    queryKey: ['admin', 'vehicles', q],
    queryFn: ({ pageParam }) => adminApi.vehicles(q, pageParam, PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length : undefined),
    placeholderData: (previous) => previous,
  })
  const items = list.data?.pages.flat() ?? []

  return (
    <>
      <PageHeader title="Vehicles" subtitle="Search by registration number, make, model or owner." />
      <div className="mb-4 max-w-md">
        <Field label="Search" type="search" placeholder="MH12AB1234, Swift, Aarav…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No vehicle found" hint="Check the number or try part of the owner’s name." />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-4 p-3">
              <VehiclePhoto type={v.type} id={v.id} className="hidden h-16 w-24 shrink-0 sm:block" />
              <div className="min-w-0 flex-1 basis-52">
                <h2 className="flex flex-wrap items-center gap-3 font-semibold">
                  <Plate number={v.number} /> {v.make} {v.model} ({v.year})
                </h2>
                <p className="text-muted">
                  {statusLabel(v.type)} · {v.ownerName} · {v.completedServices} done · {v.nextService ? `next ${formatDay(v.nextService)}` : 'nothing booked'}
                </p>
              </div>
              <Button compact variant="secondary" onClick={() => setViewing(v)} aria-label={`History of ${v.number}`}>
                History
              </Button>
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {viewing && (
        <HistoryModal
          title={`${viewing.number}: ${viewing.make} ${viewing.model}`}
          subtitle={`Owner: ${viewing.ownerName}`}
          queryKey={['admin', 'vehicles', viewing.id, 'history']}
          load={() => adminApi.history(viewing.id)}
          onClose={() => setViewing(null)}
        />
      )}
    </>
  )
}
