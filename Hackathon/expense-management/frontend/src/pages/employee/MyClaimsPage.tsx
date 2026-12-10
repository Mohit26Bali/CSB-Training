import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { expenseApi } from '../../api/endpoints'
import type { Expense, ExpenseStatus } from '../../api/types'
import { ClaimCard, ClaimForm, HistoryDialog, PromptDialog, ReceiptDialog } from '../../components/Claims'
import { Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { cleanFilter, formatMoney, plural } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
const TABS: { value: '' | ExpenseStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'RETURNED', label: 'Needs changes' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PAID', label: 'Paid' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
]

type Open = { kind: 'form'; claim: Expense | null } | { kind: 'receipt' | 'history' | 'withdraw'; claim: Expense } | null

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="break-words font-display text-2xl font-semibold">{value}</p>
      <p className="text-sm text-muted">{hint}</p>
    </div>
  )
}

export function MyClaimsPage() {
  const [status, setStatus] = useState<'' | ExpenseStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<Open>(null)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['mine', filter], queryFn: () => expenseApi.mine(filter), placeholderData: (previous) => previous })
  const summary = useQuery({ queryKey: ['summary'], queryFn: expenseApi.summary })
  const s = summary.data
  const close = () => setOpen(null)
  return (
    <>
      <PageHeader title="My claims" subtitle="What you claimed, and where each one is." actions={<Button onClick={() => setOpen({ kind: 'form', claim: null })}>New claim</Button>} />
      {s && (
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          <Tile label="Waiting" value={formatMoney(s.pendingAmount)} hint={plural(s.pendingCount, 'claim')} />
          <Tile label="Approved" value={formatMoney(s.approvedAmount)} hint={`${plural(s.approvedCount, 'claim')}, ${formatMoney(s.paidAmount)} paid`} />
          <Tile label="Needs your changes" value={String(s.returnedCount)} hint={s.returnedCount === 1 ? 'claim returned to you' : 'claims returned to you'} />
        </div>
      )}
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={status}
          options={TABS}
          onChange={(v) => {
            setStatus(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search your claims"
          value={search}
          placeholder="What it was for"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading your claims…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title={status || term ? 'Nothing matches' : 'No claims yet'} hint={status || term ? 'Try another tab or word.' : 'Add your first expense.'} />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((c) => (
            <li key={c.id}>
              <ClaimCard
                claim={c}
                actions={
                  <>
                    {c.canEdit && (
                      <Button compact onClick={() => setOpen({ kind: 'form', claim: c })} aria-label={`${c.status === 'RETURNED' ? 'Correct' : 'Edit'}: ${c.description}`}>
                        {c.status === 'RETURNED' ? 'Correct' : 'Edit'}
                      </Button>
                    )}
                    {c.hasReceipt && (
                      <Button compact variant="secondary" onClick={() => setOpen({ kind: 'receipt', claim: c })} aria-label={`Receipt: ${c.description}`}>
                        Receipt
                      </Button>
                    )}
                    <Button compact variant="secondary" onClick={() => setOpen({ kind: 'history', claim: c })} aria-label={`History: ${c.description}`}>
                      History
                    </Button>
                    {c.canEdit && (
                      <Button compact variant="secondary" onClick={() => setOpen({ kind: 'withdraw', claim: c })} aria-label={`Withdraw: ${c.description}`}>
                        Withdraw
                      </Button>
                    )}
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {open?.kind === 'form' && <ClaimForm claim={open.claim} onClose={close} />}
      {open?.kind === 'receipt' && <ReceiptDialog claim={open.claim} asManager={false} onClose={close} />}
      {open?.kind === 'history' && <HistoryDialog claim={open.claim} asManager={false} onClose={close} />}
      {open?.kind === 'withdraw' && (
        <PromptDialog
          title="Withdraw this claim?"
          intro={`${open.claim.description}, ${formatMoney(open.claim.amount)}. It will not be paid.`}
          action="Withdraw"
          danger
          run={() => expenseApi.withdraw(open.claim.id)}
          done="Claim withdrawn"
          onClose={close}
        />
      )}
    </>
  )
}
