/** A quantity stepper. The buttons are 44 px to tap; `name` says which dish, for screen readers. */
export function Stepper({ quantity, onChange, name }: { quantity: number; onChange: (n: number) => void; name: string; size?: 'md' | 'sm' }) {
  const box = 'size-11' // 44 px to tap, at any size of cart
  return (
    <div className="inline-flex items-center" role="group" aria-label={`Quantity of ${name}`}>
      <button type="button" aria-label={`Fewer ${name}`} onClick={() => onChange(quantity - 1)} className={`${box} border border-line-strong bg-surface text-xl leading-none text-ink transition-colors hover:bg-sunken`} style={{ borderRadius: 'var(--r-ctl)' }}>
        −
      </button>
      <span className="w-9 text-center font-semibold text-ink" aria-live="polite">
        {quantity}
      </span>
      <button type="button" aria-label={`More ${name}`} onClick={() => onChange(quantity + 1)} className={`${box} border border-line-strong bg-surface text-xl leading-none text-ink transition-colors hover:bg-sunken`} style={{ borderRadius: 'var(--r-ctl)' }}>
        +
      </button>
    </div>
  )
}
