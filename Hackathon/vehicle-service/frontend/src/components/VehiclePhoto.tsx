import { useState } from 'react'
import type { VehicleType } from '../api/types'

/** A picture for the vehicle's kind (two per kind, picked by id), or a plain tile with its first letter when it is missing. */
export function VehiclePhoto({ type, id, className = '' }: { type: VehicleType; id: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (!failed) {
    return <img src={`/vehicles/${type.toLowerCase()}-${(id % 2) + 1}.jpg`} alt="" loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />
  }
  return (
    <div aria-hidden="true" className={`flex items-center justify-center bg-accent-soft font-display text-3xl text-accent ${className}`}>
      {type.charAt(0)}
    </div>
  )
}
