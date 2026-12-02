import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { customerApi } from '../../api/endpoints'
import { ProviderPhoto } from '../../components/ProviderPhoto'
import { EmptyState, ErrorState, Field, LoadingState, PageHeader } from '../../components/ui'
import { formatTime, longDay } from '../../dates'
import { plural } from '../../format'
import { useDebounced } from '../../hooks'

export function ProvidersPage() {
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const list = useQuery({ queryKey: ['providers', q], queryFn: () => customerApi.providers(q), placeholderData: (previous) => previous })

  return (
    <>
      <PageHeader title="Find a provider" subtitle="Choose who you want to see, then pick an open time on their calendar." />
      <div className="mb-6 max-w-md">
        <Field label="Search" type="search" placeholder="Name, speciality or place" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState title="No provider found" hint="Try a different word, such as a speciality or a place." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.data.map((p) => (
            <li key={p.id}>
              <Link to={`/providers/${p.id}`} className="card flex h-full flex-col p-5 transition hover:-translate-y-0.5 hover:border-line-strong">
                <div className="flex items-center gap-4">
                  <ProviderPhoto name={p.name} title={p.title} className="size-16 text-lg" />
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-medium leading-tight">{p.name}</h2>
                    <p className="font-medium text-accent">{p.title}</p>
                    {p.location && <p className="text-muted">{p.location}</p>}
                  </div>
                </div>
                {p.description && <p className="mt-3 line-clamp-2 flex-1 text-muted">{p.description}</p>}
                <div className="mt-4 border-t border-line pt-3">
                  {p.nextFree ? (
                    <>
                      <p>
                        Next: <span className="font-semibold">{longDay(p.nextFree)}, {formatTime(p.nextFree)}</span>
                      </p>
                      <p className="text-muted">{plural(p.freeSlots, 'open time')} in the next two weeks</p>
                    </>
                  ) : (
                    <p className="text-muted">No open times in the next two weeks</p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
