import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { adminApi, registrationApi } from '../api/endpoints'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Modal, TextAreaField } from './ui'

/** A reason box and two buttons: shared by every "are you sure, and why?" in the app. */
function ReasonForm({
  title,
  lead,
  label,
  required,
  confirmLabel,
  keepLabel,
  action,
  onDone,
  onClose,
}: {
  title: string
  lead: string
  label: string
  required?: boolean
  confirmLabel: string
  keepLabel: string
  action: (reason: string) => Promise<unknown>
  onDone: () => void
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const run = useMutation({
    mutationFn: () => action(reason),
    onSuccess: () => {
      queryClient.invalidateQueries()
      onDone()
      onClose()
    },
    onError: (err) => {
      const message = errorMessage(err)
      if (required && /reason/i.test(message)) setFieldError(message)
      else setError(message)
      queryClient.invalidateQueries()
    },
  })
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          setFieldError(undefined)
          run.mutate()
        }}
        noValidate
        className="space-y-4"
      >
        <p className="text-muted">{lead}</p>
        {error && <Notice tone="bad">{error}</Notice>}
        <TextAreaField label={label} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={fieldError} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={run.isPending}>
            {keepLabel}
          </Button>
          <Button type="submit" variant="danger" loading={run.isPending}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** An employee gives up their seat or their place on the waitlist. */
export function CancelRegistrationModal({ id, title, waitlisted, onClose }: { id: number; title: string; waitlisted: boolean; onClose: () => void }) {
  const toast = useToast()
  return (
    <ReasonForm
      title="Cancel your registration?"
      lead={waitlisted ? `You give up your place on the waitlist for ‘${title}’.` : `You give up your seat at ‘${title}’. The first person on the waitlist, if any, gets it.`}
      label="Why? (optional)"
      confirmLabel="Cancel registration"
      keepLabel="Keep my registration"
      action={(reason) => registrationApi.cancel(id, reason)}
      onDone={() => toast.success('Your registration is cancelled')}
      onClose={onClose}
    />
  )
}

/** An admin cancels an event. Everyone registered keeps the registration, marked as cancelled, and sees the reason. */
export function CancelEventModal({ id, title, people, onClose }: { id: number; title: string; people: number; onClose: () => void }) {
  const toast = useToast()
  return (
    <ReasonForm
      title={`Cancel ‘${title}’?`}
      lead={people > 0 ? `${people} ${people === 1 ? 'person is' : 'people are'} registered or waiting. They keep the registration, marked as cancelled, and see your reason.` : 'Nobody is registered yet.'}
      label="Reason (the registered people see this)"
      confirmLabel="Cancel event"
      keepLabel="Keep the event"
      action={(reason) => adminApi.cancel(id, reason)}
      onDone={() => toast.success(`‘${title}’ is cancelled`)}
      onClose={onClose}
    />
  )
}

/** An admin removes one person from an event. The reason is required and the person sees it. */
export function RemoveParticipantModal({ id, name, onClose }: { id: number; name: string; onClose: () => void }) {
  const toast = useToast()
  return (
    <ReasonForm
      title={`Remove ${name}?`}
      lead="They lose their seat or their place on the waitlist and are told why. A freed seat goes to the first person waiting."
      label="Reason (the person sees this)"
      required
      confirmLabel="Remove"
      keepLabel="Keep them"
      action={(reason) => adminApi.remove(id, reason)}
      onDone={() => toast.success(`${name} was removed`)}
      onClose={onClose}
    />
  )
}
