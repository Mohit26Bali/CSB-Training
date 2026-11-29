import type { ReactNode } from 'react'
import { config } from '../config'
import { ThemeToggle } from './ThemeToggle'

/** Sign-in and registration frame: a photograph on one side with nothing written over it, the form on a plain ground on the other. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <div className="relative hidden lg:block" aria-hidden="true">
        <img src="/hero/login-1.jpg" alt="" className="absolute inset-0 size-full object-cover" />
      </div>
      <div className="flex min-h-dvh flex-col">
        <img src="/hero/login-1.jpg" alt="" className="h-36 w-full object-cover sm:h-48 lg:hidden" />
        <div className="flex flex-1 flex-col px-6 pb-8 pt-6 sm:px-12">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2.5 font-display text-xl font-medium">
              <svg viewBox="0 0 24 24" className="size-6 text-accent" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {config.logo.map((d) => (
                  <path key={d} d={d} />
                ))}
              </svg>
              {config.appName}
            </span>
            <ThemeToggle />
          </div>
          <main id="top" className="mx-auto my-auto w-full max-w-md py-10">
            <h1 className="font-display text-4xl font-medium tracking-tight">{title}</h1>
            <p className="mt-2 text-muted">{subtitle}</p>
            {children}
          </main>
          <p className="text-sm text-muted">Photographs from Pexels.</p>
        </div>
      </div>
    </div>
  )
}
