import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ApiError, errorMessage } from '../api/client'
import { ticketApi } from '../api/endpoints'
import type { Attachment, Ticket } from '../api/types'
import { fileSize, formatDateTime, slaText, type Entry } from '../format'
import { useRefreshAll } from '../queries'
import { Notice } from './parts'
import { Button, Field, LoadingState, Modal } from './ui'

/** The deadline in words; overdue is red and says so. */
export function Sla({ ticket, forEmployee }: { ticket: Ticket; forEmployee?: boolean }) {
  const s = slaText(ticket, forEmployee)
  if (!s) return null
  const tone = s.tone === 'bad' ? 'text-bad font-semibold' : s.tone === 'warn' ? 'text-[var(--asked)] font-semibold' : s.tone === 'ok' ? 'text-[var(--ok)] font-semibold' : 'text-muted'
  return <span className={`text-sm ${tone}`}>{s.text}</span>
}

const tones = { note: 'border-dashed border-line-strong bg-sunken', message: 'border-line bg-surface', event: 'border-line bg-surface' }

export function Conversation({ entries }: { entries: Entry[] }) {
  return (
    <ol className="space-y-3">
      {entries.map((e) => (
        <li key={e.key} className={`border p-3 sm:p-4 ${e.kind === 'message' && !e.agent ? 'border-accent bg-accent-soft' : tones[e.kind]}`} style={{ borderRadius: 'var(--r-card)' }}>
          <p className="font-semibold">{e.title}</p>
          <p className="text-sm text-muted">
            {e.who}
            {e.agent && ' · support'} · {formatDateTime(e.at)}
          </p>
          {e.text && <p className="mt-1 whitespace-pre-wrap break-words">{e.text}</p>}
        </li>
      ))}
    </ol>
  )
}

/** Fetched with the sign-in token and shown from memory, so a file never has a public address. */
function Preview({ ticketId, file, onClose }: { ticketId: number; file: Attachment; onClose: () => void }) {
  const data = useQuery({ queryKey: ['file', ticketId, file.id], queryFn: () => ticketApi.file(ticketId, file.id), gcTime: 0 })
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!data.data) return
    const made = URL.createObjectURL(data.data)
    // an object URL is an external resource that must be made and released with the effect
    // eslint-disable-next-line react/set-state-in-effect
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [data.data])
  return (
    <Modal title={file.fileName} onClose={onClose} dismissOnBackdrop>
      {data.isLoading && <LoadingState label="Loading the file…" />}
      {data.isError && <Notice tone="bad">{errorMessage(data.error)}</Notice>}
      {url && (
        <div className="space-y-3">
          {file.contentType.startsWith('image/') && <img src={url} alt={file.fileName} className="max-h-96 w-full object-contain" />}
          {file.contentType === 'application/pdf' && <iframe src={url} title={file.fileName} className="h-96 w-full border border-line" />}
          <a href={url} download={file.fileName} className="btn btn-secondary btn-compact">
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

export function Files({ ticket, attachments }: { ticket: Ticket; attachments: Attachment[] }) {
  const refresh = useRefreshAll()
  const [open, setOpen] = useState<Attachment | null>(null)
  const [error, setError] = useState<string | undefined>()
  const closed = ticket.status === 'CLOSED' || ticket.status === 'CANCELLED'
  const add = useMutation({
    mutationFn: (file: File) => ticketApi.attach(ticket.id, file),
    onSuccess: () => {
      setError(undefined)
      refresh()
    },
    onError: (e) => setError(e instanceof ApiError && e.fieldErrors.file ? e.fieldErrors.file : errorMessage(e)),
  })
  if (closed && attachments.length === 0) return null
  return (
    <section aria-label="Files" className="card space-y-3 p-4">
      <h2 className="font-display text-xl font-semibold">Files</h2>
      {attachments.length > 0 && (
        <ul className="space-y-2">
          {attachments.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-all">
                {a.fileName} <span className="text-sm text-muted">({fileSize(a.size)})</span>
              </span>
              <Button variant="secondary" compact onClick={() => setOpen(a)} aria-label={`Open: ${a.fileName}`}>
                Open
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!closed && attachments.length < 3 && (
        <Field
          label="Add a screenshot or log"
          hint="PNG, JPEG, PDF or text, up to 5 MB, three files"
          type="file"
          accept=".png,.jpg,.jpeg,.pdf,.txt,.log"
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
      {open && <Preview ticketId={ticket.id} file={open} onClose={() => setOpen(null)} />}
    </section>
  )
}
