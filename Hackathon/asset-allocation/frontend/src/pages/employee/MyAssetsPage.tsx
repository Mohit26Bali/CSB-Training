import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { employeeApi } from '../../api/endpoints'
import type { Assignment } from '../../api/types'
import { ReturnDialog } from '../../components/Dialogs'
import { useToast } from '../../components/Toast'
import { Button, CategoryIcon, Chip, ConditionBadge, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { formatDay } from '../../format'
import { useRefreshAll } from '../../queries'

function Item({ a, onReturn }: { a: Assignment; onReturn: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const withdraw = useMutation({
    mutationFn: () => employeeApi.withdraw(a.id),
    onSuccess: () => {
      toast.success(`Return request for ${a.assetTag} withdrawn`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <article className={`card flex h-full flex-col gap-3 p-4 sm:p-5 ${a.overdue ? 'border-bad' : ''}`} aria-label={`${a.assetName}, ${a.assetTag}`}>
      <div className="flex items-start gap-3">
        <CategoryIcon category={a.category} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold">{a.assetName}</h2>
          <p className="text-sm text-muted">
            {a.assetTag} · S/N {a.serialNumber}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <StatusBadge status={a.status} label={a.status === 'ASSIGNED' ? 'With you' : undefined} />
        <ConditionBadge condition={a.conditionOut} />
      </div>
      <p className="flex flex-wrap gap-x-4 text-sm">
        <span>Since {formatDay(a.assignedAt)}</span>
        {a.dueDate && <Chip tone={a.overdue ? 'bad' : 'none'} text={`${a.overdue ? 'Overdue since' : 'Due back'} ${formatDay(a.dueDate)}`} />}
      </p>
      {a.note && <p className="text-sm text-muted">{a.note}</p>}
      {a.status === 'RETURN_REQUESTED' && (
        <p className="text-sm">You asked to return it on {formatDay(a.returnRequestedAt)}. Hand it to IT to finish.</p>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        {a.canRequestReturn && (
          <Button compact onClick={onReturn} aria-label={`Return it: ${a.assetTag}`}>
            Return it
          </Button>
        )}
        {a.canWithdrawReturn && (
          <Button variant="secondary" compact loading={withdraw.isPending} onClick={() => withdraw.mutate()} aria-label={`Withdraw the request: ${a.assetTag}`}>
            Withdraw the request
          </Button>
        )}
      </div>
    </article>
  )
}

export function MyAssetsPage() {
  const list = useQuery({ queryKey: ['mine'], queryFn: employeeApi.mine })
  const [returning, setReturning] = useState<Assignment | null>(null)
  return (
    <>
      <PageHeader title="My equipment" subtitle="What you hold, when it is due, and how to hand it back." />
      {list.isLoading && <LoadingState label="Loading your equipment…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data && list.data.length === 0 && <EmptyState title="Nothing assigned to you" hint="When IT hands you equipment it appears here." />}
      {list.data && list.data.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.data.map((a) => (
            <li key={a.id}>
              <Item a={a} onReturn={() => setReturning(a)} />
            </li>
          ))}
        </ul>
      )}
      {returning && <ReturnDialog assignment={returning} onClose={() => setReturning(null)} />}
    </>
  )
}
