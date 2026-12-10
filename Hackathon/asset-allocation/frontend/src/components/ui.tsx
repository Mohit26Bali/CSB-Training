import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { statusLabel } from '../format'

/* ---------- Button: one filled button marks the main action, every other action is the quiet one ---------- */

type Variant = 'primary' | 'secondary' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
  /** 44 px instead of 48 px, for actions repeated on every card */
  compact?: boolean
  block?: boolean
}

export function Button({ variant = 'primary', loading, compact, block, disabled, children, className = '', ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`btn btn-${variant} ${compact ? 'btn-compact' : ''} ${block ? 'btn-block' : ''} ${className}`}
    >
      {loading && <Spinner small />}
      {children}
    </button>
  )
}

/* ---------- Feedback states ---------- */

export function Spinner({ small }: { small?: boolean }) {
  return (
    <span
      role="presentation"
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${small ? 'size-4' : 'size-6'}`}
    />
  )
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-muted">
      <Spinner />
      <span>{label}</span>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card border-bad p-6 text-center">
      <p className="font-semibold text-bad">We couldn’t load this</p>
      <p className="mt-1 text-ink">{message}</p>
      {onRetry && (
        <Button variant="secondary" compact className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="card border-dashed p-10 text-center">
      <p className="font-display text-xl font-semibold text-ink">{title}</p>
      {hint && <p className="mt-1 text-muted">{hint}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  )
}

/* ---------- Status: a word, a dot and a colour (never colour alone) ---------- */

const statusStyle: Record<string, string> = {
  AVAILABLE: 'bg-[var(--ok-soft)] text-[var(--ok)]',
  ASSIGNED: 'bg-[var(--held-soft)] text-[var(--held)]',
  RETURN_REQUESTED: 'bg-[var(--asked-soft)] text-[var(--asked)]',
  IN_REPAIR: 'bg-[var(--repair-soft)] text-[var(--repair)]',
  RETIRED: 'bg-[var(--off-soft)] text-[var(--off)]',
  RETURNED: 'bg-[var(--ok-soft)] text-[var(--ok)]',
  TRANSFERRED: 'bg-[var(--off-soft)] text-[var(--off)]',
  CANCELLED: 'bg-[var(--off-soft)] text-[var(--off)]',
  LOST: 'bg-[var(--bad-soft)] text-[var(--bad)]',
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 py-1 text-[0.8125rem] font-semibold leading-none ${statusStyle[status] ?? statusStyle.RETIRED}`}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label ?? statusLabel(status)}
    </span>
  )
}

/** Condition as a word; poor also gets a mark, so it reads even in greyscale. */
export function ConditionBadge({ condition }: { condition: string }) {
  const poor = condition === 'POOR'
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-2.5 py-1 text-[0.8125rem] font-semibold leading-none ${poor ? 'bg-[var(--bad-soft)] text-[var(--bad)]' : 'bg-[var(--off-soft)] text-[var(--off)]'}`}>
      {poor && <span aria-hidden="true">!</span>}
      {statusLabel(condition)} condition
    </span>
  )
}

/* ---------- Form fields: the label is always visible, above the field; the error is under it ---------- */

function describedBy(id: string, error?: string, hint?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined
}

function Message({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error) {
    return (
      <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-bad">
        {error}
      </p>
    )
  }
  return hint ? (
    <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
      {hint}
    </p>
  ) : null
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

export function Field({ label, error, hint, className = '', id: givenId, ...rest }: FieldProps) {
  const generated = useId()
  const id = givenId ?? generated
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest} className={`control ${className}`} />
      <Message id={id} error={error} hint={hint} />
    </div>
  )
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  error?: string
}

export function SelectField({ label, error, children, id: givenId, ...rest }: SelectFieldProps) {
  const generated = useId()
  const id = givenId ?? generated
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <select id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error)} {...rest} className="control">
        {children}
      </select>
      <Message id={id} error={error} />
    </div>
  )
}

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  error?: string
  hint?: string
}

export function TextAreaField({ label, error, hint, id: givenId, ...rest }: TextAreaFieldProps) {
  const generated = useId()
  const id = givenId ?? generated
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <textarea id={id} rows={3} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest} className="control" />
      <Message id={id} error={error} hint={hint} />
    </div>
  )
}

/* ---------- A switch (on/off), 44 px to tap ---------- */

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid size-11 place-items-center disabled:opacity-50"
    >
      <span className={`relative inline-block h-6 w-11 border transition-colors ${checked ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-line-strong bg-sunken'}`} style={{ borderRadius: 'var(--r-ctl)' }}>
        <span className={`absolute top-0.5 size-4 bg-surface shadow-none transition-all ${checked ? 'left-[1.375rem]' : 'left-0.5 !bg-muted'}`} style={{ borderRadius: 'var(--r-ctl)' }} />
      </span>
    </button>
  )
}

