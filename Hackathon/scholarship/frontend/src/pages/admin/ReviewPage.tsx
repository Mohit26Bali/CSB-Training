import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi, PAGE_SIZE } from '../../api/endpoints'
import type { Application, ApplicationSort, ApplicationStatus } from '../../api/types'
import { ApproveModal, RejectModal } from '../../components/DecisionModals'
import { Confirm, Pager, ScoreBar, SearchBox } from '../../components/parts'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, SelectField, Segmented, StatusBadge } from '../../components/ui'
import { awardsText, comparison, excerpt, formatDate, formatMoney, statusLabel } from '../../format'
import { useDebounced } from '../../hooks'

type Tab = '' | ApplicationStatus
const tabs: { value: Tab; label: string }[] = [
  { value: 'SUBMITTED', label: 'Waiting' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: '', label: 'All' },
]

/** The applications to decide. Sort by score to see the strongest first; reject several at once with one reason (approving is always one at a time). */
export function ReviewPage() {
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>('SUBMITTED')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<ApplicationSort>('newest')
  const [page, setPage] = useState(0)
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const [approving, setApproving] = useState<Application | null>(null)
  const [rejecting, setRejecting] = useState<Application[] | null>(null)
  const term = useDebounced(search.trim())
  const programId = params.get('program') ? Number(params.get('program')) : undefined

  const programs = useQuery({ queryKey: ['admin', 'programs'], queryFn: adminApi.programs })
  const list = useQuery({
    queryKey: ['admin', 'applications', tab, term, sort, programId, page],
    queryFn: () => adminApi.applications({ status: tab || undefined, search: term || undefined, sort, programId, page, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const rows = list.data ?? []
  const waiting = rows.filter((a) => a.status === 'SUBMITTED')
  const chosen = waiting.filter((a) => ticked.has(a.id))
  const byId = new Map((programs.data ?? []).map((p) => [p.id, p]))
  const toggle = (id: number) =>
    setTicked((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const reset = () => {
    setPage(0)
    setTicked(new Set())
  }

  return (
    <>
      <PageHeader title="Review" subtitle="Decide each application, with a reason the student can read." />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line">
        <Segmented
          label="Filter by status"
          value={tab}
          onChange={(v) => {
            setTab(v)
            reset()
          }}
          options={tabs}
          className="min-w-0 max-w-full overflow-x-auto"
        />
        <div className="flex w-full flex-wrap items-end gap-x-4 gap-y-2 pb-3 sm:w-auto">
          <SearchBox
            label="Search by student, course or scholarship"
            value={search}
            onChange={(v) => {
              setSearch(v)
              reset()
            }}
          />
          <div className="min-w-48">
            <SelectField
              label="Scholarship"
              value={programId ? String(programId) : ''}
              onChange={(e) => {
                const next = new URLSearchParams(params)
                if (e.target.value) next.set('program', e.target.value)
                else next.delete('program')
                setParams(next)
                reset()
              }}
            >
              <option value="">All scholarships</option>
              {(programs.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="min-w-44">
            <SelectField
              label="Sort by"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as ApplicationSort)
                setPage(0)
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="score">Highest score first</option>
            </SelectField>
          </div>
        </div>
      </div>

      {waiting.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Confirm checked={chosen.length === waiting.length} onChange={(on) => setTicked(on ? new Set(waiting.map((a) => a.id)) : new Set())}>
            Select all {waiting.length} waiting on this page
          </Confirm>
          {chosen.length > 0 && (
            <div className="flex items-center gap-2">
              <span aria-live="polite" className="text-muted">
                {chosen.length} selected
              </span>
              <Button variant="danger" compact onClick={() => setRejecting(chosen)}>
                Reject selected
              </Button>
            </div>
          )}
        </div>
      )}

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={term ? 'No application matches that search' : tab === 'SUBMITTED' ? 'Nothing is waiting' : 'Nothing to show'} hint={term ? 'Try a name, a course or a scholarship.' : undefined} />
      ) : (
        <ul className="space-y-2">
          {rows.map((a) => {
            const program = byId.get(a.programId)
            const c = program ? comparison(a.gpa, a.annualFamilyIncome, program) : null
            return (
              <li key={a.id} className="card flex flex-wrap items-start gap-x-4 gap-y-3 p-4">
                {a.status === 'SUBMITTED' && (
                  <label className="-m-1 grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input type="checkbox" checked={ticked.has(a.id)} onChange={() => toggle(a.id)} className="size-4 accent-[var(--accent)]" />
                    <span className="sr-only">Select {a.studentName}</span>
                  </label>
                )}
                <div className="min-w-0 flex-1 basis-72">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="text-base font-semibold">{a.studentName}</h2>
                    <span className="text-muted">{a.studentUsername}</span>
                    <StatusBadge status={a.status} label={statusLabel(a.status)} />
                  </div>
                  <p className="mt-1">
                    {a.programName} · {formatMoney(a.programAmount)} · {a.course}, year {a.yearOfStudy}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">Score {a.eligibilityScore}</span>
                    <ScoreBar score={a.eligibilityScore} />
                    <span className={a.meetsCriteria ? 'text-[var(--ready)]' : 'text-[var(--preparing)]'}>{a.meetsCriteria ? 'Meets the criteria' : 'Does not meet the criteria'}</span>
                  </div>
                  {c && (
                    <ul className="mt-1 text-sm text-muted">
                      <li>{c.gpa}</li>
                      <li>{c.income}</li>
                    </ul>
                  )}
                  <details className="mt-2 max-w-[70ch]">
                    <summary className="cursor-pointer text-muted">“{excerpt(a.statement, 110)}”</summary>
                    <p className="mt-2">{a.statement}</p>
                  </details>
                  <p className="mt-2 text-sm text-muted">Submitted {formatDate(a.submittedAt)}</p>
                  {a.status === 'APPROVED' && (
                    <p className="mt-2 text-[var(--ready)]">
                      Approved by {a.decidedBy}: {formatMoney(a.awardedAmount ?? a.programAmount)} promised. {a.decisionReason}
                      {a.belowCriteria ? ' (approved although it did not meet the criteria)' : ''}
                    </p>
                  )}
                  {a.status === 'REJECTED' && (
                    <p className="mt-2 text-bad">
                      Rejected by {a.decidedBy}: {a.decisionReason}
                    </p>
                  )}
                  {a.status === 'WITHDRAWN' && (
                    <p className="mt-2 text-muted">
                      Withdrawn by the student on {formatDate(a.withdrawnAt)}
                      {a.withdrawReason ? `: ${a.withdrawReason}` : ''}
                    </p>
                  )}
                </div>
                {a.status === 'SUBMITTED' && (
                  <div className="flex flex-col items-end gap-2">
                    <div className="flex gap-2">
                      <Button compact onClick={() => setApproving(a)}>
                        Approve<span className="sr-only"> {a.studentName}</span>
                      </Button>
                      <Button variant="secondary" compact onClick={() => setRejecting([a])}>
                        Reject<span className="sr-only"> {a.studentName}</span>
                      </Button>
                    </div>
                    {program && program.awards !== null && <span className="text-sm text-muted">{awardsText(program)}</span>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Pager page={page} onPage={setPage} count={rows.length} size={PAGE_SIZE} />

      {approving && <ApproveModal application={approving} program={byId.get(approving.programId)} onClose={() => setApproving(null)} />}
      {rejecting && (
        <RejectModal
          applications={rejecting}
          onClose={(done) => {
            setRejecting(null)
            if (done) setTicked(new Set())
          }}
        />
      )}
    </>
  )
}

