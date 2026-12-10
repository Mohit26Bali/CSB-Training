import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../api/client'
import { managerApi, requestApi } from '../api/endpoints'
import type { Purchase } from '../api/types'
import { amountOf, EMPTY_FORM, estimate, formatMoney, plural, toInput, type RequestForm } from '../format'
import { useRefreshAll } from '../queries'
import { Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, Modal, SelectField, TextAreaField } from './ui'

/** Runs one change, shows field errors under the fields and anything else as a message, then refreshes and closes. */
function useSubmit<T>(run: () => Promise<T>, done: (result: T) => void, onClose: () => void) {
  const refresh = useRefreshAll()
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      done(result)
      refresh()
      onClose()
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) setFieldErrors(e.fieldErrors)
      else setError(errorMessage(e))
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setFieldErrors({})
    setError(null)
    mutation.mutate()
  }
  return { submit, fieldErrors, error, busy: mutation.isPending }
}

function Form({ title, onClose, onSubmit, error, busy, action, danger, children }: {
  title: string
  onClose: () => void
  onSubmit: (e: FormEvent) => void
  error: string | null
  busy: boolean
  action: string
  danger?: boolean
  children: ReactNode
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {children}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>
            {action}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function NewRequestDialog({ initial = EMPTY_FORM, onClose, onSent }: { initial?: RequestForm; onClose: () => void; onSent: (r: Purchase) => void }) {
  const toast = useToast()
  const categories = useQuery({ queryKey: ['categories'], queryFn: requestApi.categories, staleTime: Infinity })
  const [form, setForm] = useState<RequestForm>(initial)
  const set = (key: keyof RequestForm) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const similar = useQuery({ queryKey: ['similar', form.category], queryFn: () => requestApi.similar(form.category), enabled: form.category !== '' })
  const submit = useSubmit(
    () => requestApi.submit(toInput(form)),
    (r) => {
      toast.success(`${r.number} sent for approval`)
      onSent(r)
    },
    onClose,
  )
  const total = estimate(form)
  return (
    <Form title="New request" onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action="Send request">
      <SelectField label="Category" value={form.category} onChange={set('category')} error={submit.fieldErrors.category}>
        <option value="">Choose…</option>
        {categories.data?.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </SelectField>
      {similar.data && similar.data.count > 0 && (
        <Notice tone="info">
          You already have {plural(similar.data.count, 'unfinished request')} here:{' '}
          {similar.data.items.map((i, n) => (
            <span key={i.id}>
              {n > 0 && ', '}
              <Link to={`/requests/${i.id}`} className="link" onClick={onClose}>
                {i.number}
              </Link>{' '}
              ({i.itemName})
            </span>
          ))}
          . Send this only if it is something else.
        </Notice>
      )}
      <Field label="Item" value={form.itemName} onChange={set('itemName')} maxLength={120} error={submit.fieldErrors.itemName} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quantity" type="number" min="1" step="1" inputMode="numeric" value={form.quantity} onChange={set('quantity')} error={submit.fieldErrors.quantity} />
        <Field label="Cost of one (₹)" type="number" min="0.01" step="0.01" inputMode="decimal" value={form.estimatedUnitCost} onChange={set('estimatedUnitCost')} error={submit.fieldErrors.estimatedUnitCost} />
      </div>
      <p className="text-sm text-muted" aria-live="polite">
        {total === null ? 'Enter a whole quantity and a cost to see the total.' : `Estimated total: ${formatMoney(total)}`}
      </p>
      <TextAreaField label="Why is it needed?" value={form.justification} onChange={set('justification')} maxLength={500} error={submit.fieldErrors.justification} />
    </Form>
  )
}

export type Action = 'withdraw' | 'reject' | 'cancel' | 'order'

const REASONS = {
  withdraw: { title: 'Withdraw', label: 'Why (optional)', action: 'Withdraw it', done: 'withdrawn' },
  reject: { title: 'Reject', label: 'Why is it rejected?', action: 'Reject it', done: 'rejected' },
  cancel: { title: 'Cancel', label: 'Why is it cancelled?', action: 'Cancel the request', done: 'cancelled' },
}

/** Withdraw, reject or cancel: each takes a reason the requester can read. */
export function ReasonDialog({ request, kind, onClose }: { request: Purchase; kind: keyof typeof REASONS; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const text = REASONS[kind]
  const form = useSubmit(
    () => {
      if (kind === 'withdraw') return requestApi.withdraw(request.id, reason.trim())
      return kind === 'reject' ? managerApi.reject(request.id, reason.trim()) : managerApi.cancel(request.id, reason.trim())
    },
    () => toast.success(`${request.number} ${text.done}`),
    onClose,
  )
  return (
    <Form title={`${text.title}: ${request.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={text.action} danger>
      <p>
        {request.quantity} × {request.itemName}, {formatMoney(amountOf(request))}
      </p>
      {kind === 'cancel' && <p className="text-sm text-muted">The money goes back to that month’s budget.</p>}
      <TextAreaField label={text.label} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} error={form.fieldErrors.reason} autoFocus />
    </Form>
  )
}

export function OrderDialog({ request, onClose }: { request: Purchase; onClose: () => void }) {
  const toast = useToast()
  const [reference, setReference] = useState('')
  const [paid, setPaid] = useState('')
  const form = useSubmit(
    () => managerApi.order(request.id, reference.trim(), paid.trim() === '' ? null : Number(paid)),
    () => toast.success(`${request.number} marked as ordered`),
    onClose,
  )
  return (
    <Form title={`Mark ordered: ${request.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Mark ordered">
      <p>
        {request.quantity} × {request.itemName}, estimated {formatMoney(request.estimatedTotal)}
      </p>
      <Field label="Order reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={40} error={form.fieldErrors.orderReference} autoFocus />
      <Field
        label="Price paid for all of it (₹, optional)"
        hint="Leave empty to keep the estimate. A higher price must still fit the budget."
        type="number"
        min="0.01"
        step="0.01"
        inputMode="decimal"
        value={paid}
        onChange={(e) => setPaid(e.target.value)}
        error={form.fieldErrors.actualTotal}
      />
    </Form>
  )
}
