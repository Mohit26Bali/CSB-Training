import type { ReactNode } from 'react'
import { config } from '../config'
import { ThemeToggle } from './ThemeToggle'

const STEPS = ['In stock', 'Handed to you', 'Return requested', 'Checked in']

function Logo() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 text-accent" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {config.logo.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

/** Sign-in and registration frame: a plain ground, the form in the middle, and the steps every piece of equipment goes through drawn out on the side. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="hidden flex-col justify-between border-r border-line bg-sunken p-12 lg:flex" aria-hidden="true">
        <span className="flex items-center gap-2.5 font-display text-xl font-semibold">
          <Logo />
          {config.appName}
        </span>
        <div>
          <p className="font-display text-4xl font-semibold leading-tight tracking-tight text-ink">{config.tagline}</p>
          <ol className="mt-10 max-w-xs space-y-0">
            {STEPS.map((step, i) => (
              <li key={step} className="flex items-stretch gap-4">
                <span className="flex flex-col items-center">
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full border-2 text-xs font-bold ${i < 2 ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong bg-surface text-muted'}`}>{i + 1}</span>
                  {i < STEPS.length - 1 && <span className={`w-0.5 flex-1 ${i < 1 ? 'bg-accent' : 'bg-line-strong'}`} />}
                </span>
                <span className="pb-5 pt-0.5 font-medium text-ink">{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-sm text-muted">Every hand-over is written down, so you can always see who had what, and when.</p>
      </div>
      <div className="flex min-h-dvh flex-col">
        <div className="flex items-center justify-between px-6 pt-6 sm:px-12">
          <span className="flex items-center gap-2.5 font-display text-xl font-semibold lg:invisible">
            <Logo />
            {config.appName}
          </span>
          <ThemeToggle />
        </div>
        <main id="top" className="mx-auto my-auto w-full max-w-md px-6 py-10 sm:px-0">
          <h1 className="font-display text-4xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-muted">{subtitle}</p>
          {children}
        </main>
      </div>
    </div>
  )
}
