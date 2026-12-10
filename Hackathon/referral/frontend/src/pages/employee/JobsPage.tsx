import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { jobApi } from '../../api/endpoints'
import type { Job } from '../../api/types'
import { ReferDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, SelectField } from '../../components/ui'
import { cleanFilter, plural } from '../../format'
import { useDebounced } from '../../hooks'

const SIZE = 10

export function JobsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [skill, setSkill] = useState('')
  const [page, setPage] = useState(0)
  const [referring, setReferring] = useState<Job | null>(null)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ search: term, skill, page, size: SIZE })
  const jobs = useQuery({ queryKey: ['jobs', filter], queryFn: () => jobApi.open(filter), placeholderData: (previous) => previous })
  const skills = useQuery({ queryKey: ['skills'], queryFn: jobApi.skills })
  return (
    <>
      <PageHeader title="Open roles" subtitle="Find a role that fits someone you know." />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <SearchBox
            label="Search roles"
            value={search}
            placeholder="Title, team, place or skill"
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
          />
        </div>
        <SelectField
          label="Skill"
          value={skill}
          onChange={(e) => {
            setSkill(e.target.value)
            setPage(0)
          }}
        >
          <option value="">Any skill</option>
          {skills.data?.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectField>
      </div>
      {jobs.isLoading && <LoadingState label="Loading roles…" />}
      {jobs.isError && <ErrorState message={errorMessage(jobs.error)} onRetry={() => void jobs.refetch()} />}
      {jobs.data?.length === 0 && <EmptyState title="No roles match" hint="Try another word or skill." />}
      {jobs.data && jobs.data.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {jobs.data.map((j) => (
            <li key={j.id}>
              <article className="card flex h-full flex-col gap-2 p-4 sm:p-5" aria-label={j.title}>
                <h2 className="break-words font-display text-xl font-semibold">{j.title}</h2>
                <p className="text-sm text-muted">
                  {j.department} · {j.location} · {plural(Math.max(0, j.openings - j.hired), 'opening')}
                </p>
                <p className="line-clamp-3">{j.description}</p>
                <p className="text-sm font-medium text-muted">{j.skills.join(' · ')}</p>
                <div className="mt-auto pt-1">
                  <Button compact onClick={() => setReferring(j)} aria-label={`Refer someone for ${j.title}`}>
                    Refer someone
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {jobs.data && <Pager page={page} onPage={setPage} count={jobs.data.length} size={SIZE} />}
      {referring && <ReferDialog job={referring} onClose={() => setReferring(null)} onSent={(r) => navigate(`/referrals/${r.id}`)} />}
    </>
  )
}
