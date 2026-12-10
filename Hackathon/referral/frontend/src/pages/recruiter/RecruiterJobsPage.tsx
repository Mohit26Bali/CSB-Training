import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { recruiterApi } from '../../api/endpoints'
import type { Job, JobStatus } from '../../api/types'
import { JobDialog } from '../../components/Dialogs'
import { Pager, SearchBox } from '../../components/parts'
import { useToast } from '../../components/Toast'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui'
import { cleanFilter, plural, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'
import { useRefreshAll } from '../../queries'

const SIZE = 10
const TABS = (['', 'DRAFT', 'PUBLISHED', 'CLOSED'] as const).map((s) => ({ value: s, label: s ? statusLabel(s) : 'All' }))

export function RecruiterJobsPage() {
  const toast = useToast()
  const refresh = useRefreshAll()
  const [status, setStatus] = useState<'' | JobStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Job | 'new' | null>(null)
  const term = useDebounced(search.trim())
  const filter = cleanFilter({ status: status || undefined, search: term, page, size: SIZE })
  const jobs = useQuery({ queryKey: ['jobs', 'recruiter', filter], queryFn: () => recruiterApi.jobs(filter), placeholderData: (previous) => previous })
  const change = useMutation({
    mutationFn: ({ kind, job }: { kind: 'publish' | 'close'; job: Job }) => (kind === 'publish' ? recruiterApi.publish(job.id) : recruiterApi.close(job.id)),
    onSuccess: (j) => toast.success(j.status === 'PUBLISHED' ? `“${j.title}” is open for referrals` : `“${j.title}” is closed`),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: refresh,
  })
  const busyId = change.isPending ? change.variables?.job.id : undefined
  return (
    <>
      <PageHeader title="Jobs" subtitle="Draft, publish, and close when filled." actions={<Button onClick={() => setEditing('new')}>New job</Button>} />
      <div className="mb-4 max-w-full overflow-x-auto border-b border-line">
        <Segmented
          label="Show"
          value={status}
          options={TABS}
          onChange={(v) => {
            setStatus(v)
            setPage(0)
          }}
        />
      </div>
      <div className="mb-5">
        <SearchBox
          label="Search jobs"
          value={search}
          placeholder="Title or team"
          onChange={(v) => {
            setSearch(v)
            setPage(0)
          }}
        />
      </div>
      {jobs.isLoading && <LoadingState label="Loading jobs…" />}
      {jobs.isError && <ErrorState message={errorMessage(jobs.error)} onRetry={() => void jobs.refetch()} />}
      {jobs.data?.length === 0 && <EmptyState title="No jobs here" hint="Try another tab or word." />}
      {jobs.data && jobs.data.length > 0 && (
        <ul className="space-y-3">
          {jobs.data.map((j) => (
            <li key={j.id}>
              <article className="card space-y-2 p-4 sm:p-5" aria-label={j.title}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={j.status} />
                  <span className="text-sm text-muted">
                    {j.department} · {j.location} · {j.hired} of {plural(j.openings, 'opening')} filled
                  </span>
                </div>
                <h2 className="break-words font-display text-xl font-semibold">{j.title}</h2>
                <Link to={`/recruiter/referrals?jobId=${j.id}`} className="link inline-flex min-h-11 items-center" aria-label={`${plural(j.referralCount, 'referral')} for ${j.title}`}>
                  {plural(j.referralCount, 'referral')}
                </Link>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" compact onClick={() => setEditing(j)} aria-label={`Edit ${j.title}`}>
                    Edit
                  </Button>
                  {j.status === 'PUBLISHED' ? (
                    <Button variant="secondary" compact loading={busyId === j.id} onClick={() => change.mutate({ kind: 'close', job: j })} aria-label={`Close ${j.title}`}>
                      Close
                    </Button>
                  ) : (
                    <Button compact loading={busyId === j.id} onClick={() => change.mutate({ kind: 'publish', job: j })} aria-label={`Publish ${j.title}`}>
                      Publish
                    </Button>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      {jobs.data && <Pager page={page} onPage={setPage} count={jobs.data.length} size={SIZE} />}
      {editing && <JobDialog job={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
