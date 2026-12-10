import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { gateApi } from '../../api/endpoints'
import type { VisitStatus } from '../../api/types'
import { WalkInDialog } from '../../components/Dialogs'
import { Notice, Pager, SearchBox } from '../../components/parts'
import { GateActions, VisitCard } from '../../components/VisitParts'
import { Button, EmptyState, ErrorState, Field, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { cleanFilter, plural } from '../../format'
import { useDebounced, useMediaQuery } from '../../hooks'

const TABS: { value: '' | VisitStatus; label: string }[] = [
  { value: '', label: 'Everyone' },
  { value: 'EXPECTED', label: 'Still expected' },
  { value: 'CHECKED_IN', label: 'Inside' },
  { value: 'CHECKED_OUT', label: 'Left' },
  { value: 'REFUSED', label: 'Refused' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

function Count({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="card p-2 sm:p-4">
      <p className="text-xs text-muted sm:text-sm">{label}</p>
      <p className="font-display text-2xl sm:text-3xl">{value}</p>
    </div>
  )
}

function PassLookup() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const find = useMutation({ mutationFn: () => gateApi.byPass(code.trim()), onSuccess: (v) => navigate(`/gate/${v.id}`) })
  return (
    <form
      className="card mb-5 flex flex-wrap items-end gap-3 p-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (code.trim()) find.mutate()
      }}
    >
      <div className="min-w-0 flex-1">
        <Field label="Pass code" placeholder="VP-100001" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" />
      </div>
      <Button type="submit" loading={find.isPending}>
        Find visitor
      </Button>
      {find.isError && (
        <div className="w-full">
          <Notice tone="bad">{errorMessage(find.error)}</Notice>
        </div>
      )}
    </form>
  )
}

export function GatePage() {
  const [status, setStatus] = useState<'' | VisitStatus>('')
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(0)
  const [walkIn, setWalkIn] = useState(false)
  const [choosingDate, setChoosingDate] = useState(false)
  const roomy = useMediaQuery('(min-width: 640px)')
  const size = roomy ? 20 : 10
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, date, page, size })
  const list = useQuery({ queryKey: ['gate', filter], queryFn: () => gateApi.list(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })
  const stats = useQuery({ queryKey: ['stats'], queryFn: gateApi.stats, refetchInterval: 30_000 })
  const overstays = useQuery({ queryKey: ['overstays'], queryFn: gateApi.overstays, refetchInterval: 30_000 })
  const reset = (fn: () => void) => {
    fn()
    setPage(0)
  }
  return (
    <>
      <PageHeader title="Gate" subtitle="Today’s visitors. A search looks across all days." actions={<Button onClick={() => setWalkIn(true)}>Walk-in visitor</Button>} />
      {stats.data && (
        <div className="mb-4 grid grid-cols-4 gap-2 sm:gap-3">
          <Count label="Expected today" value={stats.data.expectedToday} />
          <Count label="Not yet arrived" value={stats.data.notYetArrived} />
          <Count label="Inside now" value={stats.data.insideNow} />
          <Count label="Left today" value={stats.data.checkedOutToday} />
        </div>
      )}
      {overstays.data && overstays.data.length > 0 && (
        <section aria-label="Not checked out" className="mb-5 space-y-3">
          <h2 className="font-display text-xl text-bad">{plural(overstays.data.length, 'visitor')} not checked out from an earlier day</h2>
          <ul className="space-y-3">
            {overstays.data.slice(0, 5).map((v) => (
              <li key={v.id}>
                <VisitCard v={v} gate extra={<GateActions visit={v} inList />} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <PassLookup />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented label="Show" value={status} options={TABS} onChange={(v) => reset(() => setStatus(v))} />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <SearchBox label="Search" value={search} placeholder="Name, phone, company, host or pass" onChange={(v) => reset(() => setSearch(v))} />
        </div>
        {!roomy && !choosingDate && !date ? (
          <Button variant="secondary" onClick={() => setChoosingDate(true)}>
            Choose a date
          </Button>
        ) : (
          <Field label="Date" type="date" value={date} onChange={(e) => reset(() => setDate(e.target.value))} />
        )}
      </div>
      {list.isLoading && <LoadingState label="Loading the list…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title="Nobody here" hint="Try another tab, day or word." />}
      {list.data && list.data.length > 0 && (
        <ul aria-label="Visitors" className="grid gap-3 xl:grid-cols-2">
          {list.data.map((v) => (
            <li key={v.id}>
              <VisitCard v={v} gate extra={<GateActions visit={v} inList />} />
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={size} />}
      {walkIn && <WalkInDialog onClose={() => setWalkIn(false)} />}
    </>
  )
}
