import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { guestApi } from '../../api/endpoints'
import type { Room } from '../../api/types'
import { RoomPhoto } from '../../components/RoomPhoto'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, SelectField, TextAreaField } from '../../components/ui'
import { addDays, cancelDeadline, formatDay, formatMoney, isoDay, plural, statusLabel } from '../../format'

export function SearchPage() {
  const [today] = useState(() => isoDay(new Date()))
  const [checkIn, setCheckIn] = useState(() => addDays(today, 7))
  const [checkOut, setCheckOut] = useState(() => addDays(today, 10))
  const [guests, setGuests] = useState('2')
  const [type, setType] = useState('')
  const [booking, setBooking] = useState<Room | null>(null)
  const types = useQuery({ queryKey: ['room-types'], queryFn: guestApi.types })

  const rooms = useQuery({
    queryKey: ['rooms', 'available', checkIn, checkOut, type, guests],
    queryFn: () => guestApi.available(checkIn, checkOut, type, Number(guests) || undefined),
    enabled: checkIn !== '' && checkOut !== '',
    placeholderData: (previous) => previous,
    retry: false,
  })
  const nights = rooms.data?.[0]?.nights

  return (
    <>
      <PageHeader title="Find a room" subtitle="Choose your dates and see what is free, with the price for the whole stay." />

      <div className="card mb-6 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Check-in" type="date" min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
        <Field label="Check-out" type="date" min={checkIn || addDays(today, 1)} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
        <Field label="Guests" type="number" min={1} max={10} value={guests} onChange={(e) => setGuests(e.target.value)} />
        <SelectField label="Room type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Any type</option>
          {(types.data ?? []).map((t) => (
            <option key={t} value={t}>
              {statusLabel(t)}
            </option>
          ))}
        </SelectField>
      </div>

      {rooms.isPending ? (
        <LoadingState label="Looking for rooms…" />
      ) : rooms.isError ? (
        <ErrorState message={errorMessage(rooms.error)} onRetry={() => rooms.refetch()} />
      ) : rooms.data.length === 0 ? (
        <EmptyState title="No rooms are free for those dates" hint="Try other dates, fewer guests or another room type." />
      ) : (
        <>
          <p className="mb-3 text-muted" aria-live="polite">
            {plural(rooms.data.length, 'room')} free, {formatDay(checkIn)} to {formatDay(checkOut)}, {nights !== null && nights !== undefined ? plural(nights, 'night') : ''}
          </p>
          <ul className="card divide-y divide-line">
            {rooms.data.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-4 p-4">
                <RoomPhoto type={r.type} id={r.id} className="h-32 w-full shrink-0 sm:w-48" />
                <div className="min-w-0 flex-1 basis-56 space-y-1">
                  <h2 className="font-display text-xl font-medium">
                    Room {r.number}, {statusLabel(r.type)}
                  </h2>
                  <p className="text-muted">
                    Floor {r.floor}, up to {plural(r.capacity, 'guest')}
                  </p>
                  {r.description && <p className="line-clamp-2">{r.description}</p>}
                  {r.amenities.length > 0 && <p className="text-muted">{r.amenities.slice(0, 5).join(' · ')}</p>}
                </div>
                <div className="flex min-w-44 flex-col items-start gap-2 sm:items-end">
                  <p className="font-display text-2xl font-medium">{formatMoney(r.totalPrice ?? r.pricePerNight)}</p>
                  <p className="text-sm text-muted">
                    {formatMoney(r.pricePerNight)} a night, {plural(r.nights ?? 1, 'night')}
                  </p>
                  <Button compact onClick={() => setBooking(r)} aria-label={`Book this room, room ${r.number}`}>
                    Book this room
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {booking && <BookModal room={booking} checkIn={checkIn} checkOut={checkOut} guests={Number(guests) || 1} onClose={() => setBooking(null)} />}
    </>
  )
}

function BookModal({ room, checkIn, checkOut, guests, onClose }: { room: Room; checkIn: string; checkOut: string; guests: number; onClose: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [count, setCount] = useState(String(Math.min(guests, room.capacity)))
  const [requests, setRequests] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const book = useMutation({
    mutationFn: () => guestApi.book({ roomId: room.id, checkIn, checkOut, guests: Number(count), specialRequests: requests }),
    onSuccess: (b) => {
      toast.success(`Request ${b.number} sent. The hotel will confirm it`)
      queryClient.invalidateQueries()
      onClose()
      navigate('/bookings')
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors)
        setFormError(null)
      } else {
        setFieldErrors({})
        setFormError(errorMessage(err))
      }
      queryClient.invalidateQueries({ queryKey: ['rooms'] }) // the room may have just been taken
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)
    book.mutate()
  }

  return (
    <Modal title={`Book room ${room.number}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 border-l-2 border-accent bg-accent-soft p-3">
          <div>
            <dt className="text-sm text-muted">Check-in</dt>
            <dd className="font-semibold">{formatDay(checkIn)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Check-out</dt>
            <dd className="font-semibold">{formatDay(checkOut)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Stay</dt>
            <dd>
              {plural(room.nights ?? 1, 'night')} at {formatMoney(room.pricePerNight)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Total</dt>
            <dd className="font-display text-2xl font-medium">{formatMoney(room.totalPrice ?? 0)}</dd>
          </div>
        </dl>
        {formError && (
          <p role="alert" className="border border-bad bg-bad-soft p-3 font-medium text-bad">
            {formError}
          </p>
        )}
        <Field label={`Guests (this room sleeps up to ${room.capacity})`} type="number" min={1} max={room.capacity} value={count} onChange={(e) => setCount(e.target.value)} error={fieldErrors.guests} />
        <TextAreaField label="Special requests (optional)" rows={2} maxLength={300} value={requests} onChange={(e) => setRequests(e.target.value)} error={fieldErrors.specialRequests} />
        {(fieldErrors.checkIn || fieldErrors.checkOut) && <p className="font-medium text-bad">{fieldErrors.checkIn ?? fieldErrors.checkOut}</p>}
        <p className="text-muted">The hotel confirms your request, usually within a few hours. You can cancel free of charge until {cancelDeadline(checkIn)}, the day before check-in.</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={book.isPending}>
            Back
          </Button>
          <Button type="submit" loading={book.isPending}>
            Send booking request
          </Button>
        </div>
      </form>
    </Modal>
  )
}
