import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { managerApi } from '../../api/endpoints'
import type { Expense, ExpenseStatus } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { ClaimCard, HistoryDialog, PromptDialog, ReceiptDialog } from '../../components/Claims'
import { Confirm, Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented } from '../../components/ui'
import { canDecide, cleanFilter, formatMoney, plural, REVIEW_TABS } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
type Open = { kind: 'approve' | 'reject' | 'return' | 'receipt' | 'history'; claim: Expense } | { kind: 'pay'; claims: Expense[] } | null

export function ReviewPage() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [status, setStatus] = useState<'' | ExpenseStatus>((params.get('status') as ExpenseStatus | null) ?? 'PENDING')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<Open>(null)
  const [chosen, setChosen] = useState<Expense[]>([])
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['claims', filter], queryFn: () => managerApi.list(filter), placeholderData: (previous) => previous, refetchInterval: 30_000 })
  const me = user?.username ?? ''
  const close = () => setOpen(null)
  const reset = (fn: () => void) => {
    fn()
    setPage(0)
    setChosen([])
  }
  const total = chosen.reduce((sum, c) => sum + c.amount, 0)

  return (
    <>
      <PageHeader title="Review" subtitle="Newest first. A claim over ₹50,000 needs two managers." />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented label="Show" value={status} options={REVIEW_TABS} onChange={(v) => reset(() => setStatus(v))} />
      </div>
      <div className="mb-5">
        <SearchBox label="Search" value={search} placeholder="Employee or what it was for" onChange={(v) => reset(() => setSearch(v))} />
      </div>

      {status === 'APPROVED' && chosen.length > 0 && (
        <div className="card mb-3 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="font-semibold">
            {plural(chosen.length, 'claim')} chosen, {formatMoney(total)}
          </p>
          <Button onClick={() => setOpen({ kind: 'pay', claims: chosen })}>Mark as paid</Button>
        </div>
      )}

      {list.isLoading && <LoadingState label="Loading claims…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title="Nothing here" hint="No claims in this list." />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((c) => (
            <li key={c.id}>
              <ClaimCard
                claim={c}
                who
                actions={
                  <>
                    {canDecide(c, me) && (
                      <>
                        <Button compact disabled={c.receiptRequired && !c.hasReceipt} onClick={() => setOpen({ kind: 'approve', claim: c })} aria-label={`Approve: ${c.employeeName}, ${c.description}`}>
                          Approve
                        </Button>
                        <Button compact variant="secondary" onClick={() => setOpen({ kind: 'return', claim: c })} aria-label={`Return: ${c.employeeName}, ${c.description}`}>
                          Return
                        </Button>
                        <Button compact variant="secondary" onClick={() => setOpen({ kind: 'reject', claim: c })} aria-label={`Reject: ${c.employeeName}, ${c.description}`}>
                          Reject
                        </Button>
                      </>
                    )}
                    {c.hasReceipt && (
                      <Button compact variant="secondary" onClick={() => setOpen({ kind: 'receipt', claim: c })} aria-label={`Receipt: ${c.employeeName}, ${c.description}`}>
                        Receipt
                      </Button>
                    )}
                    <Button compact variant="secondary" onClick={() => setOpen({ kind: 'history', claim: c })} aria-label={`History: ${c.employeeName}, ${c.description}`}>
                      History
                    </Button>
                  </>
                }
              >
                {c.status === 'APPROVED' && c.employeeUsername !== me && status === 'APPROVED' && (
                  <Confirm checked={chosen.some((x) => x.id === c.id)} onChange={(on) => setChosen((list) => (on ? [...list, c] : list.filter((x) => x.id !== c.id)))}>
                    Include in the payment: {c.employeeName}, {formatMoney(c.amount)}
                  </Confirm>
                )}
                {(c.status === 'PENDING' || c.status === 'AWAITING_SECOND') && !canDecide(c, me) && (
                  <p className="text-sm text-muted">{c.employeeUsername === me ? 'Your own claim: another manager decides it.' : 'You gave the first approval.'}</p>
                )}
              </ClaimCard>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}

      {open?.kind === 'approve' && (
        <PromptDialog title="Approve this claim?" intro={`${open.claim.employeeName}, ${formatMoney(open.claim.amount)}: ${open.claim.description}`} action="Approve" run={() => managerApi.approve(open.claim.id)} done="Approved" onClose={close} />
      )}
      {open?.kind === 'reject' && (
        <PromptDialog title="Reject this claim" intro="Rejecting is final. The employee reads your reason." label="Reason" action="Reject" danger run={(reason) => managerApi.reject(open.claim.id, reason)} done="Rejected" onClose={close} />
      )}
      {open?.kind === 'return' && (
        <PromptDialog title="Return for changes" intro="The employee can correct it and send it again." label="What needs changing?" action="Return it" run={(note) => managerApi.sendBack(open.claim.id, note)} done="Returned to the employee" onClose={close} />
      )}
      {open?.kind === 'pay' && (
        <PromptDialog
          title="Mark as paid"
          intro={`${plural(open.claims.length, 'claim')}, ${formatMoney(open.claims.reduce((sum, c) => sum + c.amount, 0))}. Enter the bank or payroll reference.`}
          label="Payment reference"
          action="Mark as paid"
          run={async (reference) => {
            await managerApi.pay(open.claims.map((c) => c.id), reference)
            setChosen([])
          }}
          done="Marked as paid"
          onClose={close}
        />
      )}
      {open?.kind === 'receipt' && <ReceiptDialog claim={open.claim} asManager onClose={close} />}
      {open?.kind === 'history' && <HistoryDialog claim={open.claim} asManager onClose={close} />}
    </>
  )
}
