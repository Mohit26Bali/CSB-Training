import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { AdminProvider, NewProvider } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, ErrorState, Field, LoadingState, Modal, PageHeader, StatusBadge } from '../../components/ui'
import { plural } from '../../format'

const EMPTY: NewProvider = { username: '', fullname: '', password: '', title: '', location: '' }

function AddProvider({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<NewProvider>(EMPTY)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const set = (key: keyof NewProvider) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setForm((f) => ({ ...f, [key]: value }))
  }
  const save = useMutation({
    mutationFn: () => adminApi.create(form),
    onSuccess: (p) => {
      toast.success(`${p.name} added`)
      void queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) setFieldErrors(err.fieldErrors)
      else setFormError(errorMessage(err))
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }
  return (
    <Modal title="Add a provider" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        <Field label="Full name" value={form.fullname} onChange={set('fullname')} maxLength={100} error={fieldErrors.fullname} />
        <Field label="Speciality" value={form.title} onChange={set('title')} maxLength={60} error={fieldErrors.title} />
        <Field label="Where (optional)" value={form.location} onChange={set('location')} maxLength={100} error={fieldErrors.location} />
        <Field label="Username" value={form.username} onChange={set('username')} maxLength={30} autoComplete="off" error={fieldErrors.username} />
        <Field label="First password" type="password" value={form.password} onChange={set('password')} maxLength={72} autoComplete="new-password" error={fieldErrors.password} hint="At least 8 characters. Give it to them privately." />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Add provider
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function AdminPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [disabling, setDisabling] = useState<AdminProvider | null>(null)
  const list = useQuery({ queryKey: ['admin', 'providers'], queryFn: adminApi.providers })
  const change = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => adminApi.setEnabled(id, enabled),
    onSuccess: (p) => toast.success(`${p.name} ${p.enabled ? 'enabled' : 'disabled'}`),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => {
      setDisabling(null)
      return queryClient.invalidateQueries()
    },
  })
  return (
    <>
      <PageHeader title="Providers" subtitle="Who customers can book, and their times." actions={<Button onClick={() => setAdding(true)}>Add a provider</Button>} />
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <ul className="space-y-3">
          {list.data.map((p) => (
            <li key={p.id}>
              <article className="card flex flex-wrap items-center justify-between gap-4 p-4" aria-label={p.name}>
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-3 font-display text-xl font-medium">
                    {p.name} {!p.enabled && <StatusBadge status="EXPIRED" label="Disabled" />}
                  </h2>
                  <p className="text-muted">
                    {p.title}
                    {p.location && ` · ${p.location}`} · signs in as {p.username}
                  </p>
                  <p className="text-muted">{plural(p.upcoming, 'upcoming appointment')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/admin/providers/${p.id}`} className="btn btn-secondary btn-compact" aria-label={`Times of ${p.name}`}>
                    Times
                  </Link>
                  {p.enabled ? (
                    <Button variant="secondary" compact onClick={() => setDisabling(p)} aria-label={`Disable ${p.name}`}>
                      Disable
                    </Button>
                  ) : (
                    <Button compact onClick={() => change.mutate({ id: p.id, enabled: true })} aria-label={`Enable ${p.name}`}>
                      Enable
                    </Button>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {adding && <AddProvider onClose={() => setAdding(false)} />}
      {disabling && (
        <Modal title={`Disable ${disabling.name}?`} onClose={() => setDisabling(null)}>
          <p>
            They will not be able to sign in, customers will not see them, and their {plural(disabling.upcoming, 'upcoming appointment')} will be cancelled. The customers are told.
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setDisabling(null)}>
              Back
            </Button>
            <Button variant="danger" loading={change.isPending} onClick={() => change.mutate({ id: disabling.id, enabled: false })}>
              Disable provider
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
