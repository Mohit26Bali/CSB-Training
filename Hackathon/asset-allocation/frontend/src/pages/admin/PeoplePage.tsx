import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { Employee } from '../../api/types'
import { Notice, Pager, SearchBox } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented } from '../../components/ui'
import { plural } from '../../format'
import { useDebounced } from '../../hooks'
import { useRefreshAll } from '../../queries'

type View = 'active' | 'leavers' | 'former'
const SIZE = 12

function ConfirmLeft({ person, onClose }: { person: Employee; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const off = useMutation({
    mutationFn: () => adminApi.setEmployeeActive(person.id, false),
    onSuccess: () => {
      toast.success(`${person.fullname} marked as having left`)
      refresh()
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Modal title={`${person.fullname} has left?`} onClose={onClose}>
      <p>They will not be able to sign in or receive equipment.</p>
      {person.activeAssets > 0 && (
        <div className="mt-3">
          <Notice>
            They still hold {plural(person.activeAssets, 'asset')}. These stay recorded; find them under “Left, still holding”.
          </Notice>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <Button variant="danger" loading={off.isPending} onClick={() => off.mutate()}>
          Mark as left
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  )
}

function Person({ person, onLeft }: { person: Employee; onLeft: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const back = useMutation({
    mutationFn: () => adminApi.setEmployeeActive(person.id, true),
    onSuccess: () => {
      toast.success(`${person.fullname} is back`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const collect = useMutation({
    mutationFn: () => adminApi.collect(person.id),
    onSuccess: (asked) => {
      toast.success(asked.length ? `Asked for ${plural(asked.length, 'asset')} back` : 'Everything has already been asked for')
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <article className="card flex h-full flex-col gap-2 p-4" aria-label={person.fullname}>
      <h2 className="font-display text-lg font-semibold">{person.fullname}</h2>
      <p className="text-sm text-muted">{person.username}</p>
      <p>
        Holds {plural(person.activeAssets, 'asset')}
        {!person.enabled && <span className="font-semibold text-bad"> · has left</span>}
      </p>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {!person.enabled && person.activeAssets > 0 && (
          <Button compact loading={collect.isPending} onClick={() => collect.mutate()} aria-label={`Ask for it all back: ${person.fullname}`}>
            Ask for it all back
          </Button>
        )}
        {person.enabled ? (
          <Button variant="secondary" compact onClick={onLeft} aria-label={`Mark as left: ${person.fullname}`}>
            Mark as left
          </Button>
        ) : (
          <Button variant="secondary" compact loading={back.isPending} onClick={() => back.mutate()} aria-label={`They are back: ${person.fullname}`}>
            They are back
          </Button>
        )}
      </div>
    </article>
  )
}

export function PeoplePage() {
  const [params] = useSearchParams()
  const [view, setView] = useState<View>((params.get('view') as View | null) ?? 'active')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [leaving, setLeaving] = useState<Employee | null>(null)
  const term = useDebounced(search.trim())
  const list = useQuery({
    queryKey: ['employees', view, term, page],
    queryFn: () => adminApi.employees({ view, search: term || undefined, page, size: SIZE }),
    placeholderData: (previous) => previous,
  })
  return (
    <>
      <PageHeader title="People" subtitle="Who holds what, and anyone who has left without handing it back." />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={view}
          options={[
            { value: 'active', label: 'Working here' },
            { value: 'leavers', label: 'Left, still holding' },
            { value: 'former', label: 'All who left' },
          ]}
          onChange={(v) => {
            setView(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search"
          value={search}
          placeholder="Name or username"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading people…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && <EmptyState title="Nobody here" hint={view === 'leavers' ? 'No one who left is still holding equipment.' : 'Try another name.'} />}
      {list.data && list.data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.data.map((p) => (
            <li key={p.id}>
              <Person person={p} onLeft={() => setLeaving(p)} />
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {leaving && <ConfirmLeft person={leaving} onClose={() => setLeaving(null)} />}
    </>
  )
}
