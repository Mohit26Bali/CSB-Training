import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { visitApi } from '../../api/endpoints'
import { InviteDialog } from '../../components/Dialogs'
import { Notice, Pager, SearchBox } from '../../components/parts'
import { VisitCard } from '../../components/VisitParts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { cleanFilter, plural } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
type Tab = 'upcoming' | 'today' | 'history' | 'all'

export function InvitationsPage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('upcoming')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [adding, setAdding] = useState(false)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ when: tab, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['mine', filter], queryFn: () => visitApi.mine(filter), placeholderData: (previous) => previous })
  const summary = useQuery({ queryKey: ['summary'], queryFn: visitApi.summary, refetchInterval: 30_000 })
  const arrivals = useQuery({ queryKey: ['arrivals'], queryFn: visitApi.arrivals, refetchInterval: 30_000 })
  const tabs = (['upcoming', 'today', 'history', 'all'] as const).map((t) => ({
    value: t,
    label: `${t.charAt(0).toUpperCase() + t.slice(1)}${summary.data ? ` (${summary.data[t]})` : ''}`,
  }))
  return (
    <>
      <PageHeader title="My visitors" subtitle="Who you invited, and who has arrived." actions={<Button onClick={() => setAdding(true)}>Invite a visitor</Button>} />
      {arrivals.data && arrivals.data.length > 0 && (
        <div className="mb-4">
          <Notice tone="info">
            {plural(arrivals.data.length, 'visitor')} of yours {arrivals.data.length === 1 ? 'is' : 'are'} in the building:{' '}
            {arrivals.data.map((v, i) => (
              <span key={v.id}>
                {i > 0 && ', '}
                <Link to={`/invitations/${v.id}`} className="link">
                  {v.visitorName}
                </Link>
              </span>
            ))}
          </Notice>
        </div>
      )}
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={tab}
          options={tabs}
          onChange={(v) => {
            setTab(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search your visitors"
          value={search}
          placeholder="Name, phone, company or pass"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your visitors…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title={term ? 'No visitors match' : 'Nothing here'} hint="Invite someone and they get a pass code." />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((v) => (
            <li key={v.id}>
              <VisitCard v={v} />
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {adding && <InviteDialog visit={null} onClose={() => setAdding(false)} onSaved={(v) => navigate(`/invitations/${v.id}`)} />}
    </>
  )
}
