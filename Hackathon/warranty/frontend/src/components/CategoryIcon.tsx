/** A drawn picture for each product category (decorative: the category is always written beside it). */
const PATHS: Record<string, string> = {
  LAPTOP: 'M4 6h16v10H4zM2 19h20',
  MOBILE: 'M8 3h8v18H8zM11 18h2',
  TELEVISION: 'M3 5h18v12H3zM8 21h8',
  APPLIANCE: 'M6 3h12v18H6zM6 8h12M9 5.5h1M12 17a3 3 0 100-6 3 3 0 000 6z',
  AUDIO: 'M4 14v-2a8 8 0 0116 0v2M4 14h4v6H6a2 2 0 01-2-2zM20 14h-4v6h2a2 2 0 002-2z',
  WEARABLE: 'M7 7h10v10H7zM9 7l1-4h4l1 4M9 17l1 4h4l1-4',
  OTHER: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
}

export function CategoryIcon({ category }: { category: string }) {
  return (
    <span className="grid size-12 shrink-0 place-items-center rounded-[var(--r-card)] bg-accent-soft text-accent">
      <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={PATHS[category] ?? PATHS.OTHER} />
      </svg>
    </span>
  )
}
