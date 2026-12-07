import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { ServiceInput, ServiceType } from '../../api/types'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, StatusBadge, Switch, TextAreaField } from '../../components/ui'
import { formatMoney, plural } from '../../format'

export function ServicesAdminPage() {
  const [editing, setEditing] = useState<ServiceType | 'new' | null>(null)
  const list = useQuery({ queryKey: ['admin', 'services'], queryFn: adminApi.services })

  return (
    <>
      <PageHeader title="Services" subtitle="What the workshop offers, its price for a car and how many days it takes." actions={<Button onClick={() => setEditing('new')}>New service</Button>} />
      <BaysCard />
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState title="No services yet" />
      ) : (
        <ul className="card divide-y divide-line">
          {list.data.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1 basis-60">
                <h2 className="flex flex-wrap items-center gap-3 text-lg font-semibold">
                  {s.name} <StatusBadge status={s.active ? 'ACTIVE' : 'OFF'} label={s.active ? 'Offered' : 'Switched off'} />
                </h2>
                <p className="text-muted">{s.description}</p>
              </div>
              <p className="font-semibold">
                {formatMoney(s.basePrice)} · {plural(s.durationDays, 'day')}
              </p>
              <Button compact variant="secondary" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editing && <ServiceModal service={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function BaysCard() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const dash = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard })
  const [value, setValue] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  const bays = dash.data?.bays

  const save = useMutation({
    mutationFn: () => adminApi.setBays(value ?? ''),
    onSuccess: (r) => {
      toast.success(`The workshop now has ${plural(r.bays, 'bay')}`)
      setValue(null)
      setError(undefined)
      queryClient.invalidateQueries()
    },
    onError: (err) => setError(err instanceof ApiError && err.fieldErrors.bays ? err.fieldErrors.bays : errorMessage(err)),
  })

  return (
    <form
      noValidate
      aria-label="Service bays"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        save.mutate()
      }}
      className="card mb-6 flex flex-wrap items-start gap-3 p-4"
    >
      <div className="w-72 max-w-full">
        <Field label="Service bays" type="number" min={1} max={30} value={value ?? bays ?? ''} onChange={(e) => setValue(e.target.value)} error={error} hint="Vehicles the workshop can hold in one day" />
      </div>
      <Button type="submit" className="mt-[1.625rem]" loading={save.isPending} disabled={value === null || Number(value) === bays}>
        Update bays
      </Button>
    </form>
  )
}

function ServiceModal({ service, onClose }: { service: ServiceType | null; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<ServiceInput>({
    name: service?.name ?? '',
    description: service?.description ?? '',
    durationDays: service?.durationDays ?? '',
    basePrice: service?.basePrice ?? '',
    active: service?.active ?? true,
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => (service ? adminApi.updateService(service.id, form) : adminApi.createService(form)),
    onSuccess: (saved) => {
      toast.success(service ? `Saved ${saved.name}` : `Added ${saved.name}`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors)
        setFormError(null)
      } else {
        setFieldErrors({})
        setFormError(errorMessage(err))
      }
    },
  })
  const set = (key: keyof ServiceInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title={service ? `Edit ${service.name}` : 'New service'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        {service && <p className="text-muted">Bookings already made keep their name, length and estimate.</p>}
        <Field label="Name" maxLength={60} value={form.name} onChange={set('name')} error={fieldErrors.name} />
        <TextAreaField label="Description" rows={2} maxLength={300} value={form.description} onChange={set('description')} error={fieldErrors.description} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Days in the workshop" type="number" min={1} max={5} value={form.durationDays} onChange={set('durationDays')} error={fieldErrors.durationDays} />
          <Field label="Price for a car (₹)" type="number" min={100} value={form.basePrice} onChange={set('basePrice')} error={fieldErrors.basePrice} hint="Bikes pay less, SUVs and vans more" />
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={form.active} onChange={(active) => setForm((f) => ({ ...f, active }))} label="Offered to customers" />
          <span aria-hidden="true">Offered to customers</span>
        </div>
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Back
          </Button>
          <Button type="submit" loading={save.isPending}>
            {service ? 'Save changes' : 'Add service'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
