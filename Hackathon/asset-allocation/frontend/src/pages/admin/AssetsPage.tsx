import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi, metaApi } from '../../api/endpoints'
import type { Asset } from '../../api/types'
import { AssetPanel } from '../../components/AssetPanel'
import { AssetForm, AssignDialog, CheckInDialog, NoteDialog, StatusDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, CategoryIcon, ConditionBadge, EmptyState, ErrorState, LoadingState, PageHeader, SelectField, StatusBadge } from '../../components/ui'
import { actionLabel, cleanFilter, isFiltered, REGISTER_TABS, rowAction, statusLabel, type AssetAction } from '../../format'
import { useDebounced, useMediaQuery } from '../../hooks'

type Dialog = { kind: AssetAction; asset: Asset } | { kind: 'new' } | null

/** Checking in needs the assignment, which the register row only names by id, so it is looked up when the button is pressed. */
function CheckInFromRegister({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const history = useQuery({ queryKey: ['history', asset.id], queryFn: () => adminApi.history(asset.id) })
  const current = history.data?.find((h) => h.id === asset.assignmentId)
  return current ? <CheckInDialog assignment={current} onClose={onClose} /> : null
}

function RowButton({ asset, onAct }: { asset: Asset; onAct: (kind: AssetAction, a: Asset) => void }) {
  const action = rowAction(asset)
  if (!action) return null
  return (
    <Button compact onClick={() => onAct(action, asset)} aria-label={`${actionLabel[action]} ${asset.assetTag}`}>
      {actionLabel[action]}
    </Button>
  )
}

function OpenButton({ asset, onOpen, className = '' }: { asset: Asset; onOpen: () => void; className?: string }) {
  return (
    <button type="button" className={`link inline-flex min-h-11 items-center text-left font-semibold ${className}`} onClick={onOpen} aria-label={`Open ${asset.assetTag}, ${asset.name}`}>
      {asset.assetTag}
    </button>
  )
}

export function AssetsPage() {
  const [params] = useSearchParams()
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('tag')
  const [page, setPage] = useState(0)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const wide = useMediaQuery('(min-width: 1280px)')
  const roomy = useMediaQuery('(min-width: 640px)')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const size = roomy ? 20 : 10
  const term = useDebounced(search.trim())

  const filter = cleanFilter({ status, category, search: term, sort, page, size })
  const list = useQuery({ queryKey: ['assets', filter], queryFn: () => adminApi.assets(filter), placeholderData: (previous) => previous })
  const counts = useQuery({ queryKey: ['counts'], queryFn: adminApi.counts, refetchInterval: 30_000 })
  const meta = useQuery({ queryKey: ['meta'], queryFn: metaApi.meta, staleTime: Infinity })

  const reset = (fn: () => void) => {
    fn()
    setPage(0)
  }
  const filtered = isFiltered({ category, search: term })
  const act = (kind: AssetAction, asset: Asset) => setDialog({ kind, asset })
  const close = () => setDialog(null)

  return (
    <>
      <PageHeader title="Assets" subtitle="Everything IT owns, and who has it." actions={<Button onClick={() => setDialog({ kind: 'new' })}>New asset</Button>} />

      <div role="group" aria-label="Status" className="mb-4 flex max-w-full overflow-x-auto border-b border-line">
        {REGISTER_TABS.map((t) => {
          const n = counts.data ? (t.id === '' ? counts.data.total : (counts.data.byStatus[t.id as Asset['status']] ?? 0)) : undefined
          return (
            <button key={t.id || 'all'} type="button" className="tab" aria-pressed={status === t.id} onClick={() => reset(() => setStatus(t.id))}>
              {t.label}
              {n !== undefined && <span className="ml-1 text-muted"> ({n})</span>}
            </button>
          )
        })}
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <SearchBox label="Search" value={search} placeholder="Tag, serial, name or holder" onChange={(v) => reset(() => setSearch(v))} />
        </div>
        <div className="sm:hidden">
          <Button variant="secondary" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-controls="asset-filters">
            {filtersOpen ? 'Hide filters' : 'Filters and sorting'}
          </Button>
        </div>
        <div id="asset-filters" className={`${filtersOpen ? 'grid gap-3' : 'hidden'} sm:contents`}>
          <SelectField label="Category" value={category} onChange={(e) => reset(() => setCategory(e.target.value))}>
            <option value="">Any category</option>
            {meta.data?.categories.map((c) => (
              <option key={c} value={c}>
                {statusLabel(c)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Sort by" value={sort} onChange={(e) => reset(() => setSort(e.target.value))}>
            <option value="tag">Asset tag</option>
            <option value="name">Name</option>
            <option value="newest">Newest first</option>
            <option value="price">Most expensive</option>
          </SelectField>
        </div>
      </div>

      {list.isLoading && <LoadingState label="Loading assets…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && (
        <EmptyState
          title={filtered ? 'No assets match' : 'Nothing here'}
          hint={filtered ? 'Check the tag or serial number, or clear the filters.' : 'No assets in this list.'}
          action={
            filtered ? (
              <Button
                variant="secondary"
                onClick={() =>
                  reset(() => {
                    setSearch('')
                    setCategory('')
                  })
                }
              >
                Clear the filters
              </Button>
            ) : undefined
          }
        />
      )}

      {list.data && list.data.length > 0 && wide && (
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">Asset</th>
                <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                <th scope="col" className="px-3 py-3 font-semibold">Condition</th>
                <th scope="col" className="px-3 py-3 font-semibold">With</th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-3">
                      <CategoryIcon category={a.category} />
                      <div>
                        <OpenButton asset={a} onOpen={() => setOpenId(a.id)} />
                        <p className="font-medium">{a.name}</p>
                        <p className="text-sm text-muted">
                          {statusLabel(a.category)} · S/N {a.serialNumber}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={a.status} />
                  </td>
                  <td className="px-3 py-2">
                    <ConditionBadge condition={a.condition} />
                  </td>
                  <td className="px-3 py-2 text-sm">{a.holderName ?? <span className="text-muted">Nobody</span>}</td>
                  <td className="px-4 py-2 text-right">
                    <RowButton asset={a} onAct={act} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {list.data && list.data.length > 0 && !wide && (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a.id}>
              <article className="card space-y-2 p-4" aria-label={`${a.assetTag}, ${a.name}`}>
                <div className="flex items-start gap-3">
                  <CategoryIcon category={a.category} />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg font-semibold">{a.name}</h2>
                    <p className="text-sm text-muted">
                      {statusLabel(a.category)} · S/N {a.serialNumber}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <OpenButton asset={a} onOpen={() => setOpenId(a.id)} />
                  <StatusBadge status={a.status} />
                  <ConditionBadge condition={a.condition} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-muted">{a.holderName ? `With ${a.holderName}` : 'With nobody'}</span>
                  <RowButton asset={a} onAct={act} />
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={size} />}

      {openId !== null && <AssetPanel assetId={openId} onClose={() => setOpenId(null)} />}
      {dialog?.kind === 'new' && <AssetForm asset={null} onClose={close} />}
      {dialog?.kind === 'assign' && <AssignDialog asset={dialog.asset} onClose={close} />}
      {dialog?.kind === 'checkin' && <CheckInFromRegister asset={dialog.asset} onClose={close} />}
      {dialog?.kind === 'repaired' && <StatusDialog asset={dialog.asset} to="AVAILABLE" onClose={close} />}
      {dialog?.kind === 'found' && <NoteDialog kind="found" asset={dialog.asset} onClose={close} />}
    </>
  )
}
