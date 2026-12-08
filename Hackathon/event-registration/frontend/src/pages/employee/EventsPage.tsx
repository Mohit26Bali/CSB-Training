import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { eventApi, PAGE_SIZE, registrationApi } from '../../api/endpoints'
import type { EventItem } from '../../api/types'
import { CancelRegistrationModal } from '../../components/CancelModals'
import { Notice, Pager, SearchBox, SeatBar } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, Modal, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { formatDate, groupByDay, seatsText, timeRange } from '../../format'
import { useDebounced } from '../../hooks'

type Choice = { event: EventItem; waitlist: boolean }

/** Upcoming events as an agenda, day by day. A seat clashing with one already held is confirmed before it is taken. */
export function EventsPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [mineOnly, setMineOnly] = useState(false)
  const [page, setPage] = useState(0)
  const [clash, setClash] = useState<Choice | null>(null)
  const [leaving, setLeaving] = useState<EventItem | null>(null)
  const term = useDebounced(search.trim())

  const categories = useQuery({ queryKey: ['categories'], queryFn: eventApi.categories })
  const list = useQuery({
    queryKey: ['events', term, category, page],
    queryFn: () => eventApi.upcoming({ search: term || undefined, category: category || undefined, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })

  const register = useMutation({
    mutationFn: ({ event, waitlist, overlap }: Choice & { overlap: boolean }) => registrationApi.register(event.id, waitlist, overlap),
    onSuccess: (r) => {
      toast.success(r.status === 'WAITLISTED' ? `You are number ${r.waitlistPosition} on the waitlist for ‘${r.eventTitle}’` : `You have a seat at ‘${r.eventTitle}’`)
      setClash(null)
      queryClient.invalidateQueries()
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : errorMessage(err))
      setClash(null)
      queryClient.invalidateQueries()
    },
  })

  const take = (event: EventItem, waitlist: boolean) => (event.clashesWith.length > 0 ? setClash({ event, waitlist }) : register.mutate({ event, waitlist, overlap: false }))

  const rows = (list.data ?? []).filter((e) => !mineOnly || e.myStatus !== null)

  return (
    <>
      <PageHeader title="Upcoming events" subtitle="Day by day. Take a seat in one step; a full event has a waitlist." />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <Segmented
          label="Filter by category"
          value={category}
          onChange={(v) => {
            setCategory(v)
            setPage(0)
          }}
          options={[{ value: '', label: 'All' }, ...(categories.data ?? []).map((c) => ({ value: c, label: c }))]}
          className="min-w-0 max-w-full overflow-x-auto"
        />
        <div className="flex w-full flex-wrap items-end gap-x-4 pb-3 sm:w-auto">
          <SearchBox
            label="Search by title, venue or description"
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
          />
          <label className="flex min-h-12 cursor-pointer items-center gap-2">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            Only events I am in
          </label>
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={mineOnly ? 'You are not in any event on this page' : 'No events match'} hint={term || category ? 'Try another word or category.' : undefined} />
      ) : (
        <div className="space-y-8">
          {groupByDay(rows).map(([day, items], i) => (
            <section key={day} aria-labelledby={`day-${i}`}>
              <h2 id={`day-${i}`} className="mb-2 font-display text-xl font-medium">
                {day}
              </h2>
              <ul className="space-y-2">
                {items.map((e) => (
                  <li key={e.id} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
                    <div className="min-w-0 flex-1 basis-64">
                      <p className="text-sm font-medium text-muted">
                        {timeRange(e.startsAt, e.endsAt)} · {e.category}
                      </p>
                      <h3 className="mt-0.5 text-lg font-semibold">{e.title}</h3>
                      <p className="text-muted">{e.venue}</p>
                      <p className="mt-2 max-w-[70ch]">{e.description}</p>
                      <div className="mt-3 max-w-sm">
                        <SeatBar confirmed={e.confirmed} capacity={e.capacity} />
                        <p className="mt-1 text-sm text-ink">{seatsText(e)}</p>
                      </div>
                      {e.previousStartsAt && (
                        <p className="mt-2 text-sm text-[var(--preparing)]">
                          Moved. It used to start {formatDate(e.previousStartsAt)}
                          {e.previousVenue && e.previousVenue !== e.venue ? ` at ${e.previousVenue}` : ''}.
                        </p>
                      )}
                      {e.clashesWith.length > 0 && <p className="mt-2 text-sm font-medium text-[var(--preparing)]">Overlaps {e.clashesWith.join(' and ')}, which you are already in.</p>}
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      {e.myStatus && <StatusBadge status={e.myStatus} label={e.myStatus === 'CONFIRMED' ? 'You have a seat' : 'You are on the waitlist'} />}
                      {e.myStatus ? (
                        <Button variant="secondary" compact onClick={() => setLeaving(e)}>
                          Cancel<span className="sr-only"> {e.title}</span>
                        </Button>
                      ) : e.spotsLeft > 0 ? (
                        <Button compact loading={register.isPending && register.variables?.event.id === e.id} onClick={() => take(e, false)}>
                          Register<span className="sr-only"> for {e.title}</span>
                        </Button>
                      ) : (
                        <Button variant="secondary" compact loading={register.isPending && register.variables?.event.id === e.id} onClick={() => take(e, true)}>
                          Join the waitlist<span className="sr-only"> for {e.title}</span>
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Pager page={page} onPage={setPage} count={list.data?.length ?? 0} size={PAGE_SIZE} />

      {clash && (
        <Modal title="This overlaps another event" onClose={() => setClash(null)}>
          <div className="space-y-4">
            <Notice>
              ‘{clash.event.title}’ overlaps {clash.event.clashesWith.map((t) => `‘${t}’`).join(' and ')}, which you are already in.
            </Notice>
            <p className="text-muted">You can hold a {clash.waitlist ? 'place on the waitlist' : 'seat'} at both, but you cannot be at both.</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setClash(null)} disabled={register.isPending}>
                Do not register
              </Button>
              <Button loading={register.isPending} onClick={() => register.mutate({ ...clash, overlap: true })}>
                Register for both
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {leaving && leaving.myRegistrationId && (
        <CancelRegistrationModal id={leaving.myRegistrationId} title={leaving.title} waitlisted={leaving.myStatus === 'WAITLISTED'} onClose={() => setLeaving(null)} />
      )}
    </>
  )
}

