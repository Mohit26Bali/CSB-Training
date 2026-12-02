import { useState } from 'react'

function initials(name: string): string {
  return name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('')
}

/** A round portrait for the provider's speciality (/providers/<speciality>.jpg), or their initials on a tinted disc. */
export function ProviderPhoto({ name, title, className = 'size-14' }: { id?: number; name: string; title: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  const slug = title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')
  if (!failed) {
    return <img src={`/providers/${slug}.jpg`} alt="" loading="lazy" onError={() => setFailed(true)} className={`shrink-0 rounded-full object-cover ${className}`} />
  }
  return (
    <div aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent ${className}`}>
      {initials(name)}
    </div>
  )
}
