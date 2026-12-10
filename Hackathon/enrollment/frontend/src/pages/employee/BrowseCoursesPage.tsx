import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { courseApi, enrollmentApi } from '../../api/endpoints'
import type { Course, Enrollment } from '../../api/types'
import { Pager, SearchBox } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, CourseImage, EmptyState, ErrorState, LoadingState, PageHeader, SelectField, StatusBadge } from '../../components/ui'
import { actionLabel, cleanFilter, datesText, seatAction, seatsText } from '../../format'
import { useDebounced } from '../../hooks'
import { useRefreshAll } from '../../queries'

const SIZE = 9

function CourseCard({ course, mine }: { course: Course; mine?: Enrollment }) {
  const toast = useToast()
  const refresh = useRefreshAll()
  const ask = useMutation({
    mutationFn: () => enrollmentApi.request(course.id),
    onSuccess: (e) => {
      toast.success(e.status === 'WAITLISTED' ? `You are number ${e.waitlistPosition} on the waiting list` : `Request sent for “${course.title}”`)
      refresh()
    },
    onError: (e) => {
      toast.error(errorMessage(e))
      refresh()
    },
  })
  const action = seatAction(course, mine)
  return (
    <article className="card flex h-full flex-col overflow-hidden" aria-label={course.title}>
      <CourseImage src={course.imageUrl} category={course.category} className="h-36 w-full" />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-sm font-medium text-muted">{course.category}</p>
        <h2 className="font-display text-xl font-semibold">{course.title}</h2>
        {course.description && <p className="text-muted">{course.description}</p>}
        <p className="mt-auto text-sm">{seatsText(course)}</p>
        <p className="text-sm text-muted">{datesText(course)}</p>
        {action === 'held' && mine && (
          <p>
            <StatusBadge status={mine.status} label={mine.status === 'WAITLISTED' ? `Waiting list, ${mine.waitlistPosition}` : undefined} />
          </p>
        )}
        {action === 'closed' && <p className="font-semibold text-muted">Not taking requests</p>}
        {(action === 'request' || action === 'join' || action === 'again') && (
          <Button loading={ask.isPending} variant={action === 'join' ? 'secondary' : 'primary'} onClick={() => ask.mutate()} aria-label={`${actionLabel[action]}: ${course.title}`}>
            {actionLabel[action]}
          </Button>
        )}
      </div>
    </article>
  )
}

export function BrowseCoursesPage() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(0)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ search: term, category, page, size: SIZE })
  const courses = useQuery({ queryKey: ['courses', 'browse', filter], queryFn: () => courseApi.browse(filter), placeholderData: (previous) => previous })
  const categories = useQuery({ queryKey: ['categories'], queryFn: courseApi.categories })
  const mine = useQuery({ queryKey: ['mine'], queryFn: enrollmentApi.mine })
  return (
    <>
      <PageHeader title="Courses" subtitle="Internal training. A full course keeps a waiting list." />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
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
        <SelectField
          label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setPage(0)
          }}
        >
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </SelectField>
      </div>
      {courses.isLoading && <LoadingState label="Loading courses…" />}
      {courses.isError && <ErrorState message={errorMessage(courses.error)} onRetry={() => void courses.refetch()} />}
      {courses.data?.length === 0 && <EmptyState title="No courses match" hint="Try another word or category." />}
      {courses.data && courses.data.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.data.map((c) => (
            <li key={c.id}>
              <CourseCard course={c} mine={mine.data?.find((e) => e.courseId === c.id)} />
            </li>
          ))}
        </ul>
      )}
      {courses.data && <Pager page={page} onPage={setPage} count={courses.data.length} size={SIZE} />}
    </>
  )
}
