import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ApiError, errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { homePathFor } from '../auth/RequireRole'
import { AuthShell } from '../components/AuthShell'
import { Button, Field } from '../components/ui'
import { config } from '../config'

export function RegisterPage() {
  const { user, register } = useAuth()
  const [form, setForm] = useState({ fullname: '', username: '', password: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])
  // the first field that failed takes the focus
  useEffect(() => {
    const first = (['fullname', 'username', 'password'] as const).find((k) => fieldErrors[k])
    if (first) document.getElementById(`register-${first}`)?.focus()
  }, [fieldErrors])

  if (user) return <Navigate to={homePathFor(user.role)} replace />

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setBusy(true)
    try {
      await register(form)
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) setFieldErrors(err.fieldErrors)
      else setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Create an account" subtitle={config.registerSubtitle}>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {error && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {error}
          </p>
        )}
        <Field id="register-fullname" label="Full name" value={form.fullname} onChange={set('fullname')} error={fieldErrors.fullname} autoComplete="name" autoFocus />
        <Field id="register-username" label="Username" value={form.username} onChange={set('username')} error={fieldErrors.username} hint="3 to 30 characters: letters, digits, . _ -" autoComplete="username" />
        <Field id="register-password" label="Password" type="password" value={form.password} onChange={set('password')} error={fieldErrors.password} hint="At least 8 characters" autoComplete="new-password" />
        <Button type="submit" loading={busy} block>
          Create account
        </Button>
      </form>

      <p className="mt-6">
        Already registered?{' '}
        <Link to="/login" className="link">
          Sign in
        </Link>
      </p>
    </AuthShell>
  )
}
