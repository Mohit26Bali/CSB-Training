import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { customerApi } from '../../api/endpoints'
import type { Vehicle, VehicleInput } from '../../api/types'
import { HistoryModal } from '../../components/HistoryModal'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, Plate, SelectField } from '../../components/ui'
import { VehiclePhoto } from '../../components/VehiclePhoto'
import { formatDay, plural, statusLabel } from '../../format'

export function VehiclesPage() {
  const list = useQuery({ queryKey: ['vehicles'], queryFn: customerApi.vehicles })
  const [adding, setAdding] = useState(false)
  const [viewing, setViewing] = useState<Vehicle | null>(null)
  const [removing, setRemoving] = useState<Vehicle | null>(null)

  return (
    <>
      <PageHeader title="My vehicles" subtitle="Register a vehicle once, then book as many services as you need." actions={<Button onClick={() => setAdding(true)}>Add a vehicle</Button>} />
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState title="No vehicles yet" hint="Add your car or bike to book a service." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.data.map((v) => (
            <li key={v.id} className="card flex flex-col sm:flex-row">
              <VehiclePhoto type={v.type} id={v.id} className="h-36 w-full sm:h-auto sm:w-36 sm:shrink-0" />
              <div className="min-w-0 flex-1 space-y-1 p-4">
                <Plate number={v.number} />
                <h2 className="font-display text-xl font-medium">
                  {v.make} {v.model}
                </h2>
                <p className="text-muted">
                  {statusLabel(v.type)}, {v.year}. {plural(v.completedServices, 'service')} done.
                </p>
                <p className="font-medium">{v.nextService ? `Next service: ${formatDay(v.nextService)}` : 'No service booked'}</p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Link to={`/book?vehicle=${v.id}`} className="btn btn-primary btn-compact" aria-label={`Book a service for ${v.number}`}>
                    Book a service
                  </Link>
                  <Button compact variant="secondary" onClick={() => setViewing(v)} aria-label={`History of ${v.number}`}>
                    History
                  </Button>
                  <Button compact variant="secondary" onClick={() => setRemoving(v)} aria-label={`Remove ${v.number}`}>
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && <AddVehicleModal onClose={() => setAdding(false)} />}
      {viewing && <HistoryModal title={`Service history: ${viewing.number}`} queryKey={['vehicles', viewing.id, 'history']} load={() => customerApi.history(viewing.id)} onClose={() => setViewing(null)} />}
      {removing && <RemoveModal vehicle={removing} onClose={() => setRemoving(null)} />}
    </>
  )
}

function AddVehicleModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<VehicleInput>({ number: '', type: '', make: '', model: '', year: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [nextYear] = useState(() => new Date().getFullYear() + 1)

  const save = useMutation({
    mutationFn: () => customerApi.addVehicle(form),
    onSuccess: (v) => {
      toast.success(`${v.number} added`)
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
  const set = (key: keyof VehicleInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title="Add a vehicle" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        <Field label="Registration number" placeholder="MH12AB1234" maxLength={15} value={form.number} onChange={set('number')} error={fieldErrors.number} hint="Like MH12AB1234, or 22BH1234AA for a Bharat-series plate" />
        <SelectField label="Kind of vehicle" value={form.type} onChange={set('type')} error={fieldErrors.type}>
          <option value="">Choose…</option>
          <option value="CAR">Car</option>
          <option value="SUV">SUV</option>
          <option value="BIKE">Bike or scooter</option>
          <option value="VAN">Van</option>
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Make" placeholder="Maruti Suzuki" maxLength={40} value={form.make} onChange={set('make')} error={fieldErrors.make} />
          <Field label="Model" placeholder="Swift" maxLength={40} value={form.model} onChange={set('model')} error={fieldErrors.model} />
        </div>
        <Field label="Year" type="number" min={1990} max={nextYear} placeholder="2020" value={form.year} onChange={set('year')} error={fieldErrors.year} />
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Back
          </Button>
          <Button type="submit" loading={save.isPending}>
            Save vehicle
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function RemoveModal({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => customerApi.removeVehicle(vehicle.id),
    onSuccess: () => {
      toast.success(`${vehicle.number} removed`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      toast.error(errorMessage(err))
      onClose()
    },
  })
  return (
    <Modal title={`Remove ${vehicle.number}?`} onClose={onClose} dismissOnBackdrop>
      <p className="text-muted">A vehicle that has service bookings cannot be removed.</p>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={remove.isPending}>
          Keep it
        </Button>
        <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
          Remove vehicle
        </Button>
      </div>
    </Modal>
  )
}
