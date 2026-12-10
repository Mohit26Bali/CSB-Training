import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { Course } from '../../api/types'
import { ConfirmDialog, CourseForm, ReasonDialog, RosterDrawer } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, CourseImage, EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui'
import { cleanFilter, datesText, plural, seatsText } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10
type Open = { kind: 'form'; course: Course | null } | { kind: 'roster' | 'delete' | 'reject'; course: Course } | null

export function CoursesPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<Open>(null)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ search: term, page, size: SIZE })
  const list = useQuery({ queryKey: ['courses', 'admin', filter], queryFn: () => adminApi.courses(filter), placeholderData: (previous) => previous })
  const close = () => setOpen(null)
  return (
    <>
      <PageHeader title="Courses" subtitle="Create, change and close courses, and see who is on them." actions={<Button onClick={() => setOpen({ kind: 'form', course: null })}>New course</Button>} />
      <div className="mb-5">
        <SearchBox
          label="Search courses"
          value={search}
          placeholder="Title or description"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {list.isLoading && <LoadingState label="Loading courses…" />}
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <EmptyState title="No courses match" />}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((c) => (
            <li key={c.id}>
              <article className={`card flex flex-wrap items-center gap-4 p-4 ${c.active ? '' : 'bg-sunken'}`} aria-label={c.title}>
                <CourseImage src={c.imageUrl} category={c.category} className="hidden size-20 shrink-0 rounded-md sm:grid" />
                <div className="min-w-0 flex-1 basis-60">
                  <h2 className="font-display text-lg font-semibold">
                    {c.title}
                    {!c.active && <span className="ml-2 font-sans text-sm font-semibold text-muted">(closed)</span>}
                  </h2>
                  <p className="text-sm text-muted">
                    {c.category} · {datesText(c)}
                  </p>
                  <p className="text-sm">
                    {seatsText(c)} · {plural(c.pendingCount, 'request')} pending
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button compact onClick={() => setOpen({ kind: 'roster', course: c })} aria-label={`Roster: ${c.title}`}>
                    Roster
                  </Button>
                  <Button compact variant="secondary" onClick={() => setOpen({ kind: 'form', course: c })} aria-label={`Edit: ${c.title}`}>
                    Edit
                  </Button>
                  {c.pendingCount + c.waitlistCount > 0 && (
                    <Button compact variant="secondary" onClick={() => setOpen({ kind: 'reject', course: c })} aria-label={`Reject all: ${c.title}`}>
                      Reject all
                    </Button>
                  )}
                  {c.active && (
                    <Button compact variant="secondary" onClick={() => setOpen({ kind: 'delete', course: c })} aria-label={`Delete: ${c.title}`}>
                      Delete
                    </Button>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {list.data && <Pager page={page} onPage={setPage} count={list.data.length} size={SIZE} />}
      {open?.kind === 'form' && <CourseForm course={open.course} onClose={close} />}
      {open?.kind === 'roster' && <RosterDrawer course={open.course} onClose={close} />}
      {open?.kind === 'delete' && (
        <ConfirmDialog title={`Delete ${open.course.title}?`} action="Delete" danger run={() => adminApi.deleteCourse(open.course.id)} done="Done" onClose={close}>
          A course nobody asked for is deleted. Otherwise it is closed, and every request still waiting is cancelled.
        </ConfirmDialog>
      )}
      {open?.kind === 'reject' && (
        <ReasonDialog
          title={`Reject all: ${open.course.title}`}
          intro="Every pending and waiting request is rejected with this reason."
          action="Reject them all"
          run={(reason) => adminApi.rejectPending(open.course.id, reason)}
          done="Requests rejected"
          onClose={close}
        />
      )}
    </>
  )
}
