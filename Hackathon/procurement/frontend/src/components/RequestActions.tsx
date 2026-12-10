import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { managerApi } from '../api/endpoints'
import type { Purchase } from '../api/types'
import { useRefreshAll } from '../queries'
import { OrderDialog, ReasonDialog, type Action } from './Dialogs'
import { useToast } from './Toast'
import { Button } from './ui'

/** What a manager can do with a request, given where it stands. In a list, buttons carry the number in their name. */
export function ManagerActions({ request: r, inList }: { request: Purchase; inList?: boolean }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [dialog, setDialog] = useState<Action | null>(null)
  const act = useMutation({
    mutationFn: (kind: 'approve' | 'deliver') => (kind === 'approve' ? managerApi.approve(r.id) : managerApi.deliver(r.id)),
    onSuccess: (done) => {
      toast.success(`${done.number} ${done.status === 'APPROVED' ? 'approved' : 'marked as delivered'}`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const named = (label: string) => (inList ? `${label} ${r.number}` : undefined)
  const compact = inList
  if (!['PENDING', 'APPROVED', 'ORDERED'].includes(r.status)) return null
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={inList ? `Actions for ${r.number}` : 'Actions'}>
      {r.status === 'PENDING' && (
        <>
          <Button compact={compact} loading={act.isPending} onClick={() => act.mutate('approve')} aria-label={named('Approve')}>
            Approve
          </Button>
          <Button variant="secondary" compact={compact} onClick={() => setDialog('reject')} aria-label={named('Reject')}>
            Reject
          </Button>
        </>
      )}
      {r.status === 'APPROVED' && (
        <Button compact={compact} onClick={() => setDialog('order')} aria-label={named('Mark ordered')}>
          Mark ordered
        </Button>
      )}
      {r.status === 'ORDERED' && (
        <Button compact={compact} loading={act.isPending} onClick={() => act.mutate('deliver')} aria-label={named('Mark delivered')}>
          Mark delivered
        </Button>
      )}
      {r.status !== 'PENDING' && (
        <Button variant="secondary" compact={compact} onClick={() => setDialog('cancel')} aria-label={named('Cancel')}>
          Cancel
        </Button>
      )}
      {(dialog === 'reject' || dialog === 'cancel') && <ReasonDialog request={r} kind={dialog} onClose={() => setDialog(null)} />}
      {dialog === 'order' && <OrderDialog request={r} onClose={() => setDialog(null)} />}
    </div>
  )
}
