import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { agentApi } from '../api/endpoints'
import type { Claim } from '../api/types'
import { useRefreshAll } from '../queries'
import { CompleteDialog, TextDialog } from './Dialogs'
import { useToast } from './Toast'
import { Button } from './ui'

/** What an agent can do with a claim, given where it stands. In a list, buttons carry the claim number. */
export function AgentActions({ claim: c, inList }: { claim: Claim; inList?: boolean }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [dialog, setDialog] = useState<'reject' | 'ask' | 'complete' | null>(null)
  const act = useMutation({
    mutationFn: (kind: 'approve' | 'repair') => (kind === 'approve' ? agentApi.approve(c.id) : agentApi.startRepair(c.id)),
    onSuccess: (done) => {
      toast.success(`${done.number} ${done.status === 'APPROVED' ? 'approved' : 'is in repair'}`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const named = (label: string) => (inList ? `${label} ${c.number}` : undefined)
  if (!['PENDING', 'NEEDS_INFO', 'APPROVED', 'IN_REPAIR'].includes(c.status)) return null
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={inList ? `Actions for ${c.number}` : 'Actions'}>
      {c.status === 'PENDING' && (
        <>
          <Button compact={inList} loading={act.isPending} onClick={() => act.mutate('approve')} aria-label={named('Approve')}>
            Approve
          </Button>
          <Button variant="secondary" compact={inList} onClick={() => setDialog('ask')} aria-label={named('Ask about')}>
            Ask
          </Button>
        </>
      )}
      {(c.status === 'PENDING' || c.status === 'NEEDS_INFO') && (
        <Button variant="secondary" compact={inList} onClick={() => setDialog('reject')} aria-label={named('Reject')}>
          Reject
        </Button>
      )}
      {c.status === 'APPROVED' && (
        <Button compact={inList} loading={act.isPending} onClick={() => act.mutate('repair')} aria-label={named('Start repair')}>
          Start repair
        </Button>
      )}
      {c.status === 'IN_REPAIR' && (
        <Button compact={inList} onClick={() => setDialog('complete')} aria-label={named('Complete')}>
          Complete
        </Button>
      )}
      {(dialog === 'reject' || dialog === 'ask') && <TextDialog claim={c} kind={dialog} onClose={() => setDialog(null)} />}
      {dialog === 'complete' && <CompleteDialog claim={c} onClose={() => setDialog(null)} />}
    </div>
  )
}
