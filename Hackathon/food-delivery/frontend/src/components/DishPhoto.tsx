import { useState } from 'react'
import type { MenuCategory } from '../api/types'

const emoji: Record<MenuCategory, string> = {
  STARTERS: '🍢',
  MAINS: '🍛',
  BREADS_AND_RICE: '🫓',
  DESSERTS: '🍮',
  DRINKS: '🥤',
}

/** The dish picture (/dishes/<imageKey>.jpg), square-cropped; a flat tile with an emoji when the picture is missing. */
export function DishPhoto({ imageKey, category, className = '' }: { imageKey: string; category: MenuCategory; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (!failed) {
    return (
      <div className={`zoom ${className}`}>
        <img src={`/dishes/${imageKey}.jpg`} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
      </div>
    )
  }
  return (
    <div aria-hidden="true" className={`grid place-items-center bg-sunken text-4xl ${className}`}>
      {emoji[category]}
    </div>
  )
}

/** The mark used on Indian menus: a green square with a dot for vegetarian, a red one for non-vegetarian. */
export function VegMark({ vegetarian }: { vegetarian: boolean }) {
  const label = vegetarian ? 'Vegetarian' : 'Non-vegetarian'
  return (
    <span role="img" aria-label={label} title={label} className={`inline-grid size-[18px] shrink-0 place-items-center border-2 ${vegetarian ? 'border-[var(--veg)] text-[var(--veg)]' : 'border-[var(--nonveg)] text-[var(--nonveg)]'}`}>
      <span className="size-2 rounded-full bg-current" />
    </span>
  )
}
