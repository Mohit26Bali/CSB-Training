/** A generated cover, coloured by category, with the title and author set on it like a real jacket. Decorative: the text is repeated beside it. */
const palettes = [
  'from-amber-700 to-orange-900',
  'from-emerald-700 to-teal-900',
  'from-sky-700 to-indigo-900',
  'from-rose-700 to-red-900',
  'from-cyan-700 to-blue-900',
  'from-slate-600 to-slate-900',
]

const hash = (text: string) => [...text].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)

export function BookCover({ title, author, category, className = '' }: { title: string; author: string; category: string; className?: string }) {
  return (
    <div aria-hidden="true" className={`relative flex flex-col justify-between overflow-hidden bg-linear-to-br p-2 text-white ${palettes[hash(category) % palettes.length]} ${className}`}>
      <span className="absolute inset-y-0 left-0 w-1.5 bg-black/25" />
      <p className="pl-1.5 font-display text-[0.8125rem] font-medium leading-tight line-clamp-4">{title}</p>
      <p className="pl-1.5 text-[0.625rem] uppercase tracking-wide opacity-85 line-clamp-2">{author}</p>
    </div>
  )
}