/* ---------- A group of toggle buttons (filters, views). aria-pressed marks the one that is on. ---------- */

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={`flex ${className}`}>
      {options.map((o) => (
        <button key={o.value || 'all'} type="button" className="tab" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ---------- Dialogs: focus stays inside, the page behind does not scroll, Escape closes ---------- */

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  /** A dialog sits in the middle (a sheet from the bottom on a phone); a drawer slides in from the right and is wider. */
  variant?: 'dialog' | 'drawer'
  /** Clicking outside closes the dialog. Leave it off when the dialog holds something typed, so a stray click cannot throw it away. */
  dismissOnBackdrop?: boolean
}

export function Modal({ title, onClose, children, dismissOnBackdrop = false, variant = 'dialog' }: ModalProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  // Read while rendering, before an autofocused field inside the dialog takes the focus, so Escape can hand it back to the opener.
  const opener = useRef<HTMLElement | null>(typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null))
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const previous = opener.current
    const scrollLock = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const first = panel.current?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel.current)?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close.current()
        return
      }
      if (e.key !== 'Tab' || !panel.current) return
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault()
        lastItem.focus()
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault()
        firstItem.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = scrollLock
      previous?.focus()
    }
  }, [])

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/55 ${variant === 'drawer' ? 'items-end justify-end sm:items-stretch' : 'items-end justify-center sm:items-center sm:p-4'}`}
      onMouseDown={(e) => {
        if (dismissOnBackdrop && e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={
          variant === 'drawer'
            ? 'sheet-in sm:drawer-in card max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-b-none p-5 sm:max-h-none sm:rounded-none sm:border-y-0 sm:border-r-0 sm:p-6'
            : 'sheet-in card max-h-[92dvh] w-full max-w-lg overflow-y-auto p-6 sm:max-h-[90vh]'
        }
      >
        <h2 id={titleId} className="font-display text-2xl font-semibold text-ink">
          {title}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}

/* ---------- Page chrome ---------- */

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-[62ch] text-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

/** A small line of fact with a tone: overdue in red, waiting in copper, plain otherwise. The words say it; the colour only helps. */
export function Chip({ text, tone }: { text: string; tone: 'bad' | 'warn' | 'none' }) {
  const cls = tone === 'bad' ? 'text-bad font-semibold' : tone === 'warn' ? 'text-[var(--asked)] font-semibold' : 'text-muted'
  return <span className={`text-sm ${cls}`}>{text}</span>
}

const ICONS: Record<string, string[]> = {
  LAPTOP: ['M4 5h16v10H4z', 'M2 19h20'],
  MONITOR: ['M3 4h18v12H3z', 'M8 20h8', 'M12 16v4'],
  PHONE: ['M8 3h8a1 1 0 011 1v16a1 1 0 01-1 1H8a1 1 0 01-1-1V4a1 1 0 011-1z', 'M11 18h2'],
  TABLET: ['M5 3h14a1 1 0 011 1v16a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z', 'M10 18h4'],
  ACCESSORY: ['M5 12a7 7 0 0114 0', 'M5 12v5a2 2 0 002 2h1v-7H5z', 'M19 12v5a2 2 0 01-2 2h-1v-7h3z'],
  OTHER: ['M4 7l8-4 8 4v10l-8 4-8-4z', 'M4 7l8 4 8-4', 'M12 11v10'],
}

/** A drawn icon per category, decorative: the category is always written out next to it. */
export function CategoryIcon({ category, className = '' }: { category: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-md bg-accent-soft text-accent ${className}`}>
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {(ICONS[category] ?? ICONS.OTHER).map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </span>
  )
}
