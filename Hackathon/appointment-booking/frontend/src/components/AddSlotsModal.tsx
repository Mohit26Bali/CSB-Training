import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { providerApi } from '../api/endpoints'
import type { BulkInput, SlotInput } from '../api/types'
import { useToast } from './Toast'
import { Button, Field, Modal, Segmented } from './ui'

type Mode = 'bulk' | 'single'

export function AddSlotsModal({
  defaultDate,
  onClose,
  createSlot = providerApi.createSlot,
  createBulk = providerApi.createBulk,
}: {
  defaultDate: string
  onClose: () => void
  createSlot?: (input: SlotInput) => Promise<unknown>
  createBulk?: (input: BulkInput) => Promise<unknown[]>
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<Mode>('bulk')
  const [single, setSingle] = useState<SlotInput>({ date: defaultDate, startTime: '09:00', minutes: 30 })
  const [bulk, setBulk] = useState<BulkInput>({ date: defaultDate, fromTime: '09:00', toTime: '12:00', minutes: 30 })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => (mode === 'single' ? createSlot(single).then(() => 1) : createBulk(bulk).then((r) => r.length)),
    onSuccess: (count) => {
      toast.success(count === 1 ? 'Time added' : `${count} times added`)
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

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    save.mutate()
  }

  return (
    <Modal title="Add times" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Segmented
          label="One time or many"
          value={mode}
          options={[
            { value: 'bulk', label: 'A whole stretch' },
            { value: 'single', label: 'One time' },
          ]}
          onChange={(m) => {
            setMode(m)
            setFieldErrors({})
            setFormError(null)
          }}
          className="border-b border-line"
        />
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        {mode === 'single' ? (
          <>
            <Field label="Date" type="date" value={single.date} onChange={(e) => setSingle((s) => ({ ...s, date: e.target.value }))} error={fieldErrors.date} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Starts at" type="time" value={single.startTime} onChange={(e) => setSingle((s) => ({ ...s, startTime: e.target.value }))} error={fieldErrors.startTime} />
              <Field label="Length (minutes)" type="number" min={15} max={180} step={5} value={single.minutes} onChange={(e) => setSingle((s) => ({ ...s, minutes: e.target.value }))} error={fieldErrors.minutes} />
            </div>
          </>
        ) : (
          <>
            <Field label="Date" type="date" value={bulk.date} onChange={(e) => setBulk((s) => ({ ...s, date: e.target.value }))} error={fieldErrors.date} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="From" type="time" value={bulk.fromTime} onChange={(e) => setBulk((s) => ({ ...s, fromTime: e.target.value }))} error={fieldErrors.fromTime} />
              <Field label="To" type="time" value={bulk.toTime} onChange={(e) => setBulk((s) => ({ ...s, toTime: e.target.value }))} error={fieldErrors.toTime} />
              <Field label="Each (minutes)" type="number" min={15} max={180} step={5} value={bulk.minutes} onChange={(e) => setBulk((s) => ({ ...s, minutes: e.target.value }))} error={fieldErrors.minutes} />
            </div>
            <p className="text-muted">The window is cut into back-to-back times: 09:00 to 12:00 in 30 minutes makes six. Up to 24 at a time.</p>
          </>
        )}
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {mode === 'single' ? 'Add time' : 'Add times'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
