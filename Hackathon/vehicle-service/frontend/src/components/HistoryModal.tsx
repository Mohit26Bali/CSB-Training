import { useQuery } from '@tanstack/react-query'
import { errorMessage } from '../api/client'
import type { Booking } from '../api/types'
import { formatDay, formatMoney } from '../format'
import { Button, ErrorState, LoadingState, Modal } from './ui'

/** The finished services of one vehicle, for its owner and for the workshop. */
export function HistoryModal({ title, subtitle, queryKey, load, onClose }: { title: string; subtitle?: string; queryKey: unknown[]; load: () => Promise<Booking[]>; onClose: () => void }) {
  const history = useQuery({ queryKey, queryFn: load })
  return (
    <Modal title={title} onClose={onClose} dismissOnBackdrop>
      {subtitle && <p className="mb-3 text-muted">{subtitle}</p>}
      {history.isPending ? (
        <LoadingState />
      ) : history.isError ? (
        <ErrorState message={errorMessage(history.error)} />
      ) : history.data.length === 0 ? (
        <p className="text-muted">No finished services yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {history.data.map((b) => (
            <li key={b.id} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">{b.serviceName}</p>
                <p className="font-semibold">{formatMoney(b.finalCost ?? b.estimatedCost)}</p>
              </div>
              <p className="text-muted">{formatDay(b.startDate)}</p>
              {b.workNotes && <p className="mt-1">{b.workNotes}</p>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  )
}
