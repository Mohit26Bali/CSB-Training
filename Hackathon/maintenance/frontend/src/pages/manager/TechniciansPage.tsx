import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { managerApi, requestApi } from '../../api/endpoints'
import type { Technician } from '../../api/types'
import { Notice } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, SelectField, Switch } from '../../components/ui'
import { categoryLabel, plural } from '../../format'
import { useRefreshAll } from '../../queries'

/** Add a technician, or edit one (the name stays unique). */
function TechnicianDialog({ technician, onClose }: { technician: Technician | null; onClose: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const meta = useQuery({ queryKey: ['meta'], queryFn: requestApi.meta, staleTime: Infinity })
  const [form, setForm] = useState({ name: technician?.name ?? '', trade: technician?.trade ?? '', phone: technician?.phone ?? '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = useMutation({
    mutationFn: () => (technician ? managerApi.updateTechnician(technician.id, form) : managerApi.addTechnician(form)),
    onSuccess: (t) => {
      toast.success(technician ? `${t.name} updated` : `${t.name} added`)
      refresh()
      onClose()
    },
    onError: (e) => {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length > 0) setFieldErrors(e.fieldErrors)
      else setError(errorMessage(e))
    },
  })

  return (
    <Modal title={technician ? 'Edit technician' : 'Add a technician'} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          setFieldErrors({})
          setError(null)
          save.mutate()
        }}
      >
        <Field label="Name" value={form.name} onChange={set('name')} error={fieldErrors.name} maxLength={80} autoFocus />
        <SelectField label="Trade" value={form.trade} onChange={set('trade')} error={fieldErrors.trade}>
          <option value="">Choose…</option>
          {meta.data?.categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </SelectField>
        <Field label="Phone (optional)" value={form.phone} onChange={set('phone')} error={fieldErrors.phone} hint="For example +91 98450 11201" maxLength={20} inputMode="tel" />
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" loading={save.isPending}>
            {technician ? 'Save changes' : 'Add technician'}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function TechnicianCard({ technician: t, onEdit }: { technician: Technician; onEdit: () => void }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const toggle = useMutation({
    mutationFn: (value: boolean) => managerApi.setActive(t.id, value),
    onSuccess: (r) => {
      toast.success(r.active ? `${r.name} is available again` : `${r.name} is unavailable for new work`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <article className={`card space-y-3 p-5 ${t.active ? '' : 'bg-sunken'}`} aria-label={t.name}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold">{t.name}</h2>
          <p className="text-muted">{categoryLabel(t.trade)}</p>
          <p className="text-sm text-muted">{t.phone ?? 'No phone number'}</p>
        </div>
        <div className="flex items-center">
          <span className="text-sm font-medium" id={`avail-${t.id}`}>
            {t.active ? 'Available' : 'Unavailable'}
          </span>
          <Switch checked={t.active} onChange={(v) => toggle.mutate(v)} label={`${t.name} is available`} disabled={toggle.isPending} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-medium">{plural(t.activeJobs, 'active job')}</p>
        <Button variant="secondary" compact onClick={onEdit} aria-label={`Edit ${t.name}`}>
          Edit
        </Button>
      </div>
      {t.active && t.activeJobs > 0 && <p className="text-sm text-muted">Reassign the active jobs before making this person unavailable.</p>}
    </article>
  )
}

export function TechniciansPage() {
  const technicians = useQuery({ queryKey: ['technicians'], queryFn: managerApi.technicians })
  const [editing, setEditing] = useState<Technician | 'new' | null>(null)
  return (
    <>
      <PageHeader title="Technicians" subtitle="Staff and vendors you can assign work to, and how busy they are." actions={<Button onClick={() => setEditing('new')}>Add a technician</Button>} />
      {technicians.isLoading && <LoadingState label="Loading technicians…" />}
      {technicians.isError && <ErrorState message={errorMessage(technicians.error)} onRetry={() => void technicians.refetch()} />}
      {technicians.data && technicians.data.length === 0 && <EmptyState title="No technicians yet" hint="Add the first one to start assigning work." />}
      {technicians.data && technicians.data.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {technicians.data.map((t) => (
            <li key={t.id}>
              <TechnicianCard technician={t} onEdit={() => setEditing(t)} />
            </li>
          ))}
        </ul>
      )}
      {editing && <TechnicianDialog technician={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
