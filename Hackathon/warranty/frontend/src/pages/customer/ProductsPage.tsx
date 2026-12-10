import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { productApi } from '../../api/endpoints'
import type { Product } from '../../api/types'
import { CategoryIcon } from '../../components/CategoryIcon'
import { ClaimDialog, ProductDialog, RemoveDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Receipt } from '../../components/Receipt'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { cleanFilter, coverage, formatDay } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
const tones = { bad: 'text-bad', warn: 'text-[var(--asked)]', ok: 'text-[var(--ok)]' }

export function ProductsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [claiming, setClaiming] = useState<Product | null>(null)
  const [removing, setRemoving] = useState<Product | null>(null)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['products', filter], queryFn: () => productApi.mine(filter), placeholderData: (previous) => previous })
  return (
    <>
      <PageHeader title="My products" subtitle="What you own, how long it is covered, and the receipts." actions={<Button onClick={() => setEditing('new')}>Register a product</Button>} />
      <div className="mb-5">
        <SearchBox
          label="Search your products"
          value={search}
          placeholder="Name, brand or serial number"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your products…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title={term ? 'Nothing matches' : 'No products yet'} hint="Register what you bought to claim on it later." />}
      {list.data && list.data.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.data.map((p) => {
            const cover = coverage(p)
            return (
              <li key={p.id}>
                <article className="card flex h-full flex-col gap-3 p-4" aria-label={`${p.name}, ${p.serialNumber}`}>
                  <div className="flex gap-3">
                    <CategoryIcon category={p.category} />
                    <div className="min-w-0">
                      <h2 className="break-words font-display text-lg font-semibold">
                        {p.brand} {p.name}
                      </h2>
                      <p className="break-all text-sm text-muted">
                        {p.categoryLabel} · serial {p.serialNumber} · bought {formatDay(p.purchaseDate)}
                      </p>
                      <p className={`text-sm font-semibold ${tones[cover.tone]}`}>{cover.text}</p>
                    </div>
                  </div>
                  <Receipt productId={p.id} file={p.receiptFile} label={p.name} canUpload />
                  <div className="mt-auto flex flex-wrap gap-2">
                    {p.warrantyActive && !p.hasActiveClaim && (
                      <Button compact onClick={() => setClaiming(p)} aria-label={`File a claim for ${p.name}`}>
                        File a claim
                      </Button>
                    )}
                    {p.hasActiveClaim && <p className="self-center text-sm text-muted">A claim is open.</p>}
                    {p.editable && (
                      <>
                        <Button variant="secondary" compact onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                          Edit
                        </Button>
                        <Button variant="secondary" compact onClick={() => setRemoving(p)} aria-label={`Remove ${p.name}`}>
                          Remove
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              </li>
            )
          })}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {editing && <ProductDialog product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {claiming && <ClaimDialog product={claiming} onClose={() => setClaiming(null)} onFiled={(c) => navigate(`/claims/${c.id}`)} />}
      {removing && <RemoveDialog name={removing.name} run={() => productApi.remove(removing.id)} onClose={() => setRemoving(null)} />}
    </>
  )
}
