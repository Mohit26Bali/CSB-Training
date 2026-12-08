import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { adminApi } from '../../api/endpoints'
import type { Program } from '../../api/types'
import { ProgramFormModal } from '../../components/ProgramForm'
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '../../components/ui'
import { awardsText, criteriaText, deadlineText, formatDay, formatMoney, plural } from '../../format'
import { useNow } from '../../hooks'

export function ProgramsAdminPage() {
  const now = useNow()
  const [editing, setEditing] = useState<Program | 'new' | null>(null)
  const programs = useQuery({ queryKey: ['admin', 'programs'], queryFn: adminApi.programs })

  return (
    <>
      <PageHeader title="Scholarships" subtitle="What is offered, to whom, and how many awards are left." actions={<Button onClick={() => setEditing('new')}>New scholarship</Button>} />
      {programs.isPending ? (
        <LoadingState />
      ) : programs.isError ? (
        <ErrorState message={errorMessage(programs.error)} onRetry={() => programs.refetch()} />
      ) : programs.data.length === 0 ? (
        <EmptyState title="No scholarships yet" action={<Button onClick={() => setEditing('new')}>New scholarship</Button>} />
      ) : (
        <ul className="space-y-2">
          {programs.data.map((p) => (
            <li key={p.id} className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-72">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold">{p.name}</h2>
                  <StatusBadge status={!p.active ? 'HIDDEN' : p.open ? 'OPEN' : 'CLOSED'} label={!p.active ? 'Hidden' : p.open ? 'Open' : 'Closed'} />
                </div>
                <p className="mt-1">
                  {formatMoney(p.amount)} · deadline {formatDay(p.deadline)} ({deadlineText(p.deadline, new Date(now))}) · {awardsText(p)}
                </p>
                <p className="text-muted">A {criteriaText(p)}.</p>
                <p className="text-muted">
                  {plural(p.applicationCount, 'application')}, {p.approvedCount} approved
                  {p.criteriaLocked ? ' · the criteria are locked' : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.applicationCount > 0 && (
                  <Link to={`/admin/applications?program=${p.id}`} className="btn btn-secondary btn-compact">
                    Applications<span className="sr-only"> for {p.name}</span>
                  </Link>
                )}
                <Button variant="secondary" compact onClick={() => setEditing(p)}>
                  Edit<span className="sr-only"> {p.name}</span>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <ProgramFormModal program={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
