import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { recruiterApi, referralApi } from '../api/endpoints'
import type { Referral } from '../api/types'
import { isFinished } from '../format'
import { useRefreshAll } from '../queries'
import { Notice } from './parts'
import { Button, Field, LoadingState, Modal } from './ui'

/** Fetched with the sign-in token and shown from memory, so a resume never has a public address. */
function Preview({ referral, recruiter, onClose }: { referral: Referral; recruiter: boolean; onClose: () => void }) {
  const data = useQuery({ queryKey: ['resume', referral.id], queryFn: () => (recruiter ? recruiterApi.resume(referral.id) : referralApi.resume(referral.id)), gcTime: 0 })
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!data.data) return
    const made = URL.createObjectURL(data.data)
    // an object URL is an external resource that must be made and released with the effect
    // eslint-disable-next-line react/set-state-in-effect
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [data.data])
  const name = referral.resumeFile ?? 'resume.pdf'
  return (
    <Modal title={name} onClose={onClose} dismissOnBackdrop>
      {data.isLoading && <LoadingState label="Loading the file…" />}
      {data.isError && <Notice tone="bad">{errorMessage(data.error)}</Notice>}
      {url && (
        <div className="space-y-3">
          <iframe src={url} title={name} className="h-96 w-full border border-line" />
          <a href={url} download={name} className="btn btn-secondary btn-compact">
            Download
          </a>
        </div>
      )}
      <Button variant="secondary" className="mt-3" onClick={onClose}>
        Close
      </Button>
    </Modal>
  )
}

export function Resume({ referral: r, recruiter }: { referral: Referral; recruiter: boolean }) {
  const refresh = useRefreshAll()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const add = useMutation({
    mutationFn: (file: File) => referralApi.upload(r.id, file),
    onSuccess: () => {
      setError(null)
      refresh()
    },
    onError: (e) => setError(e instanceof ApiError && e.fieldErrors.file ? e.fieldErrors.file : errorMessage(e)),
  })
  const canAdd = !recruiter && !isFinished(r.status)
  return (
    <section aria-label="Resume" className="card space-y-3 p-4">
      <h2 className="font-display text-xl font-semibold">Resume</h2>
      {!r.resumeFile && !r.resumeUrl && <p className="text-muted">None given.</p>}
      {r.resumeUrl && (
        <a href={r.resumeUrl} target="_blank" rel="noreferrer noopener" className="link inline-flex min-h-11 items-center break-all">
          Open the resume link
        </a>
      )}
      {r.resumeFile && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 break-all">{r.resumeFile}</span>
          <Button variant="secondary" compact onClick={() => setOpen(true)} aria-label={`Open: ${r.resumeFile}`}>
            Open
          </Button>
        </div>
      )}
      {canAdd && (
        <Field
          label={r.resumeFile ? 'Replace the PDF' : 'Add a PDF'}
          hint="Up to 5 MB"
          type="file"
          accept=".pdf,application/pdf"
          disabled={add.isPending}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) add.mutate(file)
            // so choosing the same file again is a change too
            e.target.value = ''
          }}
        />
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-bad">
          {error}
        </p>
      )}
      {open && <Preview referral={r} recruiter={recruiter} onClose={() => setOpen(false)} />}
    </section>
  )
}
