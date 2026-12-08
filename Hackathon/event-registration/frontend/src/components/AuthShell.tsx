import type { ReactNode } from 'react'
import { config } from '../config'
import { ThemeToggle } from './ThemeToggle'

/** Sign-in and registration frame: a plain ground, the form in the middle and a small floor plan of beds to say what the app is for. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="hidden flex-col justify-between border-r border-line bg-sunken p-12 lg:flex" aria-hidden="true">
        <span className="flex items-center gap-2.5 font-display text-xl font-medium">
          <svg viewBox="0 0 24 24" className="size-6 text-accent" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {config.logo.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
          {config.appName}
        </span>
        <div>
          <p className="font-display text-4xl font-medium leading-tight tracking-tight text-ink">{config.tagline}</p>
          <div className="mt-8 grid max-w-xs grid-cols-3 gap-x-3 gap-y-5">
            {[90, 100, 40, 70, 100, 20].map((fill, i) => (
              <span key={i} className={`seatbar col-span-3 ${fill === 100 ? 'seatbar-full' : ''}`}>
                <span style={{ width: `${fill}%` }} />
              </span>
            ))}
          </div>
        </div>
        <p className="text-sm text-muted">Each bar is an event; the fuller the bar, the fewer seats are left.</p>
      </div>
      <div className="flex min-h-dvh flex-col">
        <div className="flex items-center justify-between px-6 pt-6 sm:px-12">
          <span className="flex items-center gap-2.5 font-display text-xl font-medium lg:invisible">
            <svg viewBox="0 0 24 24" className="size-6 text-accent" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {config.logo.map((d) => (
                <path key={d} d={d} />
              ))}
            </svg>
            {config.appName}
          </span>
          <ThemeToggle />
        </div>
        <main id="top" className="mx-auto my-auto w-full max-w-md px-6 py-10 sm:px-0">
          <h1 className="font-display text-4xl font-medium tracking-tight">{title}</h1>
          <p className="mt-2 text-muted">{subtitle}</p>
          {children}
        </main>
      </div>
    </div>
  )
}
