import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { claimApi, expenseApi } from '../api/endpoints'
import type { Expense } from '../api/types'
import { claimDates, formatDateTime, formatDay, formatMoney, MAX_AMOUNT, needsReceipt, RECEIPT_FROM, statusLabel } from '../format'
import { useRefreshAll } from '../queries'
import { Confirm, Notice } from './parts'
import { useToast } from './Toast'
import { Button, Field, LoadingState, Modal, SelectField, StatusBadge, TextAreaField } from './ui'

/** One claim as a card; the buttons differ between the claimant's list and the manager's. */
export function ClaimCard({ claim, who, actions, children }: { claim: Expense; who?: boolean; actions: ReactNode; children?: ReactNode }) {
  return (
    <article className={`card space-y-2 p-4 ${claim.status === 'RETURNED' ? 'border-bad' : ''}`} aria-label={`Claim ${claim.id}: ${claim.description}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words font-display text-lg font-semibold">{claim.description}</h2>
          <p className="text-sm text-muted">
            {who && `${claim.employeeName} · `}
            {claim.categoryLabel} · {formatDay(claim.expenseDate)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-xl font-semibold">{formatMoney(claim.amount)}</p>
          <StatusBadge status={claim.status} />
        </div>
      </div>
      {claim.possibleDuplicate && <p className="text-sm font-semibold text-[var(--asked)]">Possible duplicate: same date, category and amount as another claim.</p>}
      {claim.receiptRequired && !claim.hasReceipt && claim.status !== 'WITHDRAWN' && claim.status !== 'REJECTED' && (
        <p className="text-sm font-semibold text-bad">No receipt yet. It cannot be approved without one.</p>
      )}
      {claim.managerNote && <p>Needs changes: {claim.managerNote}</p>}
      {claim.rejectionReason && <p>Rejected: {claim.rejectionReason}</p>}
      {claim.status === 'AWAITING_SECOND' && <p className="text-sm">First approval by {claim.firstApprovedBy}.</p>}
      {claim.paidAt && (
        <p className="text-sm">
          Paid {formatDay(claim.paidAt)}, reference {claim.paymentReference}.
        </p>
      )}
      {children}
      <div className="flex flex-wrap gap-2 pt-1">{actions}</div>
    </article>
  )
}

/** The receipt is fetched with the sign-in token and shown from memory, so it never has a public address. */
export function ReceiptDialog({ claim, asManager, onClose }: { claim: Expense; asManager: boolean; onClose: () => void }) {
  const file = useQuery({ queryKey: ['receipt', claim.id, asManager], queryFn: () => claimApi.receipt(claim.id, asManager), gcTime: 0 })
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file.data) return
    const made = URL.createObjectURL(file.data)
    // an object URL is an external resource that must be made and released with the effect
    // eslint-disable-next-line react/set-state-in-effect
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file.data])
  return (
    <Modal title={`Receipt: ${claim.description}`} onClose={onClose} dismissOnBackdrop>
      {file.isLoading && <LoadingState label="Loading the receipt…" />}
      {file.isError && <Notice tone="bad">{errorMessage(file.error)}</Notice>}
      {url && file.data && (
        <div className="space-y-3">
          {file.data.type === 'application/pdf' ? (
            <iframe src={url} title={`Receipt for ${claim.description}`} className="h-96 w-full border border-line" />
          ) : (
            <img src={url} alt={`Receipt for ${claim.description}`} className="max-h-96 w-full object-contain" />
          )}
          <a href={url} download={file.data.type === 'application/pdf' ? 'receipt.pdf' : file.data.type === 'image/png' ? 'receipt.png' : 'receipt.jpg'} className="btn btn-secondary btn-compact">
            Download
          </a>
        </div>
      )}
      <Button variant="secondary" className="mt-3" onClick={onClose}>
        Close
      </Button>
    </Modal>
  )
}

export function HistoryDialog({ claim, asManager, onClose }: { claim: Expense; asManager: boolean; onClose: () => void }) {
  const history = useQuery({ queryKey: ['history', claim.id, asManager], queryFn: () => claimApi.history(claim.id, asManager) })
  return (
    <Modal title={`History: ${claim.description}`} onClose={onClose} dismissOnBackdrop>
      {history.isLoading && <LoadingState label="Loading the history…" />}
      {history.isError && <Notice tone="bad">{errorMessage(history.error)}</Notice>}
      <ol className="divide-y divide-line">
        {history.data?.map((h, i) => (
          <li key={i} className="py-3">
            <p className="font-semibold">{statusLabel(h.status)}</p>
            <p className="text-sm text-muted">
              {formatDateTime(h.at)} · {h.actor}
            </p>
            {h.note && <p className="text-sm">{h.note}</p>}
          </li>
        ))}
      </ol>
      <Button variant="secondary" className="mt-3" onClick={onClose}>
        Close
      </Button>
    </Modal>
  )
}

/**
 * A new claim, or a correction. The claim is saved first and then its receipt is sent; if the file is refused the claim stays, and saving again
 * corrects that same claim rather than making a second one.
 */
export function ClaimForm({ claim, onClose }: { claim: Expense | null; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const categories = useQuery({ queryKey: ['categories'], queryFn: expenseApi.categories, staleTime: Infinity })
  const dates = claimDates()
  const [form, setForm] = useState({
    expenseDate: claim?.expenseDate ?? dates.max,
    category: claim?.category ?? '',
    amount: claim ? String(claim.amount) : '',
    description: claim?.description ?? '',
  })
  const [file, setFile] = useState<File | null>(null)
  const [savedId, setSavedId] = useState<number | null>(claim?.id ?? null)
  const [duplicate, setDuplicate] = useState<string | null>(null)
  const [anyway, setAnyway] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const hasReceipt = claim?.hasReceipt ?? false
  const required = needsReceipt(Number(form.amount)) && !hasReceipt

  const save = useMutation({
    mutationFn: async () => {
      const input = { ...form, amount: form.amount === '' ? null : Number(form.amount), allowDuplicate: anyway }
      const saved = savedId === null ? await expenseApi.submit(input) : await expenseApi.edit(savedId, input)
      setSavedId(saved.id)
      if (file) await expenseApi.attach(saved.id, file)
      return saved
    },
    onSuccess: () => {
      toast.success(claim ? 'Claim corrected and sent' : 'Claim submitted')
      refresh()
      onClose()
    },
    onError: (e) => {
      refresh()
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) setFieldErrors(e.fieldErrors)
      else if (e instanceof ApiError && e.status === 409 && e.message.includes('Confirm')) setDuplicate(e.message)
      else setError(errorMessage(e))
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setFieldErrors({})
    setError(null)
    if (required && !file) {
      setFieldErrors({ receipt: `Add the receipt: it is needed from ${formatMoney(RECEIPT_FROM)}` })
      return
    }
    save.mutate()
  }

  return (
    <Modal title={claim ? 'Correct the claim' : 'New claim'} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        {claim?.managerNote && <Notice>Your manager asks: {claim.managerNote}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date of the expense" type="date" min={dates.min} max={dates.max} value={form.expenseDate} onChange={set('expenseDate')} error={fieldErrors.expenseDate} />
          <SelectField label="Category" value={form.category} onChange={set('category')} error={fieldErrors.category}>
            <option value="">Choose…</option>
            {categories.data?.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </SelectField>
        </div>
        <Field label="Amount in rupees" type="number" min="0.01" step="0.01" max={MAX_AMOUNT} inputMode="decimal" value={form.amount} onChange={set('amount')} error={fieldErrors.amount} />
        <TextAreaField label="What was it for?" value={form.description} onChange={set('description')} maxLength={500} error={fieldErrors.description} />
        <Field
          label={required ? 'Receipt (needed)' : hasReceipt ? 'Replace the receipt (optional)' : 'Receipt (optional)'}
          hint="PDF, PNG or JPEG, up to 5 MB"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          error={fieldErrors.receipt}
        />
        {duplicate && (
          <div className="space-y-2">
            <Notice>{duplicate}</Notice>
            <Confirm checked={anyway} onChange={setAnyway}>
              Submit it anyway
            </Confirm>
          </div>
        )}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" loading={save.isPending} disabled={duplicate !== null && !anyway}>
            {claim ? 'Send again' : 'Submit claim'}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** Confirm, or give a note or a reference: the shape of every one-field decision. */
export function PromptDialog({ title, intro, label, action, danger, run, done, onClose }: {
  title: string
  intro: string
  /** Leave out for a plain confirmation. */
  label?: string
  action: string
  danger?: boolean
  run: (text: string) => Promise<unknown>
  done: string
  onClose: () => void
}) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [text, setText] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const mutation = useMutation({
    mutationFn: () => run(text.trim()),
    onSuccess: () => {
      toast.success(done)
      refresh()
      onClose()
    },
    onError: (e) => {
      const first = e instanceof ApiError ? Object.values(e.fieldErrors)[0] : undefined
      if (first) setFieldError(first)
      else toast.error(errorMessage(e))
    },
  })
  return (
    <Modal title={title} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          setFieldError(undefined)
          mutation.mutate()
        }}
        className="space-y-4"
      >
        <p className="text-muted">{intro}</p>
        {label && <TextAreaField label={label} value={text} onChange={(e) => setText(e.target.value)} maxLength={255} error={fieldError} autoFocus />}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={mutation.isPending}>
            {action}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}
