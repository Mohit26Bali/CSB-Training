import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { agentApi, claimApi, productApi } from '../api/endpoints'
import type { Claim, ClaimPriority, Product, ProductInput, RepairOutcome } from '../api/types'
import { localDate, statusLabel } from '../format'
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

export function ProductDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const toast = useToast()
  const categories = useQuery({ queryKey: ['categories'], queryFn: productApi.categories, staleTime: Infinity })
  const [form, setForm] = useState({
    name: product?.name ?? '',
    brand: product?.brand ?? '',
    category: product?.category ?? '',
    serialNumber: product?.serialNumber ?? '',
    purchaseDate: product?.purchaseDate ?? '',
    warrantyMonths: String(product?.warrantyMonths ?? 12),
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const submit = useSubmit(
    () => {
      const input = { ...form, purchaseDate: form.purchaseDate || (null as unknown as string), warrantyMonths: Number(form.warrantyMonths) } as ProductInput
      return product ? productApi.update(product.id, input) : productApi.register(input)
    },
    (p) => toast.success(product ? `${p.name} saved` : `${p.name} registered. Add its receipt`),
    onClose,
  )
  return (
    <Form title={product ? 'Edit product' : 'Register a product'} onClose={onClose} onSubmit={submit.submit} error={submit.error} busy={submit.busy} action={product ? 'Save' : 'Register'}>
      <Field label="Product name" value={form.name} onChange={set('name')} maxLength={120} error={submit.fieldErrors.name} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Brand" value={form.brand} onChange={set('brand')} maxLength={80} error={submit.fieldErrors.brand} />
        <SelectField label="Category" value={form.category} onChange={set('category')} error={submit.fieldErrors.category}>
          <option value="">Choose…</option>
          {categories.data?.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </SelectField>
      </div>
      <Field label="Serial number" value={form.serialNumber} onChange={set('serialNumber')} maxLength={40} error={submit.fieldErrors.serialNumber} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Purchase date" type="date" max={localDate()} value={form.purchaseDate} onChange={set('purchaseDate')} error={submit.fieldErrors.purchaseDate} />
        <Field label="Warranty (months)" type="number" min="1" max="60" value={form.warrantyMonths} onChange={set('warrantyMonths')} error={submit.fieldErrors.warrantyMonths} />
      </div>
    </Form>
  )
}

export function ClaimDialog({ product, onClose, onFiled }: { product: Product; onClose: () => void; onFiled: (c: Claim) => void }) {
  const toast = useToast()
  const [issue, setIssue] = useState('')
  const [priority, setPriority] = useState<ClaimPriority>('MEDIUM')
  const form = useSubmit(
    () => claimApi.file(product.id, issue.trim(), priority),
    (c) => {
      toast.success(`${c.number} filed`)
      onFiled(c)
    },
    onClose,
  )
  return (
    <Form title={`File a claim: ${product.name}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="File claim">
      {!product.receiptFile && <Notice>Add the receipt from “My products” too: a claim cannot be approved without it.</Notice>}
      <TextAreaField label="What is wrong?" value={issue} onChange={(e) => setIssue(e.target.value)} maxLength={1000} error={form.fieldErrors.issueDescription} />
      <SelectField label="How urgent is it?" value={priority} onChange={(e) => setPriority(e.target.value as ClaimPriority)}>
        <option value="LOW">Low</option>
        <option value="MEDIUM">Medium</option>
        <option value="HIGH">High</option>
      </SelectField>
    </Form>
  )
}

export type TextAction = 'reject' | 'ask' | 'withdraw'

const TEXT = {
  reject: { title: 'Reject', label: 'Why is it rejected?', action: 'Reject claim', done: 'rejected' },
  ask: { title: 'Ask the customer', label: 'What do you need from them?', action: 'Send question', done: 'is waiting for the customer' },
  withdraw: { title: 'Withdraw', label: 'Why (optional)', action: 'Withdraw it', done: 'withdrawn' },
}

export function TextDialog({ claim, kind, onClose }: { claim: Claim; kind: TextAction; onClose: () => void }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const copy = TEXT[kind]
  const form = useSubmit(
    () => (kind === 'reject' ? agentApi.reject(claim.id, text.trim()) : kind === 'ask' ? agentApi.requestInfo(claim.id, text.trim()) : claimApi.withdraw(claim.id, text.trim())),
    () => toast.success(`${claim.number} ${copy.done}`),
    onClose,
  )
  return (
    <Form title={`${copy.title}: ${claim.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action={copy.action} danger={kind !== 'ask'}>
      <p>
        {claim.brand} {claim.productName}
      </p>
      <TextAreaField label={copy.label} value={text} onChange={(e) => setText(e.target.value)} maxLength={kind === 'ask' ? 1000 : 255} error={form.fieldErrors.reason ?? form.fieldErrors.text} autoFocus />
    </Form>
  )
}

export function CompleteDialog({ claim, onClose }: { claim: Claim; onClose: () => void }) {
  const toast = useToast()
  const [outcome, setOutcome] = useState<RepairOutcome | ''>('')
  const [note, setNote] = useState('')
  const form = useSubmit(
    () => agentApi.complete(claim.id, outcome, note.trim()),
    () => toast.success(`${claim.number} completed`),
    onClose,
  )
  return (
    <Form title={`Complete: ${claim.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Complete claim">
      <SelectField label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as RepairOutcome | '')} error={form.fieldErrors.outcome}>
        <option value="">Choose…</option>
        {(['REPAIRED', 'REPLACED', 'NO_FAULT_FOUND'] as const).map((o) => (
          <option key={o} value={o}>
            {statusLabel(o)}
          </option>
        ))}
      </SelectField>
      <TextAreaField label="What was done?" hint="The customer reads this." value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} error={form.fieldErrors.resolutionNote} />
    </Form>
  )
}

export function WarrantyDialog({ claim, onClose }: { claim: Claim; onClose: () => void }) {
  const toast = useToast()
  const [date, setDate] = useState(claim.purchaseDate)
  const [months, setMonths] = useState(String(claim.warrantyMonths))
  const [note, setNote] = useState('')
  const form = useSubmit(
    () => agentApi.warranty(claim.id, date, Number(months), note.trim()),
    () => toast.success('Warranty corrected'),
    onClose,
  )
  return (
    <Form title={`Correct the warranty: ${claim.number}`} onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Save">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Purchase date" type="date" max={localDate()} value={date} onChange={(e) => setDate(e.target.value)} error={form.fieldErrors.purchaseDate} />
        <Field label="Warranty (months)" type="number" min="1" max="60" value={months} onChange={(e) => setMonths(e.target.value)} error={form.fieldErrors.warrantyMonths} />
      </div>
      <TextAreaField label="Why?" hint="For example, what the receipt shows." value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} error={form.fieldErrors.note} />
    </Form>
  )
}

export function RemoveDialog({ name, run, onClose, onDone }: { name: string; run: () => Promise<unknown>; onClose: () => void; onDone?: () => void }) {
  const toast = useToast()
  const form = useSubmit(
    run,
    () => {
      toast.success(`${name} removed`)
      onDone?.()
    },
    onClose,
  )
  return (
    <Form title="Remove this product?" onClose={onClose} onSubmit={form.submit} error={form.error} busy={form.busy} action="Remove product" danger>
      <p>{name} and its receipt will be deleted.</p>
    </Form>
  )
}
