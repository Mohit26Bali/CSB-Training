import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { homePathFor } from '../auth/RequireRole'
import { AuthShell } from '../components/AuthShell'
import { Button, Field } from '../components/ui'
import { config } from '../config'
import { devAccounts } from '../devAccounts'

export function LoginPage() {
  const { user, login, expired } = useAuth()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    const allowed = from && config.paths[user.role].some((p) => from === p || from.startsWith(p + '/'))
    return <Navigate to={allowed ? from : homePathFor(user.role)} replace />
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(username, password)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Sign in" subtitle={config.loginSubtitle}>
      <form onSubmit={submit} className="mt-8 space-y-5">
        {expired && !error && (
          <p role="status" className="border border-[var(--preparing)] bg-[var(--preparing-soft)] p-3 text-[var(--preparing)]">
            Your session has ended. Please sign in again.
          </p>
        )}
        {error && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {error}
          </p>
        )}
        <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
        <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        <Button type="submit" loading={busy} block>
          Sign in
        </Button>
      </form>

      <p className="mt-6">
        New here?{' '}
        <Link to="/register" className="link">
          Create an account
        </Link>
      </p>

      {/* development builds only: a production build removes this block entirely */}
      {import.meta.env.DEV && (
        <div className="mt-8 border border-dashed border-line-strong p-4">
          <p className="text-sm font-medium text-muted">Demo accounts (development only)</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {devAccounts.map((account) => (
              <Button
                key={account.username}
                variant="secondary"
                compact
                onClick={() => {
                  setUsername(account.username)
                  setPassword(account.password)
                }}
              >
                Fill in the {account.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </AuthShell>
  )
}
