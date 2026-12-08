import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { adminApi, applicationApi } from '../api/endpoints'
import type { Application, Program } from '../api/types'
import { comparison, formatMoney, plural } from '../format'
import { Confirm, Notice } from './parts'
import { useToast } from './Toast'
import { Button, Modal, TextAreaField } from './ui'

/** Approve one application. Approving below the criteria needs a confirmation; with no award left it cannot be done. */
export function ApproveModal({ application, program, onClose }: { application: Application; program: Program | undefined; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [okBelow, setOkBelow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const noneLeft = program?.awardsLeft === 0
  const below = !application.meetsCriteria

  const approve = useMutation({
    mutationFn: () => adminApi.approve(application.id, reason),
    onSuccess: (a) => {
      toast.success(`${a.studentName} is awarded ${formatMoney(a.awardedAmount ?? a.programAmount)} from ‘${a.programName}’`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(err instanceof ApiError ? (err.fieldErrors.reason ?? err.message) : errorMessage(err))
      queryClient.invalidateQueries()
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    approve.mutate()
  }

  return (
    <Modal title={`Approve ${application.studentName}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-muted">
          ‘{application.programName}’ · {formatMoney(application.programAmount)} is promised and recorded now.
          {program && program.awards !== null ? ` ${program.awardsLeft} of ${plural(program.awards, 'award')} left.` : ''}
        </p>
        {noneLeft && <Notice tone="bad">All the awards for this scholarship have been given. You can still reject this application.</Notice>}
        {below && !noneLeft && (
          <>
            <Notice>
              This application does not meet the criteria. {comparison(application.gpa, application.annualFamilyIncome, program ?? { minGpa: 0, maxFamilyIncome: Infinity }).gpa}.
            </Notice>
            <Confirm checked={okBelow} onChange={setOkBelow}>
              Approve although it does not meet the criteria
            </Confirm>
          </>
        )}
        {error && !noneLeft && <Notice tone="bad">{error}</Notice>}
        <TextAreaField label="Reason (the student sees this)" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={approve.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={approve.isPending} disabled={noneLeft || (below && !okBelow)}>
            Approve
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** Reject one application, or several at once with the same reason (the student sees it). */
export function RejectModal({ applications, onClose }: { applications: Application[]; onClose: (done: boolean) => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const reject = useMutation({
    mutationFn: async () => {
      const results = await Promise.allSettled(applications.map((a) => adminApi.reject(a.id, reason)))
      const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]
      if (failed.length === results.length) throw failed[0].reason
      return { done: results.length - failed.length, failed: failed.length }
    },
    onSuccess: ({ done, failed }) => {
      toast.success(applications.length === 1 ? `Rejected ${applications[0].studentName}’s application` : `Rejected ${plural(done, 'application')}`)
      if (failed > 0) toast.error(`${plural(failed, 'application')} could not be rejected. Someone may have decided it already.`)
      queryClient.invalidateQueries()
      onClose(true)
    },
    onError: (err) => setError(err instanceof ApiError ? (err.fieldErrors.reason ?? err.message) : errorMessage(err)),
  })

  return (
    <Modal title={applications.length === 1 ? `Reject ${applications[0].studentName}’s application` : `Reject ${applications.length} applications`} onClose={() => onClose(false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          reject.mutate()
        }}
        noValidate
        className="space-y-4"
      >
        {applications.length > 1 && <p className="text-muted">The same reason goes to each of them: {applications.map((a) => a.studentName).join(', ')}.</p>}
        <TextAreaField label="Reason (the student sees this)" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} error={error ?? undefined} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onClose(false)} disabled={reject.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={reject.isPending}>
            Reject
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** A student takes back an application that is still waiting. They can apply again while the scholarship is open. */
export function WithdrawModal({ application, onClose }: { application: Application; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const withdraw = useMutation({
    mutationFn: () => applicationApi.withdraw(application.id, reason),
    onSuccess: () => {
      toast.success('Your application is withdrawn')
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })
  return (
    <Modal title="Withdraw this application?" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          withdraw.mutate()
        }}
        noValidate
        className="space-y-4"
      >
        <p className="text-muted">‘{application.programName}’ will no longer be reviewed. While the scholarship is open you can apply again with new details.</p>
        {error && <Notice tone="bad">{error}</Notice>}
        <TextAreaField label="Why? (optional)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={withdraw.isPending}>
            Keep my application
          </Button>
          <Button type="submit" variant="danger" loading={withdraw.isPending}>
            Withdraw
          </Button>
        </div>
      </form>
    </Modal>
  )
}
