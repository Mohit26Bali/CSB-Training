import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../api/client'
import { customerApi, providerApi } from '../api/endpoints'
import type { Appointment } from '../api/types'
import { formatTime, isoDay, longDay } from '../dates'
import { useToast } from './Toast'
import { Button, LoadingState, Modal, SelectField } from './ui'

/** Choose another open time with the same provider, within the next two weeks. */
export function MoveModal({ appointment, asProvider, onClose }: { appointment: Appointment; asProvider?: boolean; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [today] = useState(() => isoDay(new Date()))
  const [openedAt] = useState(() => new Date())
  const [chosen, setChosen] = useState('')
  const [error, setError] = useState<string | null>(null)
  const slots = useQuery({
    queryKey: ['move-slots', appointment.providerId, asProvider],
    queryFn: () => (asProvider ? providerApi.slots(today, 14) : customerApi.slots(appointment.providerId, today, 14)),
  })
  const open = (slots.data ?? []).filter((s) => s.status === 'AVAILABLE' && s.id !== appointment.slotId && new Date(s.start) > openedAt)
  const move = useMutation({
    mutationFn: () => (asProvider ? providerApi.reschedule(appointment.id, Number(chosen)) : customerApi.reschedule(appointment.id, Number(chosen))),
    onSuccess: (a) => {
      toast.success(asProvider ? `Proposed to ${a.customerName}` : `${a.number} moved. The provider needs to confirm it`)
      queryClient.invalidateQueries()
      onClose()
    },
    onError: (err) => {
      setError(errorMessage(err))
      queryClient.invalidateQueries()
    },
  })
  return (
    <Modal title={`Move ${appointment.number}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-muted">
          Now {longDay(appointment.start)} at {formatTime(appointment.start)}.{' '}
          {asProvider ? 'The customer has to accept the new time.' : 'The new time has to be confirmed again.'}
        </p>
        {slots.isPending ? (
          <LoadingState />
        ) : (
          <SelectField label="New time" value={chosen} onChange={(e) => setChosen(e.target.value)} error={error ?? undefined}>
            <option value="">{open.length ? 'Choose…' : 'No open times in the next two weeks'}</option>
            {open.map((s) => (
              <option key={s.id} value={s.id}>
                {longDay(s.start)}, {formatTime(s.start)}
              </option>
            ))}
          </SelectField>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Keep the time
          </Button>
          <Button disabled={!chosen} loading={move.isPending} onClick={() => move.mutate()}>
            {asProvider ? 'Propose this time' : 'Move here'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
