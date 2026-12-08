import { useState } from 'react'
import type { RoomType } from '../api/types'

/** The room's photo (two per type, picked by the room's id), or a plain tile with its first letter when it is missing. */
export function RoomPhoto({ type, id, className = '' }: { type: RoomType; id: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (!failed) {
    return <img src={`/rooms/${type.toLowerCase()}-${(id % 2) + 1}.jpg`} alt="" loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />
  }
  return (
    <div aria-hidden="true" className={`flex items-center justify-center bg-accent-soft font-display text-4xl text-accent ${className}`}>
      {type.charAt(0)}
    </div>
  )
}
